import { formatTimestamp } from "@/lib/dates";
import { flagDisplay } from "@/lib/flag-display";
import type { AuditEvent, User } from "@/lib/queries";

function text(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

function describe(event: AuditEvent, users: Map<string, User>): { summary: string; detail?: string } {
  const m = event.metadata;
  const v = typeof m.version_number === "number" ? `v${m.version_number}` : "";
  switch (event.action) {
    case "submitted":
      return { summary: `submitted ${v || "the asset"}` };
    case "resubmitted":
      return { summary: `resubmitted as ${v}`, detail: text(m.change_note) };
    case "prescreen_completed": {
      const n = Number(m.rule_flags ?? 0);
      const rules = text(m.rules_version);
      return { summary: `Rules check: ${n} ${n === 1 ? "match" : "matches"}${rules ? ` (rules ${rules})` : ""}` };
    }
    case "assigned": {
      // Older events have no assignee_id: those were always self-assignments.
      const to = typeof m.assignee_id === "string" && m.assignee_id !== event.actor_id ? users.get(m.assignee_id)?.name : null;
      return { summary: to ? `assigned it to ${to}` : "assigned it to themselves" };
    }
    case "dismissals_carried": {
      const n = Number(m.count ?? 0);
      return { summary: `Kept ${n} ${n === 1 ? "dismissal" : "dismissals"} from v${text(m.from_version)}: same text, flagged again` };
    }
    case "flag_accepted":
    case "flag_dismissed": {
      const title = text(m.rule_id) ? flagDisplay(m.rule_id as string).title : "a flag";
      const verb = event.action === "flag_accepted" ? "confirmed" : "dismissed";
      // Some rule titles already contain quotes, so the title is set off with a colon instead.
      return { summary: `${verb} ${m.severity === "blocker" ? "blocker" : "flag"}: ${title}`, detail: text(m.reason) };
    }
    case "changes_requested":
      return { summary: `requested changes on ${v || "this version"}` };
    case "approved":
      return { summary: `approved ${v}` };
    case "commented": {
      const quote = typeof m.quote === "string" ? m.quote : null;
      return { summary: quote ? `commented on “${quote.length > 40 ? `${quote.slice(0, 40)}…` : quote}”` : "commented" };
    }
    case "ai_review_completed": {
      const n = Number(m.llm_flags ?? 0);
      return { summary: `AI review added ${n} ${n === 1 ? "flag" : "flags"}` };
    }
    case "ai_review_failed":
      return { summary: "AI review failed; the rules check still applies", detail: text(m.error) };
    default:
      return { summary: event.action.replace(/_/g, " ") };
  }
}

/**
 * Resolving one issue writes one event per match (the log stays one row per
 * flag); for reading, back-to-back identical lines are shown once.
 */
function collapse(events: AuditEvent[]): AuditEvent[] {
  return events.filter((event, i) => {
    const prev = events[i - 1];
    if (!prev || !event.action.startsWith("flag_")) return true;
    const same = (key: string) => prev.metadata[key] === event.metadata[key];
    return !(prev.action === event.action && prev.actor_id === event.actor_id && same("rule_id") && same("reason"));
  });
}

/** The append-only audit log, oldest first. System events have no actor. */
export function AuditTimeline({ events, users }: { events: AuditEvent[]; users: Map<string, User> }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">No activity yet.</p>;
  return (
    <ol className="relative space-y-4 border-l pl-5">
      {collapse(events).map((event) => {
        const { summary, detail } = describe(event, users);
        const actor = event.actor_id ? users.get(event.actor_id)?.name ?? "Unknown user" : null;
        return (
          <li key={event.id} className="relative">
            <span className="absolute top-1.5 -left-[24.5px] size-2 rounded-full border-2 border-background bg-muted-foreground/60" aria-hidden />
            <p className="text-sm">
              {actor ? <span className="font-medium">{actor} </span> : <span className="font-medium">System: </span>}
              {summary}
            </p>
            {detail ? <p className="mt-0.5 text-sm text-muted-foreground italic">“{detail}”</p> : null}
            <p className="text-xs text-muted-foreground">
              <time dateTime={event.created_at}>{formatTimestamp(event.created_at)}</time>
            </p>
          </li>
        );
      })}
    </ol>
  );
}
