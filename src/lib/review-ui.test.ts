import { describe, expect, it } from "vitest";
import { mortgageLandingPage } from "@/fixtures/seed-assets";
import { flagDisplay, missingLabel } from "./flag-display";
import { segmentText, trimRange } from "./highlight";
import { runRules } from "./rules";
import { tallyFlags, tallyLabel, verdictOf } from "./verdict";

describe("verdict", () => {
  it("fails while any blocker is open or accepted", () => {
    for (const status of ["open", "accepted"] as const) {
      const tally = tallyFlags([{ rule_id: "r", severity: "blocker", status }]);
      expect(verdictOf(tally)).toBe("fail");
    }
  });

  it("ignores dismissed flags and info flags", () => {
    const tally = tallyFlags([
      { rule_id: "a", severity: "blocker", status: "dismissed" },
      { rule_id: "b", severity: "info", status: "open" },
    ]);
    expect(tally).toEqual({ blockers: 0, warnings: 0 });
    expect(verdictOf(tally)).toBe("pass");
  });

  it("is a warning when only warnings remain", () => {
    const tally = tallyFlags([
      { rule_id: "a", severity: "warning", status: "accepted" },
      { rule_id: "b", severity: "blocker", status: "dismissed" },
    ]);
    expect(verdictOf(tally)).toBe("warning");
    expect(tallyLabel(tally)).toBe("1 warning");
  });

  it("counts a rule that matches several times as one issue", () => {
    const tally = tallyFlags([
      { rule_id: "prompt-injection", severity: "blocker", status: "open" },
      { rule_id: "prompt-injection", severity: "blocker", status: "open" },
      { rule_id: "rate-without-apr", severity: "blocker", status: "open" },
    ]);
    expect(tally).toEqual({ blockers: 2, warnings: 0 });
  });

  it("labels counts with plurals", () => {
    expect(tallyLabel({ blockers: 2, warnings: 1 })).toBe("2 blockers · 1 warning");
    expect(tallyLabel({ blockers: 0, warnings: 0 })).toBe("No open issues");
  });
});

describe("segmentText", () => {
  it("returns the whole text as one plain segment when there are no spans", () => {
    expect(segmentText("hello", [])).toEqual([{ text: "hello", start: 0, end: 5, spans: [] }]);
  });

  it("splits overlapping spans and lists the strongest severity first", () => {
    const text = "Lock in our lowest fixed rate today";
    const outer = { id: "a", start: 12, end: 29, severity: "warning" as const }; // "lowest fixed rate"
    const inner = { id: "b", start: 19, end: 24, severity: "blocker" as const }; // "fixed"
    const segments = segmentText(text, [outer, inner]);

    expect(segments.map((s) => s.text).join("")).toBe(text);
    const fixed = segments.find((s) => s.text === "fixed");
    expect(fixed?.spans.map((s) => s.id)).toEqual(["b", "a"]);
    expect(segments.find((s) => s.text === "lowest ")?.spans.map((s) => s.id)).toEqual(["a"]);
  });

  it("drops empty or out-of-range spans without losing text", () => {
    const segments = segmentText("abc", [
      { id: "x", start: 2, end: 2, severity: "info" },
      { id: "y", start: 1, end: 99, severity: "info" },
    ]);
    expect(segments.map((s) => s.text)).toEqual(["a", "bc"]);
    expect(segments[1].spans.map((s) => s.id)).toEqual(["y"]);
  });

  it("covers every located flag on the mortgage seed exactly", () => {
    const body = mortgageLandingPage.versions[0].body;
    const flags = runRules({ text: body, productType: "mortgage", channel: "landing_page" });
    const spans = flags
      .filter((f) => f.start_offset !== null && f.end_offset !== null)
      .map((f, i) => ({ id: String(i), start: f.start_offset!, end: f.end_offset!, severity: f.severity }));
    const segments = segmentText(body, spans);

    expect(segments.map((s) => s.text).join("")).toBe(body);
    for (const span of spans) {
      const covered = segments.filter((s) => s.spans.some((x) => x.id === span.id));
      expect(covered.map((s) => s.text).join("")).toBe(body.slice(span.start, span.end));
    }
  });
});

describe("flagDisplay", () => {
  it("uses the rule catalog for rule flags", () => {
    expect(flagDisplay("missing-nmls")).toMatchObject({ title: "Missing NMLS ID", regulation: "SAFE Act" });
    expect(missingLabel("missing-equal-housing")).toBe("Equal Housing statement");
  });

  it("labels LLM flags by category", () => {
    expect(flagDisplay("llm:urgency_pressure")).toEqual({
      title: "Urgency pressure",
      regulation: "AI review",
      reference: null,
    });
  });
});

describe("trimRange", () => {
  it("drops whitespace at either end of a selection", () => {
    expect(trimRange("  Act now.\n", 0, 11)).toEqual({ start: 2, end: 10 });
  });
  it("accepts a selection made backwards", () => {
    expect(trimRange("Act now", 7, 4)).toEqual({ start: 4, end: 7 });
  });
  it("rejects a selection of only whitespace", () => {
    expect(trimRange("a   b", 1, 4)).toBeNull();
  });
  it("comment ranges segment alongside flags, flags ranked first", () => {
    const segments = segmentText("lowest rate", [
      { id: "c", start: 0, end: 11 },
      { id: "f", start: 7, end: 11, severity: "warning" },
    ]);
    expect(segments.map((s) => s.spans.map((x) => x.id))).toEqual([["c"], ["f", "c"]]);
  });
});
