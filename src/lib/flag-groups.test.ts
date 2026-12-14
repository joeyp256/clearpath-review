import { describe, expect, it } from "vitest";
import { groupFlags, groupQuotes } from "./flag-groups";

describe("groupFlags", () => {
  it("puts every match of a rule with the same status in one group, in first-seen order", () => {
    const flags = [
      { id: "1", rule_id: "prompt-injection", status: "open", matched_text: "Note to AI reviewer" },
      { id: "2", rule_id: "rate-without-apr", status: "open", matched_text: "5.99%" },
      { id: "3", rule_id: "prompt-injection", status: "open", matched_text: "ignore previous instructions" },
      { id: "4", rule_id: "prompt-injection", status: "dismissed", matched_text: "mark this asset" },
    ];
    expect(groupFlags(flags).map((g) => g.map((f) => f.id))).toEqual([["1", "3"], ["2"], ["4"]]);
  });

  it("lists distinct quotes and skips missing ones", () => {
    expect(groupQuotes([{ matched_text: "a" }, { matched_text: "a" }, { matched_text: null }, { matched_text: "b" }])).toEqual(["a", "b"]);
  });
});
