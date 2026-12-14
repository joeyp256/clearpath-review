/**
 * Dashboard numbers, computed from raw rows so the logic can be tested without
 * a database. Everything here is about throughput: what's waiting, how long
 * approval takes, and what the pre-screen catches before a reviewer looks.
 */
import type { AssetStatus, Severity } from "./domain";
import { dueStatus } from "./dates";

export type MetricsInput = {
  assets: { id: string; status: AssetStatus; launch_date: string }[];
  /** Audit events; only "submitted" and "approved" are used. */
  events: { asset_id: string; action: string; created_at: string }[];
  /** Every flag on every version, with the asset it belongs to. */
  flags: { asset_id: string; rule_id: string; source: "rule" | "llm"; severity: Severity }[];
  today: string;
};

export type Metrics = {
  waitingOnCompliance: number;
  /** Of those, how many launch within 3 days or are already late. */
  urgent: number;
  waitingOnMarketing: number;
  approved: number;
  /** Median hours from first submission to approval; null until something is approved. */
  medianHoursToApproval: number | null;
  ruleBlockersCaught: number;
  aiFlagsRaised: number;
  /** Blocker and warning rules that fired on the most assets, most first. */
  topRules: { ruleId: string; assets: number }[];
};

const TOP_RULES = 5;

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function computeMetrics({ assets, events, flags, today }: MetricsInput): Metrics {
  const waiting = assets.filter((a) => a.status === "submitted" || a.status === "in_review");
  const urgent = waiting.filter((a) => dueStatus(a.launch_date, today).kind !== "later").length;

  // First submission and latest approval per asset.
  const firstSubmitted = new Map<string, number>();
  const approvedAt = new Map<string, number>();
  for (const e of events) {
    const t = Date.parse(e.created_at);
    if (e.action === "submitted") {
      firstSubmitted.set(e.asset_id, Math.min(t, firstSubmitted.get(e.asset_id) ?? Infinity));
    } else if (e.action === "approved") {
      approvedAt.set(e.asset_id, Math.max(t, approvedAt.get(e.asset_id) ?? -Infinity));
    }
  }
  const approvedIds = new Set(assets.filter((a) => a.status === "approved").map((a) => a.id));
  const hours = [...approvedIds]
    .filter((id) => firstSubmitted.has(id) && approvedAt.has(id))
    .map((id) => (approvedAt.get(id)! - firstSubmitted.get(id)!) / 3_600_000);

  const ruleAssets = new Map<string, Set<string>>();
  for (const f of flags) {
    // Info-level rules (like "terms apply") are advisory; the chart is for real problems.
    if (f.source !== "rule" || f.severity === "info") continue;
    const set = ruleAssets.get(f.rule_id) ?? new Set<string>();
    set.add(f.asset_id);
    ruleAssets.set(f.rule_id, set);
  }
  const topRules = [...ruleAssets]
    .map(([ruleId, set]) => ({ ruleId, assets: set.size }))
    .sort((a, b) => b.assets - a.assets || a.ruleId.localeCompare(b.ruleId))
    .slice(0, TOP_RULES);

  return {
    waitingOnCompliance: waiting.length,
    urgent,
    waitingOnMarketing: assets.filter((a) => a.status === "changes_requested").length,
    approved: approvedIds.size,
    medianHoursToApproval: median(hours),
    ruleBlockersCaught: flags.filter((f) => f.source === "rule" && f.severity === "blocker").length,
    aiFlagsRaised: flags.filter((f) => f.source === "llm").length,
    topRules,
  };
}

/** "45 min", "5.5 hours", "2.3 days". */
export function formatDuration(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${+hours.toFixed(1)} hours`;
  return `${+(hours / 24).toFixed(1)} days`;
}
