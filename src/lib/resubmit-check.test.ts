import { describe, expect, it } from "vitest";
import { compareToPrevious, type PriorFlag } from "./resubmit-check";
import type { RuleFlag } from "./rules";

const live = (rule_id: string, matched_text: string | null, severity: RuleFlag["severity"] = "blocker") =>
  ({ rule_id, matched_text, severity, start_offset: null, end_offset: null, explanation: "", suggested_fix: "" }) as RuleFlag;

const prior = (rule_id: string, matched_text: string | null, status: PriorFlag["status"], source: PriorFlag["source"] = "rule"): PriorFlag => ({
  id: `${rule_id}-${status}`,
  rule_id,
  source,
  severity: "blocker",
  matched_text,
  suggested_fix: null,
  status,
  resolved_by_name: "Velma Dinkley",
  resolution_note: null,
});

describe("compareToPrevious", () => {
  it("marks an accepted flag fixed once the rule stops firing on that text", () => {
    const { requests } = compareToPrevious(
      [live("apr-missing", "5.99%")],
      [prior("apr-missing", "5.99%", "accepted"), prior("nmls-missing", null, "accepted")],
    );
    expect(requests.map((r) => [r.prior.rule_id, r.fixed])).toEqual([
      ["apr-missing", false],
      ["nmls-missing", true],
    ]);
  });

  it("lists new problems first and keeps dismissed ones out of the issues", () => {
    const { issues, reviewed } = compareToPrevious(
      [live("fixed-claim", "fixed", "warning"), live("superlative", "lowest", "warning"), live("guaranteed", "guaranteed")],
      [prior("fixed-claim", "fixed", "dismissed"), prior("superlative", "lowest", "open")],
    );
    expect(issues.map((i) => [i.flag.rule_id, i.isNew])).toEqual([
      ["guaranteed", true],
      ["superlative", false],
    ]);
    expect(reviewed.map((r) => r.prior.resolved_by_name)).toEqual(["Velma Dinkley"]);
  });

  it("treats the same rule on different text as a new issue", () => {
    const { requests, issues } = compareToPrevious([live("apr-missing", "6.25%")], [prior("apr-missing", "5.99%", "accepted")]);
    expect(requests[0].fixed).toBe(true);
    expect(issues).toEqual([{ flag: live("apr-missing", "6.25%"), isNew: true }]);
  });

  it("can't re-check an accepted AI flag in the browser", () => {
    const { requests } = compareToPrevious([], [prior("llm:misleading_claim", "fast", "accepted", "llm")]);
    expect(requests[0]).toMatchObject({ checkable: false, fixed: false });
  });
});
