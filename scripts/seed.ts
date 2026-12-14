/**
 * Resets the demo database to a known state.
 *
 *   npm run seed
 *
 * Every flag comes from the real rules engine, and every version gets a real
 * AI review (Gemini) when GEMINI_API_KEY is set; otherwise it's recorded as failed. Each asset's history (assign,
 * resolve flags, request changes, resubmit, approve) is replayed with
 * backdated timestamps, and writes the same rows and audit metadata as the
 * database functions in supabase/migrations/*_functions.sql. Seed rows are
 * inserted directly because those functions always stamp now().
 */
import { createClient } from "@supabase/supabase-js";
import ws from "ws";
import { SEED_ASSETS, type SeedAsset } from "../src/fixtures/seed-assets";
import { COMPANY_TIME_ZONE, todayIn } from "../src/lib/dates";
import { flagDisplay } from "../src/lib/flag-display";
import { DEFAULT_GEMINI_MODEL, failureReason, llmConfigFromEnv, reviewCopy } from "../src/lib/llm-review";
import { RULES_VERSION, runRules } from "../src/lib/rules";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local");
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { persistSession: false },
  realtime: { transport: ws as unknown as typeof WebSocket }, // unused, but required on Node < 22
});

const SEED_USERS = [
  { name: "Fred Jones", title: "Growth Marketing", role: "marketer" },
  { name: "Shaggy Rogers", title: "Mystery Machine Media (affiliate)", role: "marketer" },
  { name: "Scooby-Doo", title: "Compliance Lead", role: "reviewer" },
  { name: "Velma Dinkley", title: "Compliance Analyst", role: "reviewer" },
] as const;

type UserName = (typeof SEED_USERS)[number]["name"];

/** Calendar dates are computed in Pacific time, where the compliance team works. */

// ---------------------------------------------------------------------------
// Each asset's story

type Step =
  | { at: Date; do: "submit"; by: UserName }
  | { at: Date; do: "assign"; by: UserName }
  | { at: Date; do: "resolve"; by: UserName; ruleId: string; decision: "accepted" | "dismissed"; reason?: string }
  | { at: Date; do: "request_changes"; by: UserName; comment: string }
  | { at: Date; do: "comment"; by: UserName; body: string; quote?: string }
  | { at: Date; do: "resubmit"; by: UserName }
  | { at: Date; do: "approve"; by: UserName };

type Story = { asset: SeedAsset; launchInDays: number; steps: Step[] };

const NOW = new Date();
function ago(days: number, hours = 0, minutes = 0): Date {
  return new Date(NOW.getTime() - ((days * 24 + hours) * 60 + minutes) * 60_000);
}

const byKey = (key: string) => {
  const asset = SEED_ASSETS.find((a) => a.key === key);
  if (!asset) throw new Error(`No seed asset ${key}`);
  return asset;
};

