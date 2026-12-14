/**
 * Due-date badges use calendar-date math only. `launch_date` is a Postgres
 * `date` ("YYYY-MM-DD"); comparing it with timestamps would be off by one
 * around midnight because Vercel runs in UTC.
 */
/** ClearPath's compliance team works in Pacific time; due dates and timestamps use it. */
export const COMPANY_TIME_ZONE = "America/Los_Angeles";

export type DueStatus =
  | { kind: "overdue"; days: number }
  | { kind: "today" }
  | { kind: "soon"; days: number }
  | { kind: "later"; days: number };

const SOON_DAYS = 3;
const DAY_MS = 86_400_000;

function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) throw new Error(`Invalid date: ${isoDate}`);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

/** Today's calendar date in the given time zone, as "YYYY-MM-DD". */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function dueStatus(launchDate: string, today: string): DueStatus {
  const days = dayNumber(launchDate) - dayNumber(today);
  if (days < 0) return { kind: "overdue", days: -days };
  if (days === 0) return { kind: "today" };
  if (days <= SOON_DAYS) return { kind: "soon", days };
  return { kind: "later", days };
}

export function dueLabel(status: DueStatus): string {
  switch (status.kind) {
    case "overdue":
      return status.days === 1 ? "Overdue by 1 day" : `Overdue by ${status.days} days`;
    case "today":
      return "Due today";
    case "soon":
    case "later":
      return status.days === 1 ? "Due tomorrow" : `Due in ${status.days} days`;
  }
}

/** "Dec 12, 3:04 PM PT", for audit and comment timestamps. */
export function formatTimestamp(iso: string): string {
  const text = new Intl.DateTimeFormat("en-US", {
    timeZone: COMPANY_TIME_ZONE,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
  return `${text} PT`;
}

/** "Dec 19, 2026" for a "YYYY-MM-DD" date, without shifting it through a time zone. */
export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}
