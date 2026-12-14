/**
 * Runs the real migrations against an in-process Postgres (PGlite) and checks
 * the business rules the database is responsible for enforcing.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

const MIGRATIONS = join(__dirname, "..", "migrations");

let db: PGlite;
let marketer: string;
let reviewer: string; // the compliance lead
let analyst: string;

const blocker = {
  rule_id: "no-credit-check",
  severity: "blocker",
  matched_text: "No credit check",
  start_offset: 10,
  end_offset: 25,
  explanation: "Deceptive if credit is checked.",
  suggested_fix: "Remove the claim.",
};
const warning = { ...blocker, rule_id: "superlative-unsubstantiated", severity: "warning" };

async function asApp<T>(fn: () => Promise<T>): Promise<T> {
  await db.exec("set role service_role");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}

async function call(fnSql: string, params: unknown[] = []) {
  return asApp(() => db.query<Record<string, unknown>>(`select ${fnSql} as result`, params));
}

async function submit(flags: object[] = [blocker, warning], channel = "email", partner: string | null = null) {
  const res = await call(
    "submit_asset($1, $2, 'personal_loan', $3, $4, '2027-01-15', $5, $6::jsonb, 'test-1')",
    [marketer, "Spring promo", channel, partner, "Get $10,000! No credit check!", JSON.stringify(flags)],
  );
  const assetId = res.rows[0].result as string;
  const v = await db.query<{ id: string }>(
    "select id from asset_versions where asset_id = $1 order by version_number desc limit 1",
    [assetId],
  );
  return { assetId, versionId: v.rows[0].id };
}

async function flagsFor(versionId: string) {
  const res = await db.query<{ id: string; severity: string; status: string }>(
    "select id, severity, status from flags where version_id = $1 order by severity",
    [versionId],
  );
  return res.rows;
}

async function assetRow(assetId: string) {
  const res = await db.query<{ status: string; approved_version_id: string | null; assignee_id: string | null }>(
    "select status, approved_version_id, assignee_id from assets where id = $1",
    [assetId],
  );
  return res.rows[0];
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls; -- as on Supabase
  `);
  for (const file of readdirSync(MIGRATIONS).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }
});

beforeEach(async () => {
  await asApp(() => db.query("select reset_demo_data()"));
  const users = await db.query<{ id: string; name: string }>(`
    insert into users (name, title, role, email, is_lead) values
      ('Shaggy Rogers', 'Growth Marketing', 'marketer', 'shaggy@clearpath.example', false),
      ('Scooby-Doo', 'Compliance Lead', 'reviewer', 'scooby@clearpath.example', true),
      ('Velma Dinkley', 'Compliance Analyst', 'reviewer', 'velma@clearpath.example', false)
    returning id, name`);
  const id = (name: string) => users.rows.find((u) => u.name === name)!.id;
  marketer = id("Shaggy Rogers");
  reviewer = id("Scooby-Doo");
  analyst = id("Velma Dinkley");
});

describe("approval", () => {
  it("is blocked until every blocker is dismissed with a reason", async () => {
    const { assetId, versionId } = await submit();
    const [blk] = (await flagsFor(versionId)).filter((f) => f.severity === "blocker");

    await expect(call("approve_asset($1, $2, $3)", [reviewer, assetId, versionId])).rejects.toThrow(
      /unresolved_blockers/,
    );
    await expect(
      call("resolve_flag($1, $2, 'dismissed', $3)", [reviewer, blk.id, "  "]),
    ).rejects.toThrow(/missing_reason/);

    await call("resolve_flag($1, $2, 'dismissed', $3)", [reviewer, blk.id, "Credit is not checked for this product."]);
    await call("approve_asset($1, $2, $3)", [reviewer, assetId, versionId]);

    expect(await assetRow(assetId)).toMatchObject({ status: "approved", approved_version_id: versionId });
    const audit = await db.query<{ action: string; metadata: Record<string, unknown> }>(
      "select action, metadata from audit_events where asset_id = $1 order by created_at, action",
      [assetId],
    );
    const actions = audit.rows.map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(["submitted", "prescreen_completed", "flag_dismissed", "approved"]));
    expect(audit.rows.find((r) => r.action === "approved")!.metadata).toEqual({ version_number: 1 });
    expect(audit.rows.find((r) => r.action === "flag_dismissed")!.metadata.reason).toBe(
      "Credit is not checked for this product.",
    );
  });

  it("stays blocked when a blocker is accepted rather than dismissed", async () => {
    const { assetId, versionId } = await submit();
    const [blk] = (await flagsFor(versionId)).filter((f) => f.severity === "blocker");
    await call("resolve_flag($1, $2, 'accepted', null)", [reviewer, blk.id]);
    await expect(call("approve_asset($1, $2, $3)", [reviewer, assetId, versionId])).rejects.toThrow(
      /unresolved_blockers/,
    );
  });

  it("allows warnings to stay open", async () => {
    const { assetId, versionId } = await submit([warning]);
    await call("approve_asset($1, $2, $3)", [reviewer, assetId, versionId]);
    expect((await assetRow(assetId)).status).toBe("approved");
  });

  it("rejects a version that is no longer the latest", async () => {
    const { assetId, versionId: v1 } = await submit([]);
    await call("request_changes($1, $2, $3, $4)", [reviewer, assetId, v1, "Add the APR."]);
    await call("resubmit_asset($1, $2, $3, $4, '[]'::jsonb, 'test-1')", [marketer, assetId, "Now with APR", "Added APR"]);
    await expect(call("approve_asset($1, $2, $3)", [reviewer, assetId, v1])).rejects.toThrow(/not_latest_version/);
  });

  it("can only be done by a reviewer", async () => {
    const { assetId, versionId } = await submit([]);
    await expect(call("approve_asset($1, $2, $3)", [marketer, assetId, versionId])).rejects.toThrow(/forbidden/);
  });
});

describe("review workflow", () => {
  it("assigning moves a submission into review", async () => {
    const { assetId } = await submit();
    await call("assign_to_me($1, $2)", [reviewer, assetId]);
    expect(await assetRow(assetId)).toMatchObject({ status: "in_review", assignee_id: reviewer });
  });

  it("request changes requires a comment and posts it to the thread", async () => {
    const { assetId, versionId } = await submit();
    await expect(call("request_changes($1, $2, $3, '')", [reviewer, assetId, versionId])).rejects.toThrow(
      /missing_comment/,
    );
    await call("request_changes($1, $2, $3, $4)", [reviewer, assetId, versionId, "Add the APR."]);
    expect((await assetRow(assetId)).status).toBe("changes_requested");
    const comments = await db.query("select body from comments where asset_id = $1", [assetId]);
    expect(comments.rows).toEqual([{ body: "Add the APR." }]);
  });

  it("resubmitting creates v2, reruns flags and returns to the assignee", async () => {
    const { assetId, versionId: v1 } = await submit();
    await call("assign_to_me($1, $2)", [reviewer, assetId]);
    await call("request_changes($1, $2, $3, $4)", [reviewer, assetId, v1, "Fix it."]);
    await expect(
      call("resubmit_asset($1, $2, $3, '', '[]'::jsonb, 'test-1')", [marketer, assetId, "v2 body"]),
    ).rejects.toThrow(/missing_note/);
    await call("resubmit_asset($1, $2, $3, $4, $5::jsonb, 'test-1')", [
      marketer, assetId, "v2 body", "Removed the claim", JSON.stringify([warning]),
    ]);
    const q = await db.query<{ latest_version_number: number; status: string; unresolved_blockers: number }>(
      "select latest_version_number, status, unresolved_blockers from asset_queue where id = $1",
      [assetId],
    );
    expect(q.rows[0]).toEqual({ latest_version_number: 2, status: "in_review", unresolved_blockers: 0 });
  });

  it("a dismissal carries to the next version when the same text is flagged again", async () => {
    const changed = { ...warning, rule_id: "fixed-rate-claim", matched_text: "fixed" };
    const { assetId, versionId: v1 } = await submit([blocker, warning, changed]);
    await call("assign_to_me($1, $2)", [reviewer, assetId]);
    const ids = await db.query<{ id: string; rule_id: string }>("select id, rule_id from flags where version_id = $1", [v1]);
    const id = (rule: string) => ids.rows.find((r) => r.rule_id === rule)!.id;
    await call("resolve_flag($1, $2, 'dismissed', $3)", [reviewer, id("no-credit-check"), "Partner runs no hard pull."]);
    await call("resolve_flag($1, $2, 'accepted', null)", [reviewer, id("superlative-unsubstantiated")]);
    await call("resolve_flag($1, $2, 'dismissed', null)", [reviewer, id("fixed-rate-claim")]);
    await call("request_changes($1, $2, $3, $4)", [reviewer, assetId, v1, "Fix it."]);

    // v2 still has the dismissed blocker and the confirmed warning; the third match changed.
    const v2Flags = [blocker, warning, { ...changed, matched_text: "fixed for life" }];
    await call("resubmit_asset($1, $2, $3, $4, $5::jsonb, 'test-1')", [marketer, assetId, "v2 body", "Edits", JSON.stringify(v2Flags)]);
    const v2 = await db.query<{ rule_id: string; status: string; resolution_note: string | null; carried: boolean }>(
      `select f.rule_id, f.status, f.resolution_note, f.carried_from is not null as carried
       from flags f join asset_versions v on v.id = f.version_id
       where v.asset_id = $1 and v.version_number = 2 order by f.rule_id`,
      [assetId],
    );
    expect(v2.rows).toEqual([
      { rule_id: "fixed-rate-claim", status: "open", resolution_note: null, carried: false },
      { rule_id: "no-credit-check", status: "dismissed", resolution_note: "Partner runs no hard pull.", carried: true },
      { rule_id: "superlative-unsubstantiated", status: "open", resolution_note: null, carried: false },
    ]);
    const events = await db.query("select metadata from audit_events where asset_id = $1 and action = 'dismissals_carried'", [assetId]);
    expect(events.rows).toEqual([{ metadata: { count: 1, from_version: 1 } }]);
  });

  it("only the compliance lead can assign work to someone else", async () => {
    const { assetId } = await submit();
    await expect(call("assign_asset($1, $2, $3)", [analyst, assetId, reviewer])).rejects.toThrow(/only the compliance lead/);
    await expect(call("assign_asset($1, $2, $3)", [reviewer, assetId, marketer])).rejects.toThrow(/invalid_assignee/);
    await call("assign_asset($1, $2, $3)", [reviewer, assetId, analyst]);
    expect(await assetRow(assetId)).toMatchObject({ status: "in_review", assignee_id: analyst });
    // Anyone on the team can still take work themselves.
    await call("assign_asset($1, $2, $3)", [analyst, assetId, analyst]);
    const events = await db.query("select metadata from audit_events where asset_id = $1 and action = 'assigned'", [assetId]);
    expect(events.rows).toEqual([{ metadata: { previous_assignee_id: null, assignee_id: analyst } }]);
  });

  it("only the original submitter can resubmit", async () => {
    const { assetId, versionId } = await submit();
    await call("request_changes($1, $2, $3, $4)", [reviewer, assetId, versionId, "Fix it."]);
    const other = await db.query<{ id: string }>(
      "insert into users (name, title, role, email) values ('Fred Jones', 'Growth Marketing', 'marketer', 'fred@clearpath.example') returning id",
    );
    await expect(
      call("resubmit_asset($1, $2, $3, $4, '[]'::jsonb, 'test-1')", [other.rows[0].id, assetId, "v2", "Mine now"]),
    ).rejects.toThrow(/forbidden: only the marketer who submitted/);
    expect((await assetRow(assetId)).status).toBe("changes_requested");
  });

  it("flags on an older version cannot be resolved", async () => {
    const { assetId, versionId: v1 } = await submit();
    const [blk] = await flagsFor(v1);
    await call("request_changes($1, $2, $3, $4)", [reviewer, assetId, v1, "Fix it."]);
    await call("resubmit_asset($1, $2, $3, $4, '[]'::jsonb, 'test-1')", [marketer, assetId, "v2", "Fixed"]);
    await expect(call("resolve_flag($1, $2, 'accepted', null)", [reviewer, blk.id])).rejects.toThrow(
      /not_latest_version/,
    );
  });

  it("comments can point at a passage of one version", async () => {
    const { assetId, versionId } = await submit();
    await call("add_comment($1, $2, $3, $4, $5, $6, $7)", [reviewer, assetId, versionId, "Soften this.", "Act now", 0, 7]);
    await call("add_comment($1, $2, $3, $4)", [marketer, assetId, versionId, "Thanks, on it."]);
    const rows = await db.query("select body, quote, start_offset, end_offset from comments where asset_id = $1 order by created_at", [
      assetId,
    ]);
    expect(rows.rows).toEqual([
      { body: "Soften this.", quote: "Act now", start_offset: 0, end_offset: 7 },
      { body: "Thanks, on it.", quote: null, start_offset: null, end_offset: null },
    ]);
    // A passage needs a version and a real range.
    await expect(call("add_comment($1, $2, null, $3, $4, $5, $6)", [reviewer, assetId, "x", "Act", 0, 3])).rejects.toThrow(
      /comments_anchor/,
    );
    await expect(call("add_comment($1, $2, $3, $4, $5, $6, $7)", [reviewer, assetId, versionId, "x", "Act", 5, 5])).rejects.toThrow(
      /comments_anchor/,
    );
  });

  it("affiliate assets require a partner name", async () => {
    await expect(submit([], "affiliate", null)).rejects.toThrow(/affiliate_requires_partner/);
    await expect(submit([], "affiliate", "LendWise Media")).resolves.toBeTruthy();
  });
});

describe("LLM layer limits", () => {
  it("can add warnings but never a blocker", async () => {
    const { versionId } = await submit([]);
    const llmFlag = {
      category: "urgency",
      severity: "warning",
      matched_text: "No credit check",
      start_offset: 10,
      end_offset: 25,
      explanation: "Pressure tactic.",
      suggested_fix: null,
    };
    await call("record_llm_review($1, true, $2::jsonb, 'test-model', null)", [versionId, JSON.stringify([llmFlag])]);
    const v = await db.query("select llm_status from asset_versions where id = $1", [versionId]);
    expect(v.rows[0]).toEqual({ llm_status: "completed" });

    const { versionId: v2 } = await submit([]);
    await expect(
      call("record_llm_review($1, true, $2::jsonb, 'test-model', null)", [
        v2,
        JSON.stringify([{ ...llmFlag, severity: "blocker" }]),
      ]),
    ).rejects.toThrow(/llm_never_blocks/);
  });

  it("records a failure without touching rule flags", async () => {
    const { versionId } = await submit();
    await call("record_llm_review($1, false, null, 'test-model', 'timeout')", [versionId]);
    const v = await db.query("select llm_status from asset_versions where id = $1", [versionId]);
    expect(v.rows[0]).toEqual({ llm_status: "failed" });
    expect(await flagsFor(versionId)).toHaveLength(2);
  });
});

describe("audit log and access", () => {
  it("is append-only, even for the database owner", async () => {
    const { assetId } = await submit();
    await expect(db.query("update audit_events set action = 'x' where asset_id = $1", [assetId])).rejects.toThrow(
      /append-only/,
    );
    await expect(db.query("delete from audit_events where asset_id = $1", [assetId])).rejects.toThrow(/append-only/);
  });

  it("gives the app role no update or delete on the audit log", async () => {
    const { assetId } = await submit();
    await expect(
      asApp(() => db.query("update audit_events set action = 'x' where asset_id = $1", [assetId])),
    ).rejects.toThrow(/permission denied/);
    await expect(asApp(() => db.query("delete from assets where id = $1", [assetId]))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("gives the publishable-key role no access at all", async () => {
    await db.exec("set role anon");
    try {
      await expect(db.query("select * from users")).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from asset_queue")).rejects.toThrow(/permission denied/);
      await expect(db.query(`select approve_asset(gen_random_uuid(), gen_random_uuid(), gen_random_uuid())`)).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await db.exec("reset role");
    }
  });
});
