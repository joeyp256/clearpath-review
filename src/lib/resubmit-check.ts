/**
 * Compares the live pre-check on a revision with the flags on the version the
 * reviewer sent back, so the marketer sees what matters:
 * - requests: flags the reviewer accepted as needing a change, fixed or not;
 * - issues: open problems, marked new if v(N) didn't have them;
 * - reviewed: flags the reviewer already dismissed on the previous version.
 * A flag counts as the same one when the rule and the matched text are the same.
 */
import type { FlagStatus, Severity } from "./domain";
import type { RuleFlag } from "./rules";

export type PriorFlag = {
  id: string;
  rule_id: string;
  source: "rule" | "llm";
  severity: Severity;
  matched_text: string | null;
  suggested_fix: string | null;
  status: FlagStatus;
  resolved_by_name: string | null;
  resolution_note: string | null;
};

export type RequestItem = {
  prior: PriorFlag;
  /** Rules can only re-check rule flags; an accepted AI flag is checked again after resubmitting. */
  checkable: boolean;
  fixed: boolean;
};
export type IssueItem = { flag: RuleFlag; isNew: boolean };
export type ReviewedItem = { flag: RuleFlag; prior: PriorFlag };

const key = (f: { rule_id: string; matched_text: string | null }) => `${f.rule_id}\u0000${f.matched_text ?? ""}`;
const RANK: Record<Severity, number> = { blocker: 0, warning: 1, info: 2 };

export function compareToPrevious(live: RuleFlag[], prior: PriorFlag[]) {
  const liveKeys = new Set(live.map(key));
  const priorByKey = new Map<string, PriorFlag[]>();
  for (const p of prior) priorByKey.set(key(p), [...(priorByKey.get(key(p)) ?? []), p]);

  const requests: RequestItem[] = prior
    .filter((p) => p.status === "accepted")
    .map((p) => ({ prior: p, checkable: p.source === "rule", fixed: p.source === "rule" && !liveKeys.has(key(p)) }));

  const issues: IssueItem[] = [];
  const reviewed: ReviewedItem[] = [];
  for (const flag of live) {
    const same = priorByKey.get(key(flag)) ?? [];
    if (same.some((p) => p.status === "accepted")) continue; // listed under requests
    const dismissed = same.find((p) => p.status === "dismissed");
    if (dismissed) reviewed.push({ flag, prior: dismissed });
    else issues.push({ flag, isNew: same.length === 0 });
  }
  issues.sort((a, b) => Number(b.isNew) - Number(a.isNew) || RANK[a.flag.severity] - RANK[b.flag.severity]);

  return { requests, issues, reviewed };
}
