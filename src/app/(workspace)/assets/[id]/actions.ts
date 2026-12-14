"use server";

/**
 * Reviewer decisions and comments. Each action checks its input and the
 * viewer's role, then calls one database function that checks its own
 * preconditions, changes state and writes the audit event in one transaction.
 * Server actions are public endpoints, so every argument is validated here.
 */
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { userMessage } from "@/lib/db-errors";
import { runLlmReview } from "@/lib/prescreen";
import { getViewer, type Viewer } from "@/lib/viewer";

export type ActionResult = { error?: string };

const Id = z.uuid();
const MAX_TEXT = 2000;
const Text = (empty: string) =>
  z.string().trim().min(1, empty).max(MAX_TEXT, `Keep it under ${MAX_TEXT.toLocaleString()} characters.`);

async function asReviewer(): Promise<Viewer | ActionResult> {
  const viewer = await getViewer();
  return viewer.role === "reviewer" ? viewer : { error: "Only compliance reviewers can do this. Sign in as Scooby or Velma." };
}

function isViewer(v: Viewer | ActionResult): v is Viewer {
  return "id" in v;
}

async function run(assetId: string, fn: string, args: Record<string, unknown>): Promise<ActionResult> {
  const { error } = await db().rpc(fn, args);
  if (error) return { error: userMessage(error) };
  revalidatePath("/queue");
  revalidatePath("/submissions");
  revalidatePath(`/assets/${assetId}`);
  refresh();
  return {};
}

function invalid(result: { error: z.ZodError }): ActionResult {
  return { error: result.error.issues[0]?.message ?? "Invalid input." };
}

export async function assignToMe(assetId: string): Promise<ActionResult> {
  const parsed = Id.safeParse(assetId);
  if (!parsed.success) return invalid(parsed);
  const viewer = await asReviewer();
  if (!isViewer(viewer)) return viewer;
  return run(parsed.data, "assign_to_me", { p_actor: viewer.id, p_asset: parsed.data });
}

/** Assign to a reviewer. The database lets only the compliance lead assign someone else. */
export async function assignAsset(input: { assetId: string; assigneeId: string }): Promise<ActionResult> {
  const parsed = z.object({ assetId: Id, assigneeId: Id }).safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const viewer = await asReviewer();
  if (!isViewer(viewer)) return viewer;
  if (parsed.data.assigneeId !== viewer.id && !viewer.isLead) {
    return { error: "Only the compliance lead can assign work to someone else." };
  }
  const { assetId, assigneeId } = parsed.data;
  return run(assetId, "assign_asset", { p_actor: viewer.id, p_asset: assetId, p_assignee: assigneeId });
}

const ResolveInput = z.object({
  assetId: Id,
  /** Every match of one rule; the reviewer decides once for all of them. */
  flagIds: z.array(Id).min(1).max(20),
  decision: z.enum(["accepted", "dismissed"]),
  note: z.string().trim().max(MAX_TEXT, `Keep it under ${MAX_TEXT.toLocaleString()} characters.`),
});

export async function resolveFlag(input: z.input<typeof ResolveInput>): Promise<ActionResult> {
  const parsed = ResolveInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const viewer = await asReviewer();
  if (!isViewer(viewer)) return viewer;
  const { assetId, flagIds, decision, note } = parsed.data;
  // One call per match. Each is checked and audited on its own; if one fails
  // (e.g. someone else resolved it first), the rest stop and the error shows.
  for (const flagId of flagIds) {
    const { error } = await db().rpc("resolve_flag", { p_actor: viewer.id, p_flag: flagId, p_decision: decision, p_note: note || null });
    if (error) return { error: userMessage(error) };
  }
  revalidatePath("/queue");
  revalidatePath("/submissions");
  revalidatePath(`/assets/${assetId}`);
  refresh();
  return {};
}

const DecisionInput = z.object({ assetId: Id, versionId: Id });

export async function approveAsset(input: z.input<typeof DecisionInput>): Promise<ActionResult> {
  const parsed = DecisionInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const viewer = await asReviewer();
  if (!isViewer(viewer)) return viewer;
  const { assetId, versionId } = parsed.data;
  return run(assetId, "approve_asset", { p_actor: viewer.id, p_asset: assetId, p_version: versionId });
}

const RequestChangesInput = DecisionInput.extend({ comment: Text("Explain what needs to change.") });

export async function requestChanges(input: z.input<typeof RequestChangesInput>): Promise<ActionResult> {
  const parsed = RequestChangesInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const viewer = await asReviewer();
  if (!isViewer(viewer)) return viewer;
  const { assetId, versionId, comment } = parsed.data;
  return run(assetId, "request_changes", { p_actor: viewer.id, p_asset: assetId, p_version: versionId, p_comment: comment });
}

const CommentInput = DecisionInput.extend({
  body: Text("Write a comment first."),
  /** Offsets into the version's body when the comment is on a passage. */
  anchor: z.object({ start: z.number().int().min(0), end: z.number().int().min(1) }).optional(),
});

const MAX_QUOTE = 1000;

/** Marketers and reviewers can both comment, on the whole asset or on a passage. */
export async function addComment(input: z.input<typeof CommentInput>): Promise<ActionResult> {
  const parsed = CommentInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  const viewer = await getViewer();
  const { assetId, versionId, body, anchor } = parsed.data;
  const args: Record<string, unknown> = { p_actor: viewer.id, p_asset: assetId, p_version: versionId, p_body: body };
  if (anchor) {
    // The quote comes from the stored copy, never from the browser.
    const { data: version, error } = await db().from("asset_versions").select("body").eq("id", versionId).eq("asset_id", assetId).maybeSingle();
    if (error) return { error: userMessage(error) };
    if (!version) return { error: "That version no longer exists. Reload the page." };
    const quote = version.body.slice(anchor.start, anchor.end);
    if (anchor.end > version.body.length || anchor.end <= anchor.start || !quote.trim()) {
      return { error: "That selection doesn't match the copy. Select the text again." };
    }
    if (quote.length > MAX_QUOTE) return { error: "Select a shorter passage (up to 1,000 characters)." };
    Object.assign(args, { p_quote: quote, p_start: anchor.start, p_end: anchor.end });
  }
  return run(assetId, "add_comment", args);
}

/**
 * Runs the AI review again for a version whose review failed or stalled.
 * Anyone viewing the asset can retry. Runs in the request (a few seconds)
 * so the page shows the result when it returns.
 */
export async function retryAiReview(input: z.input<typeof DecisionInput>): Promise<ActionResult> {
  const parsed = DecisionInput.safeParse(input);
  if (!parsed.success) return invalid(parsed);
  await getViewer();
  const { assetId, versionId } = parsed.data;
  const { error } = await db().rpc("restart_llm_review", { p_version: versionId });
  if (error) return { error: userMessage(error) };
  await runLlmReview(versionId);
  revalidatePath("/queue");
  revalidatePath("/submissions");
  revalidatePath(`/assets/${assetId}`);
  refresh();
  return {};
}
