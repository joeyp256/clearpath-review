import { describe, expect, it } from "vitest";
import { dueLabel, dueStatus, todayIn } from "./dates";

describe("dueStatus", () => {
  it("counts whole calendar days", () => {
    expect(dueStatus("2026-12-16", "2026-12-14")).toEqual({ kind: "soon", days: 2 });
    expect(dueStatus("2026-12-14", "2026-12-14")).toEqual({ kind: "today" });
    expect(dueStatus("2026-12-31", "2026-12-14")).toEqual({ kind: "later", days: 17 });
  });

  it("marks past launch dates overdue", () => {
    expect(dueStatus("2026-12-12", "2026-12-14")).toEqual({ kind: "overdue", days: 2 });
  });

  it("crosses month and year boundaries", () => {
    expect(dueStatus("2027-01-01", "2026-12-31")).toEqual({ kind: "soon", days: 1 });
  });
});

describe("todayIn", () => {
  it("uses the given time zone, not UTC", () => {
    // 05:00 UTC on Dec 15 is still Dec 14 in Los Angeles.
    const now = new Date("2026-12-15T05:00:00Z");
    expect(todayIn("UTC", now)).toBe("2026-12-15");
    expect(todayIn("America/Los_Angeles", now)).toBe("2026-12-14");
  });
});

describe("dueLabel", () => {
  it("reads naturally", () => {
    expect(dueLabel({ kind: "soon", days: 1 })).toBe("Due tomorrow");
    expect(dueLabel({ kind: "soon", days: 2 })).toBe("Due in 2 days");
    expect(dueLabel({ kind: "overdue", days: 1 })).toBe("Overdue by 1 day");
  });
});
