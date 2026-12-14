import { BotIcon } from "lucide-react";
import { cn } from "cn";
import { RegulationChip, SeverityBadge } from "@/components/badges";
import { formatTimestamp } from "@/lib/dates";
import { flagDisplay } from "@/lib/flag-display";
import type { Flag, User } from "@/lib/queries";

export function FlagCard({ flag, users, actions }: { flag: Flag; users: Map<string, User>; actions?: React.ReactNode }) {
  const display = flagDisplay(flag.rule_id);
  const resolver = flag.resolved_by ? users.get(flag.resolved_by)?.name : undefined;
  const dismissed = flag.status === "dismissed";

  return (
    <article
      id={`flag-${flag.id}`}
      className={cn(
        "scroll-mt-24 space-y-2 rounded-lg border bg-card p-3 transition-shadow data-[focused=true]:ring-2 data-[focused=true]:ring-ring",
        dismissed && "bg-muted/40",
      )}
    >
      <header className="flex flex-wrap items-center gap-1.5">
        <SeverityBadge severity={flag.severity} />
        <h4 className={cn("text-sm font-medium", dismissed && "text-muted-foreground line-through decoration-1")}>{display.title}</h4>
        <RegulationChip label={display.regulation} />
        {flag.source === "llm" ? (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <BotIcon className="size-3" aria-hidden /> AI
          </span>
        ) : null}
      </header>

      {flag.matched_text ? (
        <blockquote className="border-l-2 pl-2 font-mono text-xs break-words text-muted-foreground">{flag.matched_text}</blockquote>
      ) : null}

      <p className="text-sm">{flag.explanation}</p>
      {flag.suggested_fix ? (
        <p className="text-sm">
          <span className="font-medium">Suggested fix: </span>
          {flag.suggested_fix}
        </p>
      ) : null}
      {display.reference ? <p className="text-xs text-muted-foreground">{display.reference}</p> : null}

      {flag.status !== "open" ? (
        <p className={cn("rounded-md px-2 py-1.5 text-xs", dismissed ? "bg-muted text-muted-foreground" : "bg-orange-50 text-orange-800")}>
          <span className="font-medium">{dismissed ? "Dismissed" : "Accepted: needs a change"}</span>
          {resolver ? ` by ${resolver}` : ""}
          {flag.resolved_at ? ` · ${formatTimestamp(flag.resolved_at)}` : ""}
          {flag.resolution_note ? <span className="mt-0.5 block italic">“{flag.resolution_note}”</span> : null}
        </p>
      ) : null}
      {flag.status === "open" ? actions : null}
    </article>
  );
}
