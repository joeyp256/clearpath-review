/** A review still `pending` after this long is treated as failed: the function that ran it was likely stopped. */
export const LLM_STALE_AFTER_MS = 2 * 60 * 1000;

export type AiState = "running" | "completed" | "unavailable";

export function aiReviewState(status: "pending" | "completed" | "failed", startedAt: string, now: number = Date.now()): AiState {
  if (status === "completed") return "completed";
  if (status === "failed") return "unavailable";
  return now - Date.parse(startedAt) > LLM_STALE_AFTER_MS ? "unavailable" : "running";
}
