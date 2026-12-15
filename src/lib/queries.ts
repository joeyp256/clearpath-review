import "server-only";
import type { MetricsInput } from "./metrics";
import { db } from "./db";
import { NOTIFICATION_ACTIONS, pickNotifications, type Notification, type NotificationEvent } from "./notifications";
import type { AssetStatus, Channel, FlagStatus, ProductType, Severity } from "./domain";
import type { Role } from "./roles";
import { tallyFlags, verdictOf, type FlagTally, type Verdict } from "./verdict";

/** One row of the asset_queue view (see the queue_view migration). */
export type QueueRow = {
  id: string;
  title: string;
  product_type: ProductType;
  channel: Channel;
  partner_name: string | null;
  launch_date: string;
  status: AssetStatus;
  assignee_id: string | null;
  assignee_name: string | null;
  created_by: string;
  created_by_name: string;
  created_at: string;
  approved_version_id: string | null;
  latest_version_id: string;
  latest_version_number: number;
  latest_submitted_at: string;
  llm_status: "pending" | "completed" | "failed";
  unresolved_blockers: number;
  open_flags: number;
};

export type QueueItem = QueueRow & { tally: FlagTally; verdict: Verdict };

export type Version = {
  id: string;
  version_number: number;
  body: string;
  change_note: string | null;
  submitted_by: string;
  submitted_at: string;
  llm_status: "pending" | "completed" | "failed";
};

export type Flag = {
  id: string;
  version_id: string;
  rule_id: string;
  source: "rule" | "llm";
  severity: Severity;
  matched_text: string | null;
  start_offset: number | null;
  end_offset: number | null;
  explanation: string;
  suggested_fix: string | null;
  status: FlagStatus;
  resolution_note: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  /** Set when the dismissal was carried over from the same match on the previous version. */
  carried_from: string | null;
};

export type Comment = {
  id: string;
  version_id: string | null;
  author_id: string;
  body: string;
  /** Set when the comment is on a passage of the copy (offsets into that version's body). */
  quote: string | null;
  start_offset: number | null;
  end_offset: number | null;
  created_at: string;
};

