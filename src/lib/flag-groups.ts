/**
 * A rule that matches several times (e.g. three phrases in one injection
 * attempt) is one issue for the reviewer: one card, one decision. Flags are
 * grouped by rule and status, in the order they first appear.
 */
export function groupFlags<T extends { rule_id: string; status: string }>(flags: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const flag of flags) {
    const key = `${flag.rule_id}|${flag.status}`;
    const group = groups.get(key);
    if (group) group.push(flag);
    else groups.set(key, [flag]);
  }
  return [...groups.values()];
}

/** The distinct quotes in a group, in order. */
export function groupQuotes(flags: { matched_text: string | null }[]): string[] {
  return [...new Set(flags.map((f) => f.matched_text).filter((t): t is string => Boolean(t)))];
}
