import { describe, expect, it } from "vitest";
import { computeMetrics, formatDuration, median, weekStart, type MetricsInput } from "./metrics";

const today = "2026-12-14"; // a Monday
const now = new Date("2026-12-14T20:00:00Z"); // noon in Pacific time

type Asset = MetricsInput["assets"][number];
const asset = (id: string, over: Partial<Asset>): Asset => ({
  id,
  title: id.toUpperCase(),
  status: "submitted",
  launch_date: "2027-01-30",
  assignee_id: null,
  assignee_name: null,
  latest_submitted_at: "2026-12-14T10:00:00Z",
  approved_version_number: null,
  ...over,
});

const input: MetricsInput = {
  today,
  now,
  reviewers: [
    { id: "scooby", name: "Scooby-Doo" },
    { id: "velma", name: "Velma Dinkley" },
  ],
  assets: [
    asset("a", { launch_date: "2026-12-15" }),
    asset("b", { status: "in_review", assignee_id: "velma", assignee_name: "Velma Dinkley", latest_submitted_at: "2026-12-12T20:00:00Z" }),
    asset("c", { status: "changes_requested", launch_date: "2026-12-10", assignee_id: "velma" }),
    asset("d", { status: "approved", launch_date: "2026-12-15", approved_version_number: 2 }),
    asset("e", { status: "approved", approved_version_number: 1 }),
  ],
  events: [
    { asset_id: "d", action: "submitted", created_at: "2026-12-01T10:00:00Z" },
    { asset_id: "d", action: "resubmitted", created_at: "2026-12-02T10:00:00Z" },
    { asset_id: "d", action: "approved", created_at: "2026-12-03T10:00:00Z" },
    { asset_id: "e", action: "submitted", created_at: "2026-12-11T10:00:00Z" },
    { asset_id: "e", action: "approved", created_at: "2026-12-11T14:00:00Z" },
  ],
  flags: [
    // Two matches of one rule on one version are one decision.
    { version_id: "a1", rule_id: "rate-without-apr", source: "rule", severity: "blocker", status: "open" },
    { version_id: "a1", rule_id: "rate-without-apr", source: "rule", severity: "blocker", status: "open" },
    { version_id: "c1", rule_id: "rate-without-apr", source: "rule", severity: "blocker", status: "accepted" },
    { version_id: "d1", rule_id: "rate-without-apr", source: "rule", severity: "blocker", status: "dismissed" },
    { version_id: "c1", rule_id: "missing-nmls", source: "rule", severity: "blocker", status: "accepted" },
    { version_id: "b1", rule_id: "missing-terms-apply", source: "rule", severity: "info", status: "open" },
    { version_id: "b1", rule_id: "llm:pressure_tactic", source: "llm", severity: "warning", status: "open" },
  ],
};

describe("computeMetrics", () => {
  const m = computeMetrics(input);

  it("counts who the work is waiting on", () => {
    expect(m).toMatchObject({ waitingOnCompliance: 2, waitingOnMarketing: 1, approved: 2, approvedFirstTime: 1 });
  });

  it("lists unapproved assets launching within 3 days or late, soonest first", () => {
    expect(m.atRisk.map((a) => [a.id, a.waitingOn, a.due.kind])).toEqual([
      ["c", "marketing", "overdue"],
      ["a", "compliance", "soon"],
    ]);
  });

  it("measures approval time from the first submission, not the resubmission", () => {
    // d: 48 hours, e: 4 hours → median 26.
    expect(m.medianHoursToApproval).toBe(26);
  });

  it("buckets approvals into Monday-to-Sunday weeks in Pacific time", () => {
    expect(m.weekly).toEqual([
      { weekStart: "2026-11-23", approved: 0 },
      { weekStart: "2026-11-30", approved: 1 },
      { weekStart: "2026-12-07", approved: 1 },
      { weekStart: "2026-12-14", approved: 0 },
    ]);
  });

  it("shows each reviewer's open work and the oldest wait, plus unassigned work", () => {
    expect(m.workload).toEqual([
      { id: "scooby", name: "Scooby-Doo", open: 0, oldestHours: null },
      { id: "velma", name: "Velma Dinkley", open: 1, oldestHours: 48 },
      { id: null, name: "Unassigned", open: 1, oldestHours: 10 },
    ]);
  });

  it("counts one reviewer decision per rule per version, leaving out AI and info flags", () => {
    expect(m.checks).toEqual([
      { ruleId: "rate-without-apr", flagged: 3, confirmed: 1, dismissed: 1 },
      { ruleId: "missing-nmls", flagged: 1, confirmed: 1, dismissed: 0 },
    ]);
  });
});

describe("helpers", () => {
  it("finds the Monday a week starts on", () => {
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekStart("2026-12-10")).toBe("2026-12-07");
  });

  it("takes the median of odd and even lists", () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it("formats durations for people", () => {
    expect(formatDuration(0.25)).toBe("15 min");
    expect(formatDuration(5.5)).toBe("5.5 hours");
    expect(formatDuration(55)).toBe("2.3 days");
  });
});