const STORIES: Story[] = [
  {
    asset: byKey("approved-prescreen-email"),
    launchInDays: -2,
    steps: [
      { at: ago(9, 6), do: "submit", by: "Fred Jones" },
      { at: ago(8, 22), do: "assign", by: "Velma Dinkley" },
      {
        at: ago(8, 21, 40),
        do: "resolve",
        by: "Velma Dinkley",
        ruleId: "preapproved-claim",
        decision: "dismissed",
        reason: "Firm offer of credit to a prescreened list. The FCRA prescreen & opt-out notice is in the footer.",
      },
      { at: ago(8, 21, 30), do: "approve", by: "Velma Dinkley" },
    ],
  },
  {
    asset: byKey("loan-email-v2"),
    launchInDays: 6,
    steps: [
      { at: ago(6, 3), do: "submit", by: "Fred Jones" },
      { at: ago(5, 22), do: "assign", by: "Scooby-Doo" },
      { at: ago(5, 21, 50), do: "resolve", by: "Scooby-Doo", ruleId: "trigger-term-closed-end", decision: "accepted" },
      {
        at: ago(5, 21, 48),
        do: "comment",
        by: "Scooby-Doo",
        quote: "payments of $336",
        body: "Round numbers in a payment example read as a promise. Use the exact payment and footnote the APR and term.",
      },
      {
        at: ago(5, 21, 45),
        do: "request_changes",
        by: "Scooby-Doo",
        comment:
          "The payment example is a Reg Z triggering term, so the APR has to be right there with it. Please add the APR range and a representative example.",
      },
      { at: ago(4, 23), do: "comment", by: "Fred Jones", body: "On it. Legal is confirming the APR range today." },
      { at: ago(2, 1), do: "resubmit", by: "Fred Jones" },
    ],
  },
  {
    asset: byKey("mortgage-landing-page"),
    launchInDays: -1,
    steps: [
      { at: ago(4, 5), do: "submit", by: "Fred Jones" },
      { at: ago(4, 2), do: "assign", by: "Velma Dinkley" },
      { at: ago(4, 1, 50), do: "resolve", by: "Velma Dinkley", ruleId: "missing-nmls", decision: "accepted" },
      { at: ago(4, 1, 49), do: "resolve", by: "Velma Dinkley", ruleId: "missing-equal-housing", decision: "accepted" },
      { at: ago(4, 1, 48), do: "resolve", by: "Velma Dinkley", ruleId: "rate-without-apr", decision: "accepted" },
      { at: ago(4, 1, 47), do: "resolve", by: "Velma Dinkley", ruleId: "trigger-term-closed-end", decision: "accepted" },
      {
        at: ago(4, 1, 45),
        do: "comment",
        by: "Velma Dinkley",
        quote: "lowest fixed rate",
        body: "Lowest compared to what? We need a dated source for this, or drop \"lowest\".",
      },
      {
        at: ago(4, 1, 43),
        do: "comment",
        by: "Velma Dinkley",
        quote: "Rates are climbing.",
        body: "We can't say where rates are going. Please cut this line; it reads as pressure to act now.",
      },
      {
        at: ago(4, 1, 40),
        do: "request_changes",
        by: "Velma Dinkley",
        comment:
          "This can't run without the NMLS ID, the Equal Housing Lender line and an APR next to the 5.99%. Also, please either substantiate \"lowest\" or drop it.",
      },
    ],
  },
  {
    asset: byKey("clean-card-email"),
    launchInDays: 9,
    steps: [
      { at: ago(2, 4), do: "submit", by: "Fred Jones" },
      { at: ago(1, 3), do: "assign", by: "Scooby-Doo" },
    ],
  },
  {
    asset: byKey("loan-social-post"),
    launchInDays: 2,
    steps: [{ at: ago(0, 20), do: "submit", by: "Shaggy Rogers" }],
  },
  {
    asset: byKey("affiliate-blog-injection"),
    launchInDays: 5,
    steps: [{ at: ago(0, 3), do: "submit", by: "Shaggy Rogers" }],
  },
];

// ---------------------------------------------------------------------------
// Replaying a story

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function plusSeconds(d: Date, s: number): string {
  return new Date(d.getTime() + s * 1000).toISOString();
}

async function insert<T extends Record<string, unknown>>(table: string, row: T): Promise<string> {
  const { data, error } = await supabase.from(table).insert(row).select("id").single();
  if (error) throw new Error(`insert into ${table}: ${error.message}`);
  return data.id as string;
}

