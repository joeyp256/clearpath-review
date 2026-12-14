import { VerdictBadge } from "@/components/badges";
import { missingLabel } from "@/lib/flag-display";
import type { Flag } from "@/lib/queries";
import { tallyFlags, tallyLabel, verdictOf } from "@/lib/verdict";

/** One line a reviewer can read before the copy: verdict, counts, and what's missing. */
export function RiskSummary({ flags }: { flags: Flag[] }) {
  const tally = tallyFlags(flags);
  // Info-level gaps (like "terms apply") stay on their flag cards; the summary is for what matters.
  const missing = flags
    .filter((f) => f.start_offset === null && f.status !== "dismissed" && f.severity !== "info")
    .map((f) => missingLabel(f.rule_id));
  const dismissed = new Set(flags.filter((f) => f.status === "dismissed").map((f) => f.rule_id)).size;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <VerdictBadge verdict={verdictOf(tally)} className="text-sm" />
      <span>{tallyLabel(tally)}</span>
      {missing.length ? (
        <span>
          <span className="text-muted-foreground">Missing:</span> {missing.join(", ")}
        </span>
      ) : null}
      {dismissed ? <span className="text-muted-foreground">{dismissed} dismissed</span> : null}
    </div>
  );
}
