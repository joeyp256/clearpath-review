"use client";

/**
 * The marketer's live compliance pre-check: runs the same rules the server
 * runs, in the browser, as they type. Used by the submit and resubmit forms.
 */
import { useDeferredValue, useMemo } from "react";
import { cn } from "cn";
import { RegulationChip, SeverityBadge, VerdictBadge } from "@/components/badges";
import type { Channel, ProductType } from "@/lib/domain";
import { flagDisplay } from "@/lib/flag-display";
import { runRules, type RuleFlag } from "@/lib/rules";
import { tallyFlags, tallyLabel, verdictOf } from "@/lib/verdict";
import { groupFlags, groupQuotes } from "@/lib/flag-groups";

export function useLiveRules(body: string, product: ProductType | "", channel: Channel | "") {
  const deferredBody = useDeferredValue(body);
  const flags = useMemo(
    () => (product && channel && deferredBody.trim() ? runRules({ text: deferredBody, productType: product, channel }) : null),
    [deferredBody, product, channel],
  );
  return { flags, stale: deferredBody !== body };
}

export function LiveCheck({ flags, stale, emptyText }: { flags: RuleFlag[] | null; stale: boolean; emptyText: string }) {
  return (
    <aside className="h-fit space-y-4 rounded-xl border bg-card p-5 lg:sticky lg:top-6" aria-live="polite">
      <div>
        <h2 className="text-sm font-semibold">Compliance pre-check</h2>
      </div>
      {flags === null ? (
        <p className="rounded-lg bg-muted/60 px-3 py-6 text-center text-sm text-muted-foreground">
          {emptyText}
        </p>
      ) : (
        <LiveResults flags={flags} stale={stale} />
      )}
    </aside>
  );
}

function LiveResults({ flags, stale }: { flags: RuleFlag[]; stale: boolean }) {
  const tally = tallyFlags(flags.map((f) => ({ rule_id: f.rule_id, severity: f.severity, status: "open" as const })));
  const issues = new Set(flags.map((f) => f.rule_id)).size;
  const verdict = verdictOf(tally);
  const located = flags.filter((f) => f.start_offset !== null);
  const missing = flags.filter((f) => f.start_offset === null);

  return (
    <div className={cn("space-y-4 transition-opacity", stale && "opacity-60")}>
      <div className="flex items-center gap-2">
        <VerdictBadge verdict={verdict} />
        <span className="text-sm text-muted-foreground">{tallyLabel(tally)}</span>
      </div>
      <p className="text-sm">
        {issues === 0
          ? "No issues found. Compliance will still review it."
          : issues === 1
            ? "1 issue found. Fix it now or submit anyway."
            : `${issues} issues found. Fix them now or submit anyway.`}
      </p>
      {located.length ? <LiveGroup title="In your copy" flags={located} /> : null}
      {missing.length ? <LiveGroup title="Missing disclosures" flags={missing} /> : null}
    </div>
  );
}

function LiveGroup({ title, flags }: { title: string; flags: RuleFlag[] }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="space-y-2">
        {groupFlags(flags.map((f) => ({ ...f, status: "open" }))).map((group) => (
          <LiveFlagItem key={group[0].rule_id} flag={group[0]} quotes={groupQuotes(group)} />
        ))}
      </ul>
    </section>
  );
}

/** One pre-check result. `tag` marks it (e.g. "New"); `note` replaces the fix line; `muted` greys it out. */
export function LiveFlagItem({
  flag,
  quotes,
  tag,
  note,
  muted,
}: {
  flag: RuleFlag;
  /** Every match of this rule; defaults to the flag's own. */
  quotes?: string[];
  tag?: string;
  note?: React.ReactNode;
  muted?: boolean;
}) {
  const shown = quotes ?? (flag.matched_text ? [flag.matched_text] : []);
  const display = flagDisplay(flag.rule_id);
  return (
    <li className={cn("space-y-1.5 rounded-lg border p-3", muted && "bg-muted/40 text-muted-foreground")}>
      <div className="flex flex-wrap items-center gap-1.5">
        {muted ? null : <SeverityBadge severity={flag.severity} />}
        <span className="text-sm font-medium">{display.title}</span>
        <RegulationChip label={display.regulation} />
        {tag ? <span className="rounded border px-1 text-[11px] leading-4 font-medium">{tag}</span> : null}
      </div>
      {shown.map((quote) => (
        <q key={quote} className="block truncate text-xs text-muted-foreground">
          {quote}
        </q>
      ))}
      {note ?? (
        <p className="text-xs">
          <span className="font-medium">Fix: </span>
          {flag.suggested_fix}
        </p>
      )}
    </li>
  );
}
