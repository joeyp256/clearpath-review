"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { CopyBody } from "@/lib/copy-schema";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/db-errors";
import type { Channel, ProductType } from "@/lib/domain";
import { runLlmReview } from "@/lib/prescreen";
import { RULES_VERSION, runRules } from "@/lib/rules";
import { getViewer } from "@/lib/viewer";

const ResubmitSchema = z.object({
  assetId: z.uuid(),
  body: CopyBody,
  change_note: z.string().trim().min(1, "Say what you changed.").max(500, "Keep the note under 500 characters."),
});

export type ResubmitField = "body" | "change_note";
export type ResubmitState = { error?: string; fieldErrors?: Partial<Record<ResubmitField, string>> };

export async function resubmitAsset(_prev: ResubmitState, formData: FormData): Promise<ResubmitState> {
  const viewer = await getViewer();
  if (viewer.role !== "marketer") return { error: "Switch to the Marketer view to resubmit." };

  const parsed = ResubmitSchema.safeParse({
    assetId: formData.get("assetId") ?? "",
    body: formData.get("body") ?? "",
    change_note: formData.get("change_note") ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: ResubmitState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (field === "body" || field === "change_note") fieldErrors[field] ??= issue.message;
      else return { error: "This asset could not be found." };
    }
    return { fieldErrors };
  }
  const { assetId, body, change_note } = parsed.data;

  // Product and channel come from the stored asset, never from the form:
  // they decide which rules run.
  const { data: asset, error: loadError } = await db()
    .from("asset_queue")
    .select("product_type, channel, latest_version_id")
    .eq("id", assetId)
    .maybeSingle();
  if (loadError) return { error: userMessage(loadError) };
  if (!asset) return { error: "This asset could not be found." };

  const { data: latest } = await db().from("asset_versions").select("body").eq("id", asset.latest_version_id).single();
  if (latest?.body === body) return { fieldErrors: { body: "The copy is the same as the current version. Make the requested changes first." } };

  const flags = runRules({ text: body, productType: asset.product_type as ProductType, channel: asset.channel as Channel });
  const { data: versionId, error } = await db().rpc("resubmit_asset", {
    p_actor: viewer.id,
    p_asset: assetId,
    p_body: body,
    p_change_note: change_note,
    p_flags: flags,
    p_rules_version: RULES_VERSION,
  });
  if (error) return { error: userMessage(error) };
  after(() => runLlmReview(versionId as string));

  revalidatePath("/queue");
  revalidatePath("/my-submissions");
  revalidatePath(`/assets/${assetId}`);
  redirect(`/assets/${assetId}?resubmitted=1`);
}