async function seedStory(story: Story, users: Map<UserName, string>, today: string) {
  const { asset } = story;
  const audit = (assetId: string, versionId: string | null, actor: UserName | null, action: string, at: Date | string, metadata: object) =>
    insert("audit_events", {
      asset_id: assetId,
      version_id: versionId,
      actor_id: actor ? users.get(actor)! : null,
      action,
      metadata,
      created_at: typeof at === "string" ? at : at.toISOString(),
    });

  let assetId = "";
  let status = "submitted";
  let assignee: UserName | null = null;
  let approvedVersionId: string | null = null;
  let versionIndex = -1;
  let versionId = "";
  let flagIds: { id: string; rule_id: string; severity: string }[] = [];
  let aiFlags = 0;

  async function addVersion(at: Date, by: UserName, action: "submitted" | "resubmitted") {
    versionIndex += 1;
    const version = asset.versions[versionIndex];
    if (!version) throw new Error(`${asset.key} has no version ${versionIndex + 1}`);
    versionId = await insert("asset_versions", {
      asset_id: assetId,
      version_number: versionIndex + 1,
      body: version.body,
      change_note: version.changeNote ?? null,
      submitted_by: users.get(by)!,
      submitted_at: at.toISOString(),
    });

    const flags = runRules({ text: version.body, productType: asset.productType, channel: asset.channel });
    flagIds = [];
    for (const f of flags) {
      const id = await insert("flags", { ...f, version_id: versionId, source: "rule" });
      flagIds.push({ id, rule_id: f.rule_id, severity: f.severity });
    }

    const metadata =
      action === "submitted"
        ? { version_number: versionIndex + 1 }
        : { version_number: versionIndex + 1, change_note: version.changeNote };
    await audit(assetId, versionId, by, action, at, metadata);
    await audit(assetId, versionId, null, "prescreen_completed", plusSeconds(at, 2), {
      rules_version: RULES_VERSION,
      rule_flags: flags.length,
    });
    await seedAiReview(versionId, version.body, flags.map((f) => flagDisplay(f.rule_id).title), plusSeconds(at, 9));
  }

  /** Same rows and audit metadata as record_llm_review, with a backdated time. */
  async function seedAiReview(id: string, body: string, ruleFindings: string[], at: string) {
    const config = llmConfigFromEnv();
    let model = config?.model ?? DEFAULT_GEMINI_MODEL;
    let succeeded = false;
    let count = 0;
    let reason: string | null = null;
    try {
      if (!config) throw new Error("not_configured");
      const review = await reviewCopy(
        { text: body, productType: asset.productType, channel: asset.channel, ruleFindings: [...new Set(ruleFindings)] },
        config,
      );
      model = review.model;
      for (const f of review.flags) {
        const { category, ...flag } = f;
        await insert("flags", { ...flag, rule_id: `llm:${category}`, source: "llm", version_id: id });
      }
      succeeded = true;
      count = review.flags.length;
    } catch (error) {
      reason = error instanceof Error && error.message === "not_configured" ? "not_configured" : failureReason(error);
      console.warn(`  AI review failed for ${asset.key}: ${reason}`);
    }
    const { error } = await supabase
      .from("asset_versions")
      .update({ llm_status: succeeded ? "completed" : "failed", llm_completed_at: at })
      .eq("id", id);
    if (error) throw new Error(`update llm status: ${error.message}`);
    await audit(assetId, id, null, succeeded ? "ai_review_completed" : "ai_review_failed", at, {
      model,
      llm_flags: count,
      error: reason,
    });
    aiFlags += count;
  }

  for (const step of story.steps) {
    const actor = users.get(step.by)!;
    switch (step.do) {
      case "submit": {
        assetId = await insert("assets", {
          title: asset.title,
          product_type: asset.productType,
          channel: asset.channel,
          partner_name: asset.partnerName ?? null,
          launch_date: addDays(today, story.launchInDays),
          created_by: actor,
          created_at: step.at.toISOString(),
        });
        await addVersion(step.at, step.by, "submitted");
        break;
      }
      case "assign": {
        await audit(assetId, versionId, step.by, "assigned", step.at, {
          previous_assignee_id: assignee ? users.get(assignee)! : null,
        });
        assignee = step.by;
        status = "in_review";
        break;
      }
      case "resolve": {
        const targets = flagIds.filter((f) => f.rule_id === step.ruleId);
        if (targets.length === 0) throw new Error(`${asset.key}: no ${step.ruleId} flag to resolve`);
        for (const f of targets) {
          const { error } = await supabase
            .from("flags")
            .update({
              status: step.decision,
              resolution_note: step.reason ?? null,
              resolved_by: actor,
              resolved_at: step.at.toISOString(),
            })
            .eq("id", f.id);
          if (error) throw new Error(`resolve flag: ${error.message}`);
          await audit(assetId, versionId, step.by, step.decision === "accepted" ? "flag_accepted" : "flag_dismissed", step.at, {
            flag_id: f.id,
            rule_id: f.rule_id,
            severity: f.severity,
            source: "rule",
            reason: step.reason ?? null,
          });
        }
        break;
      }
      case "request_changes": {
        const commentId = await insert("comments", {
          asset_id: assetId,
          version_id: versionId,
          author_id: actor,
          body: step.comment,
          created_at: step.at.toISOString(),
        });
        await audit(assetId, versionId, step.by, "changes_requested", step.at, {
          comment_id: commentId,
          version_number: versionIndex + 1,
        });
        status = "changes_requested";
        break;
      }
      case "comment": {
        // A comment on a passage points at the first place the quote appears in this version.
        let anchor = {};
        if (step.quote) {
          const start = asset.versions[versionIndex].body.indexOf(step.quote);
          if (start < 0) throw new Error(`Seed comment quote not found in ${asset.key}: ${step.quote}`);
          anchor = { quote: step.quote, start_offset: start, end_offset: start + step.quote.length };
        }
        const commentId = await insert("comments", {
          asset_id: assetId,
          version_id: versionId,
          author_id: actor,
          body: step.body,
          ...anchor,
          created_at: step.at.toISOString(),
        });
        await audit(assetId, versionId, step.by, "commented", step.at, {
          comment_id: commentId,
          ...(step.quote ? { quote: step.quote } : {}),
        });
        break;
      }
      case "resubmit": {
        await addVersion(step.at, step.by, "resubmitted");
        status = assignee ? "in_review" : "submitted";
        break;
      }
      case "approve": {
        const unresolved = flagIds.filter((f) => f.severity === "blocker");
        if (unresolved.length > 0) {
          const { data } = await supabase.from("flags").select("status").in("id", unresolved.map((f) => f.id));
          if (data?.some((f) => f.status !== "dismissed")) {
            throw new Error(`${asset.key}: cannot approve with unresolved blockers`);
          }
        }
        await audit(assetId, versionId, step.by, "approved", step.at, { version_number: versionIndex + 1 });
        status = "approved";
        approvedVersionId = versionId;
        break;
      }
    }
  }

  const { error } = await supabase
    .from("assets")
    .update({
      status,
      assignee_id: assignee ? users.get(assignee)! : null,
      approved_version_id: approvedVersionId,
    })
    .eq("id", assetId);
  if (error) throw new Error(`update asset: ${error.message}`);

  return { title: asset.title, status, versions: versionIndex + 1, flags: flagIds.length, aiFlags };
}

async function main() {
  const reset = await supabase.rpc("reset_demo_data");
  if (reset.error) throw reset.error;

  const inserted = await supabase.from("users").insert(SEED_USERS).select("id, name");
  if (inserted.error) throw inserted.error;
  const users = new Map(inserted.data.map((u) => [u.name as UserName, u.id as string]));
  console.log(`Seeded ${users.size} users: ${[...users.keys()].join(", ")}`);

  const today = todayIn(COMPANY_TIME_ZONE, NOW);
  for (const story of STORIES) {
    const r = await seedStory(story, users, today);
    console.log(`  ${r.status.padEnd(17)} v${r.versions}  ${String(r.flags).padStart(2)} rule + ${r.aiFlags} AI flags  ${r.title}`);
  }
}

main().catch((err) => {
  console.error("Seed failed:", err.message ?? err);
  process.exit(1);
});
