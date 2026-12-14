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
        <p className="mt-0.5 text-xs text-muted-foreground">Runs the same rules compliance uses, as you type. Nothing is saved until you submit.</p>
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
  const tally = tallyFlags(flags.map((f) => ({ severity: f.severity, status: "open" as const })));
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
        {flags.length === 0
          ? "No issues found. Compliance will still review it."
          : flags.length === 1
            ? "1 issue found. Fix it now or submit anyway."
            : `${flags.length} issues found. Fix them now or submit anyway.`}
      </p>
      {located.length ? <LiveGroup title="In your copy" flags={located} /> : null}
      {missing.length ? <LiveGroup title="Missing disclosures" flags={missing} /> : null}
    </div>
  );
}

function LiveGroup({ title, flags }: { title: string; flags: RuleFlag[] }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h3>
      <ul className="space-y-2">
        {flags.map((f) => (
          <LiveFlagItem key={`${f.rule_id}:${f.start_offset}`} flag={f} />
        ))}
      </ul>
    </section>
  );
}

/** One pre-check result. `tag` marks it (e.g. "New"); `note` replaces the fix line; `muted` greys it out. */
export function LiveFlagItem({ flag, tag, note, muted }: { flag: RuleFlag; tag?: string; note?: React.ReactNode; muted?: boolean }) {
  const display = flagDisplay(flag.rule_id);
  return (
    <li className={cn("space-y-1.5 rounded-lg border p-3", muted && "bg-muted/40 text-muted-foreground")}>
      <div className="flex flex-wrap items-center gap-1.5">
        {muted ? null : <SeverityBadge severity={flag.severity} />}
        <span className="text-sm font-medium">{display.title}</span>
        <RegulationChip label={display.regulation} />
        {tag ? <span className="rounded-full bg-violet-100 px-1.5 py-0.5 text-[11px] font-medium text-violet-800">{tag}</span> : null}
      </div>
      {flag.matched_text ? <q className="block truncate text-xs text-muted-foreground">{flag.matched_text}</q> : null}
      {note ?? (
        <p className="text-xs">
          <span className="font-medium">Fix: </span>
          {flag.suggested_fix}
        </p>
      )}
    </li>
  );
}
