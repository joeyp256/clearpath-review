import "server-only";
import type { MetricsInput } from "./metrics";
import { db } from "./db";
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

export type User = { id: string; name: string; title: string; role: Role };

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

export async function getQueue(filter: { statuses: AssetStatus[]; product?: ProductType }): Promise<QueueItem[]> {
  let query = db().from("asset_queue").select("*").in("status", filter.statuses);
  if (filter.product) query = query.eq("product_type", filter.product);
  const { data, error } = await query;
  if (error) fail("the queue", error);
  return (await withVerdicts(data as QueueRow[])).sort(byPriority);
}

/** Status counts for the queue tabs. */
export async function getStatusCounts(): Promise<Record<AssetStatus, number>> {
  const { data, error } = await db().from("assets").select("status");
  if (error) fail("asset counts", error);
  const counts: Record<AssetStatus, number> = { submitted: 0, in_review: 0, changes_requested: 0, approved: 0 };
  for (const row of data) counts[row.status as AssetStatus] += 1;
  return counts;
}

export async function getSubmissionsBy(userId: string): Promise<QueueItem[]> {
  const { data, error } = await db()
    .from("asset_queue")
    .select("*")
    .eq("created_by", userId)
    .order("latest_submitted_at", { ascending: false });
  if (error) fail("your submissions", error);
  const items = await withVerdicts(data as QueueRow[]);
  // Items waiting on the marketer come first; the rest stay newest first.
  return items.sort((x, y) => Number(y.status === "changes_requested") - Number(x.status === "changes_requested"));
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
    client.from("users").select("id, name, title, role"),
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
export async function getMetricsInput(): Promise<Omit<MetricsInput, "today">> {
  const [assets, events, versions, flags] = await Promise.all([
    db().from("assets").select("id, status, launch_date"),
    db().from("audit_events").select("asset_id, action, created_at").in("action", ["submitted", "approved"]),
    db().from("asset_versions").select("id, asset_id"),
    db().from("flags").select("version_id, rule_id, source, severity"),
  ]);
  if (assets.error) fail("assets", assets.error);
  if (events.error) fail("audit events", events.error);
  if (versions.error) fail("versions", versions.error);
  if (flags.error) fail("flags", flags.error);

  const assetOf = new Map(versions.data.map((v) => [v.id as string, v.asset_id as string]));
  return {
    assets: assets.data as MetricsInput["assets"],
    events: events.data,
    flags: flags.data.map((f) => ({ ...f, asset_id: assetOf.get(f.version_id) ?? "" })) as MetricsInput["flags"],
  };
}
