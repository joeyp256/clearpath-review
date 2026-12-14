/**
 * The compliance lead's dashboard, computed from raw rows so the logic can be
 * tested without a database. It answers four questions: what might miss its
 * launch, whether the work is spread fairly, whether the team is keeping up,
 * and which automated checks reviewers agree with.
 */
import type { AssetStatus, Severity } from "./domain";
import { COMPANY_TIME_ZONE, dueStatus, todayIn, type DueStatus } from "./dates";

export type MetricsInput = {
  assets: {
    id: string;
    title: string;
    status: AssetStatus;
    launch_date: string;
    assignee_id: string | null;
    assignee_name: string | null;
    latest_submitted_at: string;
    /** Which version was approved, if any. */
    approved_version_number: number | null;
  }[];
  reviewers: { id: string; name: string }[];
  /** Audit events; only "submitted" and "approved" are used. */
  events: { asset_id: string; action: string; created_at: string }[];
  /** Every flag on every version, with the version it belongs to. */
  flags: { version_id: string; rule_id: string; source: "rule" | "llm"; severity: Severity; status: "open" | "accepted" | "dismissed" }[];
  today: string;
  now: Date;
};

export type AtRisk = MetricsInput["assets"][number] & { due: DueStatus; waitingOn: "compliance" | "marketing" };

export type Metrics = {
  waitingOnCompliance: number;
  waitingOnMarketing: number;
  /** Not approved and launching within 3 days, or already late. Soonest first. */
  atRisk: AtRisk[];
  /** Median hours from first submission to approval; null until something is approved. */
  medianHoursToApproval: number | null;
  approved: number;
  /** Approved on the first version, with no changes requested. */
  approvedFirstTime: number;
  /** Approvals per week (Monday to Sunday, Pacific), oldest first; the last is this week. */
  weekly: { weekStart: string; approved: number }[];
  /** Open review work per reviewer, plus what nobody has picked up. */
  workload: { id: string | null; name: string; open: number; oldestHours: number | null }[];
  /** How reviewers decided on each rule's flags: one decision per rule per version. */
  checks: { ruleId: string; flagged: number; confirmed: number; dismissed: number }[];
};

const WEEKS = 4;
const MAX_CHECKS = 8;

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The Monday on or before a calendar date. */
export function weekStart(isoDate: string): string {
  const day = new Date(`${isoDate}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(isoDate, -((day + 6) % 7));
}

export function computeMetrics({ assets, reviewers, events, flags, today, now }: MetricsInput): Metrics {
  const open = (a: MetricsInput["assets"][number]) => a.status === "submitted" || a.status === "in_review";

  const atRisk: AtRisk[] = assets
    .filter((a) => a.status !== "approved")
    .map((a) => ({ ...a, due: dueStatus(a.launch_date, today), waitingOn: open(a) ? ("compliance" as const) : ("marketing" as const) }))
    .filter((a) => a.due.kind !== "later")
    .sort((a, b) => a.launch_date.localeCompare(b.launch_date) || a.title.localeCompare(b.title));

  // First submission and latest approval per asset.
  const firstSubmitted = new Map<string, number>();
  const approvedAt = new Map<string, number>();
  for (const e of events) {
    const t = Date.parse(e.created_at);
    if (e.action === "submitted") firstSubmitted.set(e.asset_id, Math.min(t, firstSubmitted.get(e.asset_id) ?? Infinity));
    else if (e.action === "approved") approvedAt.set(e.asset_id, Math.max(t, approvedAt.get(e.asset_id) ?? -Infinity));
  }
  const approved = assets.filter((a) => a.status === "approved");
  const hours = approved
    .filter((a) => firstSubmitted.has(a.id) && approvedAt.has(a.id))
    .map((a) => (approvedAt.get(a.id)! - firstSubmitted.get(a.id)!) / 3_600_000);

  const thisWeek = weekStart(today);
  const weekly = Array.from({ length: WEEKS }, (_, i) => ({ weekStart: addDays(thisWeek, -7 * (WEEKS - 1 - i)), approved: 0 }));
  for (const a of approved) {
    const t = approvedAt.get(a.id);
    if (t === undefined) continue;
    const week = weekly.find((w) => w.weekStart === weekStart(todayIn(COMPANY_TIME_ZONE, new Date(t))));
    if (week) week.approved += 1;
  }

  const waitHours = (a: MetricsInput["assets"][number]) => (now.getTime() - Date.parse(a.latest_submitted_at)) / 3_600_000;
  const openWork = assets.filter(open);
  const load = (list: typeof openWork) => ({
    open: list.length,
    oldestHours: list.length ? Math.max(...list.map(waitHours)) : null,
  });
  const workload = [
    ...reviewers.map((r) => ({ id: r.id, name: r.name, ...load(openWork.filter((a) => a.assignee_id === r.id)) })),
    { id: null, name: "Unassigned", ...load(openWork.filter((a) => a.assignee_id === null)) },
  ];

  // Reviewers decide once per rule per version, so count decisions that way.
  const decisions = new Map<string, { ruleId: string; status: "open" | "accepted" | "dismissed" }>();
  for (const f of flags) {
    if (f.source !== "rule" || f.severity === "info") continue;
    const key = `${f.version_id}|${f.rule_id}`;
    const prev = decisions.get(key);
    if (!prev || prev.status === "open") decisions.set(key, { ruleId: f.rule_id, status: f.status });
  }
  const byRule = new Map<string, { ruleId: string; flagged: number; confirmed: number; dismissed: number }>();
  for (const d of decisions.values()) {
    const row = byRule.get(d.ruleId) ?? { ruleId: d.ruleId, flagged: 0, confirmed: 0, dismissed: 0 };
    row.flagged += 1;
    if (d.status === "accepted") row.confirmed += 1;
    if (d.status === "dismissed") row.dismissed += 1;
    byRule.set(d.ruleId, row);
  }
  const checks = [...byRule.values()]
    .sort((a, b) => b.flagged - a.flagged || b.dismissed - a.dismissed || a.ruleId.localeCompare(b.ruleId))
    .slice(0, MAX_CHECKS);

  return {
    waitingOnCompliance: openWork.length,
    waitingOnMarketing: assets.filter((a) => a.status === "changes_requested").length,
    atRisk,
    medianHoursToApproval: median(hours),
    approved: approved.length,
    approvedFirstTime: approved.filter((a) => a.approved_version_number === 1).length,
    weekly,
    workload,
    checks,
  };
}

/** "45 min", "5.5 hours", "2.3 days". */
export function formatDuration(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${+hours.toFixed(1)} hours`;
  return `${+(hours / 24).toFixed(1)} days`;
}
