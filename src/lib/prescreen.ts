import "server-only";

/**
 * Runs the LLM layer for one version and records the result. Called after the
 * response is sent (submit, resubmit) or directly (Retry AI review). Never
 * throws: any failure is recorded as `failed`, and the rule flags stand.
 */
import { db } from "./db";
import type { Channel, ProductType } from "./domain";
import { flagDisplay } from "./flag-display";
import { DEFAULT_GEMINI_MODEL, failureReason, reviewCopy } from "./llm-review";

export async function runLlmReview(versionId: string): Promise<void> {
  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const record = (succeeded: boolean, flags: unknown[] | null, error: string | null) =>
    db().rpc("record_llm_review", { p_version: versionId, p_succeeded: succeeded, p_flags: flags, p_model: model, p_error: error });

  try {
    const { data: version, error } = await db()
      .from("asset_versions")
      .select("body, asset_id, flags(rule_id, source)")
      .eq("id", versionId)
      .single();
    if (error || !version) throw new Error("load_failed");
    // Loaded separately: assets and asset_versions are linked twice (asset_id and
    // approved_version_id), so an embedded select would be ambiguous.
    const { data: asset, error: assetError } = await db()
      .from("assets")
      .select("product_type, channel")
      .eq("id", version.asset_id)
      .single<{ product_type: ProductType; channel: Channel }>();
    if (assetError || !asset) throw new Error("load_failed");
    const ruleFlags = (version.flags as { rule_id: string; source: string }[]).filter((f) => f.source === "rule");

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("not_configured");

    const result = await reviewCopy(
      {
        text: version.body,
        productType: asset.product_type,
        channel: asset.channel,
        ruleFindings: [...new Set(ruleFlags.map((f) => flagDisplay(f.rule_id).title))],
      },
      { apiKey, model },
    );
    const { error: saveError } = await record(true, result.flags, null);
    if (saveError) console.error("record_llm_review failed", saveError.message);
  } catch (error) {
    const reason = error instanceof Error && /^(not_configured|load_failed)$/.test(error.message) ? error.message : failureReason(error);
    console.error(`AI review failed for version ${versionId}: ${reason}`);
    const { error: saveError } = await record(false, null, reason);
    if (saveError) console.error("record_llm_review failed", saveError.message);
  }
}
