import { cn } from "cn";
import { RegulationChip, SeverityBadge } from "@/components/badges";
import { formatTimestamp } from "@/lib/dates";
import { flagDisplay } from "@/lib/flag-display";
import { groupQuotes } from "@/lib/flag-groups";
import type { Flag, User } from "@/lib/queries";

/**
 * One issue, as a row in the flags list: every match of a rule (same status) in one card, with one
 * decision. Title, quotes and fix up front; explanation and citation behind Details.
 */
export function FlagCard({ flags, users, actions }: { flags: Flag[]; users: Map<string, User>; actions?: React.ReactNode }) {
  const flag = flags[0];
  const display = flagDisplay(flag.rule_id);
  const resolver = flag.resolved_by ? users.get(flag.resolved_by)?.name : undefined;
  const dismissed = flag.status === "dismissed";
  const quotes = groupQuotes(flags);

  return (
    <article
      data-flag-ids={flags.map((f) => f.id).join(" ")}
      className={cn(
        "scroll-mt-16 space-y-2 px-4 py-3 transition-colors data-[focused=true]:bg-muted",
        dismissed && "text-muted-foreground",
      )}
    >
      <header className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <SeverityBadge severity={flag.severity} />
        <h4 className={cn("text-sm font-medium", dismissed && "text-muted-foreground line-through decoration-1")}>{display.title}</h4>
        {flag.source === "llm" ? (
          <span className="rounded border px-1 text-[11px] leading-4 text-muted-foreground" title="Found by the AI review. Advisory only.">
            AI
          </span>
        ) : null}
        {flag.source === "rule" ? (
          <span className="ml-auto">
            <RegulationChip label={display.regulation} />
          </span>
        ) : null}
      </header>

      {quotes.length ? (
        <div className="space-y-1">
          {quotes.map((quote) => (
            <blockquote key={quote} className="border-l-2 pl-2 text-sm break-words text-muted-foreground">
              {quote}
            </blockquote>
          ))}
        </div>
      ) : null}

      {flag.suggested_fix ? <p className="text-sm">{flag.suggested_fix}</p> : null}

      <details className="text-sm">
        <summary className="w-fit cursor-pointer text-xs text-muted-foreground select-none hover:text-foreground">Details</summary>
        <div className="mt-1.5 space-y-1">
          <p>{flag.explanation}</p>
          {display.reference ? <p className="text-xs text-muted-foreground">{display.reference}</p> : null}
        </div>
      </details>

      {flag.status !== "open" ? (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{dismissed ? "Dismissed" : "Confirmed issue"}</span>
          {resolver ? ` by ${resolver}` : ""}
          {flag.resolved_at ? `, ${formatTimestamp(flag.resolved_at)}` : ""}
          {flag.carried_from ? " · carried over from the previous version (same text)" : ""}
          {flag.resolution_note ? <span className="mt-0.5 block">“{flag.resolution_note}”</span> : null}
        </p>
      ) : null}
      {flag.status === "open" ? actions : null}
    </article>
  );
}
