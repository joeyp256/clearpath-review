import { cn } from "cn";
import { VerdictBadge } from "@/components/badges";
import { missingLabel } from "@/lib/flag-display";
import type { Flag } from "@/lib/queries";
import { tallyFlags, tallyLabel, verdictOf, type Verdict } from "@/lib/verdict";

const FRAME: Record<Verdict, string> = {
  fail: "border-red-200 bg-red-50/60",
  warning: "border-amber-200 bg-amber-50/60",
  pass: "border-emerald-200 bg-emerald-50/60",
};

/** One line a reviewer can read before the copy: verdict, counts, and what's missing. */
export function RiskSummary({ flags }: { flags: Flag[] }) {
  const tally = tallyFlags(flags);
  const verdict = verdictOf(tally);
  // Info-level gaps (like "terms apply") stay on their flag cards; the summary is for what matters.
  const missing = flags
    .filter((f) => f.start_offset === null && f.status !== "dismissed" && f.severity !== "info")
    .map((f) => missingLabel(f.rule_id));
  const dismissed = flags.filter((f) => f.status === "dismissed").length;

  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-4 py-3 text-sm", FRAME[verdict])}>
      <VerdictBadge verdict={verdict} className="h-6 px-2.5 text-sm" />
      <span className="font-medium">{tallyLabel(tally)}</span>
      {missing.length ? (
        <span>
          <span className="text-muted-foreground">Missing:</span> {missing.join(", ")}
        </span>
      ) : null}
      {dismissed ? <span className="text-muted-foreground">{dismissed} dismissed</span> : null}
    </div>
  );
}
