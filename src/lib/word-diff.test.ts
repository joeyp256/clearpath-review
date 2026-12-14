import { describe, expect, it } from "vitest";
import { SEED_ASSETS } from "@/fixtures/seed-assets";
import { diffStats, wordDiff, type DiffPart } from "./word-diff";

const side = (parts: DiffPart[], keep: "added" | "removed") =>
  parts.filter((p) => p.type !== keep).map((p) => p.text).join("");

describe("wordDiff", () => {
  it("returns one unchanged part for identical copy", () => {
    expect(wordDiff("Same copy here.", "Same copy here.")).toEqual([{ type: "same", text: "Same copy here." }]);
  });

  it("marks a replaced word as removed then added", () => {
    expect(wordDiff("Rates as low as 5.99%.", "Rates as low as 6.49%.")).toEqual([
      { type: "same", text: "Rates as low as " },
      { type: "removed", text: "5.99%." },
      { type: "added", text: "6.49%." },
    ]);
  });

  it("folds short shared words between edits into one change", () => {
    expect(wordDiff("Keep your monthly payment fixed", "Checking your rate won't affect it")).toEqual([
      { type: "removed", text: "Keep your monthly payment fixed" },
      { type: "added", text: "Checking your rate won't affect it" },
    ]);
  });

  it("keeps line breaks and handles empty sides", () => {
    expect(wordDiff("", "New line\nhere")).toEqual([{ type: "added", text: "New line\nhere" }]);
    expect(wordDiff("Old copy", "")).toEqual([{ type: "removed", text: "Old copy" }]);
  });

  it("rebuilds both versions exactly from the seed v1 and v2", () => {
    const asset = SEED_ASSETS.find((a) => a.versions.length > 1)!;
    const [v1, v2] = asset.versions.map((v) => v.body);
    const parts = wordDiff(v1, v2);
    expect(side(parts, "added")).toBe(v1);
    expect(side(parts, "removed")).toBe(v2);
    const stats = diffStats(parts);
    expect(stats.added).toBeGreaterThan(0);
  });
});
