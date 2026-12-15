import { describe, expect, it } from "vitest";
import { NOTIFICATION_LIMIT, parseSeen, pickNotifications, timeAgo, type NotificationEvent } from "./notifications";

const FRED = "fred";
const VELMA = "velma";
const SCOOBY = "scooby";
const now = new Date("2026-12-15T12:00:00Z");

const names = {
  assets: new Map([["a1", "Refinance landing page"]]),
  users: new Map([
    [FRED, "Fred Jones"],
    [VELMA, "Velma Dinkley"],
    [SCOOBY, "Scooby-Doo"],
  ]),
};

let n = 0;
function event(action: string, actor: string | null, hoursAgo: number, metadata: Record<string, unknown> = {}): NotificationEvent {
  n += 1;
  return {
    id: `e${n}`,
    asset_id: "a1",
    actor_id: actor,
    action,
    metadata,
    created_at: new Date(now.getTime() - hoursAgo * 3_600_000).toISOString(),
  };
}

describe("pickNotifications", () => {
  it("tells a marketer about reviews of their work, not their own actions", () => {
    const events = [
      event("changes_requested", VELMA, 5, { version_number: 1 }),
      event("commented", VELMA, 4, { quote: "Lowest rates anywhere" }),
      event("commented", FRED, 3),
      event("resubmitted", FRED, 2, { version_number: 2 }),
      event("approved", VELMA, 1, { version_number: 2 }),
      event("prescreen_completed", null, 2),
    ];
    const out = pickNotifications(events, { id: FRED, role: "marketer" }, names, null, now);
    expect(out.map((x) => `${x.actorName} ${x.verb} ${x.assetTitle}${x.suffix ? ` ${x.suffix}` : ""}`)).toEqual([
      "Velma Dinkley approved Refinance landing page v2",
      "Velma Dinkley commented on Refinance landing page",
      "Velma Dinkley requested changes on Refinance landing page",
    ]);
    expect(out[1].detail).toBe("“Lowest rates anywhere”");
  });

  it("tells a reviewer about resubmissions, comments and work assigned to them", () => {
    const events = [
      event("assigned", SCOOBY, 6, { assignee_id: VELMA }),
      event("assigned", VELMA, 5, { assignee_id: VELMA }),
      event("assigned", SCOOBY, 5, { assignee_id: SCOOBY }),
      event("resubmitted", FRED, 2, { version_number: 2, change_note: "Added the APR" }),
      event("commented", FRED, 1),
      event("approved", SCOOBY, 0.5),
    ];
    const out = pickNotifications(events, { id: VELMA, role: "reviewer" }, names, null, now);
    expect(out.map((x) => x.verb)).toEqual(["commented on", "resubmitted", "assigned you"]);
    expect(out[1]).toMatchObject({ suffix: "as v2", detail: "Added the APR", actorName: "Fred Jones" });
  });

  it("marks only events since the last visit as unread", () => {
    const events = [event("approved", VELMA, 10), event("commented", VELMA, 2)];
    const seen = new Date(now.getTime() - 5 * 3_600_000);
    const out = pickNotifications(events, { id: FRED, role: "marketer" }, names, seen, now);
    expect(out.map((x) => x.unread)).toEqual([true, false]);
  });

  it("without a last visit, counts the last three days as unread", () => {
    const events = [event("approved", VELMA, 4 * 24), event("commented", VELMA, 2 * 24)];
    const out = pickNotifications(events, { id: FRED, role: "marketer" }, names, null, now);
    expect(out.map((x) => x.unread)).toEqual([true, false]);
  });

  it("skips assets it has no title for and caps the list", () => {
    const many = Array.from({ length: NOTIFICATION_LIMIT + 5 }, (_, i) => event("commented", VELMA, i + 1));
    const stray = { ...event("approved", VELMA, 0), asset_id: "unknown" };
    const out = pickNotifications([...many, stray], { id: FRED, role: "marketer" }, names, null, now);
    expect(out).toHaveLength(NOTIFICATION_LIMIT);
    expect(out.every((x) => x.assetId === "a1")).toBe(true);
  });
});

describe("timeAgo and parseSeen", () => {
  it("formats short relative times", () => {
    const ago = (ms: number) => timeAgo(new Date(now.getTime() - ms).toISOString(), now);
    expect([ago(20_000), ago(5 * 60_000), ago(3 * 3_600_000), ago(50 * 3_600_000)]).toEqual(["just now", "5m ago", "3h ago", "2d ago"]);
  });

  it("treats a missing or garbled cookie as never seen", () => {
    expect(parseSeen(undefined)).toBeNull();
    expect(parseSeen("nonsense")).toBeNull();
    expect(parseSeen("2026-12-15T10:00:00.000Z")?.toISOString()).toBe("2026-12-15T10:00:00.000Z");
  });
});