export type AuditEvent = {
  id: string;
  version_id: string | null;
  actor_id: string | null;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type User = { id: string; name: string; title: string; role: Role; is_lead: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(what: string, error: { message: string }): never {
  throw new Error(`Could not load ${what}: ${error.message}`);
}

/** Adds the verdict for each row's latest version. */
async function withVerdicts(rows: QueueRow[]): Promise<QueueItem[]> {
  if (rows.length === 0) return [];
  const { data, error } = await db()
    .from("flags")
    .select("version_id, rule_id, severity, status")
    .in(
      "version_id",
      rows.map((r) => r.latest_version_id),
    );
  if (error) fail("flags", error);

  const byVersion = new Map<string, { rule_id: string; severity: Severity; status: FlagStatus }[]>();
  for (const f of data) {
    const list = byVersion.get(f.version_id) ?? [];
    list.push(f);
    byVersion.set(f.version_id, list);
  }
  return rows.map((row) => {
    const tally = tallyFlags(byVersion.get(row.latest_version_id) ?? []);
    return { ...row, tally, verdict: verdictOf(tally) };
  });
}

/** Open blockers first, then the soonest launch date. */
function byPriority(a: QueueItem, b: QueueItem): number {
  const blockers = Number(b.tally.blockers > 0) - Number(a.tally.blockers > 0);
  return blockers || a.launch_date.localeCompare(b.launch_date) || a.title.localeCompare(b.title);
}

/** Whose work: one reviewer's (an id), nobody's yet (null) or everyone's (undefined). */
export type Assignee = string | null | undefined;

export async function getQueue(filter: { statuses: AssetStatus[]; product?: ProductType; assignee?: Assignee }): Promise<QueueItem[]> {
  let query = db().from("asset_queue").select("*").in("status", filter.statuses);
  if (filter.product) query = query.eq("product_type", filter.product);
  if (filter.assignee === null) query = query.is("assignee_id", null);
  else if (filter.assignee) query = query.eq("assignee_id", filter.assignee);
  const { data, error } = await query;
  if (error) fail("the queue", error);
  return (await withVerdicts(data as QueueRow[])).sort(byPriority);
}

/** Status counts for the queue tabs, for the same set of work as the queue. */
export async function getStatusCounts(assignee?: Assignee): Promise<Record<AssetStatus, number>> {
  let query = db().from("assets").select("status");
  if (assignee === null) query = query.is("assignee_id", null);
  else if (assignee) query = query.eq("assignee_id", assignee);
  const { data, error } = await query;
  if (error) fail("asset counts", error);
  const counts: Record<AssetStatus, number> = { submitted: 0, in_review: 0, changes_requested: 0, approved: 0 };
  for (const row of data) counts[row.status as AssetStatus] += 1;
  return counts;
}

/** Assets waiting on compliance: everyone's, or one reviewer's. */
export async function getOpenCount(assigneeId?: string): Promise<number> {
  let query = db().from("assets").select("id", { count: "exact", head: true }).in("status", ["submitted", "in_review"]);
  if (assigneeId) query = query.eq("assignee_id", assigneeId);
  const { count, error } = await query;
  if (error) fail("the open count", error);
  return count ?? 0;
}

/** Work waiting on compliance, split by whose it is, for the queue's scope tabs. */
export async function getOpenCountsFor(reviewerId: string): Promise<{ mine: number; unassigned: number; all: number }> {
  const { data, error } = await db().from("assets").select("assignee_id").in("status", ["submitted", "in_review"]);
  if (error) fail("open counts", error);
  return {
    mine: data.filter((r) => r.assignee_id === reviewerId).length,
    unassigned: data.filter((r) => r.assignee_id === null).length,
    all: data.length,
  };
}

/** One marketer's submissions, or the whole team's (no id). Work waiting on marketing comes first. */
export async function getSubmissions(userId?: string): Promise<QueueItem[]> {
  let query = db().from("asset_queue").select("*").order("latest_submitted_at", { ascending: false });
  if (userId) query = query.eq("created_by", userId);
  const { data, error } = await query;
  if (error) fail("submissions", error);
  const items = await withVerdicts(data as QueueRow[]);
  return items.sort((x, y) => Number(y.status === "changes_requested") - Number(x.status === "changes_requested"));
}

/** Reviewers, for the lead's assignment menu. */
export async function getReviewers(): Promise<User[]> {
  const { data, error } = await db().from("users").select("id, name, title, role, is_lead").eq("role", "reviewer").order("name");
  if (error) fail("reviewers", error);
  return data as User[];
}

export type AssetDetail = {
  asset: QueueRow;
  versions: Version[];
  /** The version being viewed: the requested one, else the latest. */
  version: Version;
  flags: Flag[];
  comments: Comment[];
  audit: AuditEvent[];
  users: Map<string, User>;
};

export async function getAssetDetail(id: string, versionNumber?: number): Promise<AssetDetail | null> {
  if (!UUID.test(id)) return null;
  const client = db();

  const [asset, versions, comments, audit, users] = await Promise.all([
    client.from("asset_queue").select("*").eq("id", id).maybeSingle(),
    client
      .from("asset_versions")
      .select("id, version_number, body, change_note, submitted_by, submitted_at, llm_status")
      .eq("asset_id", id)
      .order("version_number", { ascending: false }),
    client
      .from("comments")
      .select("id, version_id, author_id, body, quote, start_offset, end_offset, created_at")
      .eq("asset_id", id)
      .order("created_at"),
    client
      .from("audit_events")
      .select("id, version_id, actor_id, action, metadata, created_at")
      .eq("asset_id", id)
      .order("created_at"),
    client.from("users").select("id, name, title, role, is_lead"),
  ]);
  if (asset.error) fail("the asset", asset.error);
  if (!asset.data) return null;
  if (versions.error) fail("versions", versions.error);
  if (comments.error) fail("comments", comments.error);
  if (audit.error) fail("the audit log", audit.error);
  if (users.error) fail("users", users.error);

  const allVersions = versions.data as Version[];
  const version = allVersions.find((v) => v.version_number === versionNumber) ?? allVersions[0];

  const flags = await client
    .from("flags")
    .select("*")
    .eq("version_id", version.id)
    .order("start_offset", { ascending: true, nullsFirst: false });
  if (flags.error) fail("flags", flags.error);

  return {
    asset: asset.data as QueueRow,
    versions: allVersions,
    version,
    flags: flags.data as Flag[],
    comments: comments.data as Comment[],
    audit: audit.data as AuditEvent[],
    users: new Map((users.data as User[]).map((u) => [u.id, u])),
  };
}

/** Raw rows for the dashboard; the numbers are computed in lib/metrics.ts. */
export async function getMetricsInput(): Promise<Omit<MetricsInput, "today" | "now">> {
  const [assets, events, versions, flags, reviewers] = await Promise.all([
    db().from("asset_queue").select("id, title, status, launch_date, assignee_id, assignee_name, latest_submitted_at, approved_version_id"),
    db().from("audit_events").select("asset_id, action, created_at").in("action", ["submitted", "approved"]),
    db().from("asset_versions").select("id, version_number"),
    db().from("flags").select("version_id, rule_id, source, severity, status"),
    db().from("users").select("id, name").eq("role", "reviewer").order("name"),
  ]);
  if (assets.error) fail("assets", assets.error);
  if (events.error) fail("audit events", events.error);
  if (versions.error) fail("versions", versions.error);
  if (flags.error) fail("flags", flags.error);
  if (reviewers.error) fail("reviewers", reviewers.error);

  const numberOf = new Map(versions.data.map((v) => [v.id as string, v.version_number as number]));
  return {
    assets: assets.data.map(({ approved_version_id, ...a }) => ({
      ...a,
      approved_version_number: approved_version_id ? (numberOf.get(approved_version_id) ?? null) : null,
    })) as MetricsInput["assets"],
    reviewers: reviewers.data,
    events: events.data,
    flags: flags.data as MetricsInput["flags"],
  };
}

/**
 * The viewer's notifications: recent actions by others on assets they
 * submitted (marketers) or are assigned (reviewers). See lib/notifications.ts.
 */
export async function getNotifications(
  viewer: { id: string; role: Role },
  lastSeen: Date | null,
  now: Date,
): Promise<Notification[]> {
  const mine = await db()
    .from("assets")
    .select("id, title")
    .eq(viewer.role === "marketer" ? "created_by" : "assignee_id", viewer.id);
  if (mine.error) fail("your assets", mine.error);
  if (mine.data.length === 0) return [];

  const [events, users] = await Promise.all([
    db()
      .from("audit_events")
      .select("id, asset_id, actor_id, action, metadata, created_at")
      .in("asset_id", mine.data.map((a) => a.id))
      .in("action", [...NOTIFICATION_ACTIONS])
      .neq("actor_id", viewer.id)
      .order("created_at", { ascending: false })
      .limit(60),
    db().from("users").select("id, name"),
  ]);
  if (events.error) fail("notifications", events.error);
  if (users.error) fail("users", users.error);

  return pickNotifications(
    events.data as NotificationEvent[],
    viewer,
    {
      assets: new Map(mine.data.map((a) => [a.id as string, a.title as string])),
      users: new Map(users.data.map((u) => [u.id as string, u.name as string])),
    },
    lastSeen,
    now,
  );
}
