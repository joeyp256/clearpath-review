/**
 * Pass / Warning / Fail verdict for one version, derived from its flags and
 * never stored. A flag counts until it is dismissed, matching the approval
 * rule: "accepted" means the reviewer agrees it is a real problem, so it
 * still counts. Info flags never affect the verdict.
 */
import type { FlagStatus, Severity } from "./domain";

export type Verdict = "pass" | "warning" | "fail";

export type FlagTally = { blockers: number; warnings: number };

export function tallyFlags(flags: Iterable<{ severity: Severity; status: FlagStatus }>): FlagTally {
  const tally: FlagTally = { blockers: 0, warnings: 0 };
  for (const flag of flags) {
    if (flag.status === "dismissed") continue;
    if (flag.severity === "blocker") tally.blockers += 1;
    else if (flag.severity === "warning") tally.warnings += 1;
  }
  return tally;
}

export function verdictOf(tally: FlagTally): Verdict {
  if (tally.blockers > 0) return "fail";
  if (tally.warnings > 0) return "warning";
  return "pass";
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  pass: "Pass",
  warning: "Warning",
  fail: "Fail",
};

/** "2 blockers · 1 warning", or "No open issues". */
export function tallyLabel(tally: FlagTally): string {
  const parts: string[] = [];
  if (tally.blockers) parts.push(`${tally.blockers} ${tally.blockers === 1 ? "blocker" : "blockers"}`);
  if (tally.warnings) parts.push(`${tally.warnings} ${tally.warnings === 1 ? "warning" : "warnings"}`);
  return parts.length ? parts.join(" · ") : "No open issues";
}
