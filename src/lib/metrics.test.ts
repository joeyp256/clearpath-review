import { describe, expect, it } from "vitest";
import { computeMetrics, formatDuration, median } from "./metrics";

const today = "2026-12-14";

describe("computeMetrics", () => {
  const m = computeMetrics({
    today,
    assets: [
      { id: "a", status: "submitted", launch_date: "2026-12-15" },
      { id: "b", status: "in_review", launch_date: "2027-01-20" },
      { id: "c", status: "changes_requested", launch_date: "2026-12-10" },
      { id: "d", status: "approved", launch_date: "2026-12-20" },
      { id: "e", status: "approved", launch_date: "2026-12-22" },
    ],
    events: [
      { asset_id: "d", action: "submitted", created_at: "2026-12-01T10:00:00Z" },
      { asset_id: "d", action: "resubmitted", created_at: "2026-12-02T10:00:00Z" },
      { asset_id: "d", action: "approved", created_at: "2026-12-03T10:00:00Z" },
      { asset_id: "e", action: "submitted", created_at: "2026-12-05T10:00:00Z" },
      { asset_id: "e", action: "approved", created_at: "2026-12-05T14:00:00Z" },
    ],
    flags: [
      { asset_id: "a", rule_id: "rate-without-apr", source: "rule", severity: "blocker" },
      { asset_id: "a", rule_id: "rate-without-apr", source: "rule", severity: "blocker" },
      { asset_id: "c", rule_id: "rate-without-apr", source: "rule", severity: "blocker" },
      { asset_id: "c", rule_id: "missing-nmls", source: "rule", severity: "blocker" },
      { asset_id: "b", rule_id: "missing-terms-apply", source: "rule", severity: "info" },
      { asset_id: "b", rule_id: "llm:pressure_tactic", source: "llm", severity: "warning" },
    ],
  });

  it("counts what's waiting and what's urgent", () => {
    expect(m).toMatchObject({ waitingOnCompliance: 2, urgent: 1, waitingOnMarketing: 1, approved: 2 });
  });

  it("measures approval time from the first submission, not the resubmission", () => {
    // d: 48 hours, e: 4 hours → median 26.
    expect(m.medianHoursToApproval).toBe(26);
  });

  it("ranks rules by how many assets they fired on, not how many matches", () => {
    expect(m.topRules[0]).toEqual({ ruleId: "rate-without-apr", assets: 2 });
    expect(m.topRules.map((r) => r.ruleId)).not.toContain("llm:pressure_tactic");
    expect(m.topRules.map((r) => r.ruleId)).not.toContain("missing-terms-apply");
    expect(m).toMatchObject({ ruleBlockersCaught: 4, aiFlagsRaised: 1 });
  });

  it("has no approval time before anything is approved", () => {
    expect(computeMetrics({ today, assets: [], events: [], flags: [] }).medianHoursToApproval).toBeNull();
  });
});

describe("helpers", () => {
  it("takes the median of odd and even lists", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it("formats durations at a sensible scale", () => {
    expect(formatDuration(0.25)).toBe("15 min");
    expect(formatDuration(5.5)).toBe("5.5 hours");
    expect(formatDuration(55)).toBe("2.3 days");
  });
});
