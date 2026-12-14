/**
 * The state-change functions raise errcode P0001 with a message like
 * "unresolved_blockers: 2 blocker(s) must be dismissed…". Those messages are
 * written for people, so show them without the code. Anything else is
 * unexpected: log it and show a generic message.
 */
export function userMessage(error: { message: string; code?: string }): string {
  if (error.code === "P0001") {
    const match = /^[a-z_]+:\s*([\s\S]+)$/.exec(error.message);
    const text = (match ? match[1] : error.message).trim();
    return text[0].toUpperCase() + text.slice(1);
  }
  console.error("Database error:", error);
  return "Something went wrong saving this. Try again.";
}
