/**
 * Notifications are read from the audit log, not stored separately: each one
 * is an action someone else took on an asset you're involved in.
 *
 * - Marketers hear about their own submissions: approved, sent back, commented on.
 * - Reviewers hear about assets assigned to them: assigned by the lead,
 *   resubmitted, commented on.
 *
 * Read state is a "last seen" time per person, kept in a cookie.
 */
import type { Role } from "./roles";

export const NOTIFICATION_ACTIONS = ["approved", "changes_requested", "commented", "resubmitted", "assigned"] as const;

/** Show at most this many. */
export const NOTIFICATION_LIMIT = 15;

/** With no "last seen" yet, anything newer than this counts as unread. */
export const DEFAULT_UNREAD_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

export function seenCookieName(userId: string): string {
  return `cp_seen_${userId}`;
}

export type NotificationEvent = {
  id: string;
  asset_id: string;
  actor_id: string | null;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type Notification = {
  id: string;
  assetId: string;
  assetTitle: string;
  actorName: string;
  /** What happened, after the actor's name: "requested changes on". */
  verb: string;
  /** Extra context after the title, e.g. "as v2". */
  suffix?: string;
  /** A short quote or note shown under the line. */
  detail?: string;
  createdAt: string;
  unread: boolean;
};

function wanted(event: NotificationEvent, viewer: { id: string; role: Role }): boolean {
  if (!event.actor_id || event.actor_id === viewer.id) return false;
  if (viewer.role === "marketer") {
    return event.action === "approved" || event.action === "changes_requested" || event.action === "commented";
  }
  if (event.action === "assigned") return event.metadata.assignee_id === viewer.id;
  return event.action === "resubmitted" || event.action === "commented";
}

function version(event: NotificationEvent): string {
  return typeof event.metadata.version_number === "number" ? `v${event.metadata.version_number}` : "";
}

function describe(event: NotificationEvent): Pick<Notification, "verb" | "suffix" | "detail"> {
  const v = version(event);
  switch (event.action) {
    case "approved":
      return { verb: "approved", suffix: v || undefined };
    case "changes_requested":
      return { verb: "requested changes on" };
    case "resubmitted":
      return {
        verb: "resubmitted",
        suffix: v ? `as ${v}` : undefined,
        detail: typeof event.metadata.change_note === "string" ? event.metadata.change_note : undefined,
      };
    case "assigned":
      return { verb: "assigned you" };
    default: {
      const quote = typeof event.metadata.quote === "string" ? event.metadata.quote : null;
      return { verb: "commented on", detail: quote ? `“${quote.length > 60 ? `${quote.slice(0, 60)}…` : quote}”` : undefined };
    }
  }
}

/**
 * Picks the viewer's notifications from audit events (any order), newest first.
 * `lastSeen` is when they last opened the bell, or null if they never have.
 */
export function pickNotifications(
  events: NotificationEvent[],
  viewer: { id: string; role: Role },
  names: { assets: Map<string, string>; users: Map<string, string> },
  lastSeen: Date | null,
  now: Date,
): Notification[] {
  const since = lastSeen ?? new Date(now.getTime() - DEFAULT_UNREAD_WINDOW_MS);
  return events
    .filter((e) => wanted(e, viewer) && names.assets.has(e.asset_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, NOTIFICATION_LIMIT)
    .map((e) => ({
      id: e.id,
      assetId: e.asset_id,
      assetTitle: names.assets.get(e.asset_id)!,
      actorName: names.users.get(e.actor_id!) ?? "Someone",
      ...describe(e),
      createdAt: e.created_at,
      unread: new Date(e.created_at) > since,
    }));
}

/** "just now", "5m ago", "3h ago", "2d ago". */
export function timeAgo(iso: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/** Parses the cookie's value; anything unusable counts as never seen. */
export function parseSeen(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
