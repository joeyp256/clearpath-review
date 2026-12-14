"use client";

import { CircleAlertIcon, CircleCheckIcon, CircleDashedIcon } from "lucide-react";
import { cn } from "cn";
import { RegulationChip, SeverityBadge } from "@/components/badges";
import { LiveFlagItem } from "@/components/live-check";
import { flagDisplay } from "@/lib/flag-display";
import { compareToPrevious, type PriorFlag, type RequestItem } from "@/lib/resubmit-check";
import type { RuleFlag } from "@/lib/rules";

/**
 * The resubmit pre-check, ordered by what matters to the marketer: did I do
 * what the reviewer asked, did my edits add anything new, and what has the
 * reviewer already cleared.
 */
export function ResubmitCheck({
  flags,
  stale,
  prior,
  previousVersion,
}: {
  /** null while the copy box is empty. */
  flags: RuleFlag[] | null;
  stale: boolean;
  prior: PriorFlag[];
  previousVersion: number;
}) {
  if (flags === null) {
    return (
      <aside className="h-fit rounded-xl border bg-card p-5 lg:sticky lg:top-6">
        <h2 className="text-sm font-semibold">Before you resubmit</h2>
        <p className="mt-3 rounded-lg bg-muted/60 px-3 py-6 text-center text-sm text-muted-foreground">Paste your copy to check it.</p>
      </aside>
    );
  }
  const { requests, issues, reviewed } = compareToPrevious(flags, prior);
  const fixed = requests.filter((r) => r.fixed).length;
  const fresh = issues.filter((i) => i.isNew).length;
  const summary = [
    requests.length ? `${fixed} of ${requests.length} requested ${requests.length === 1 ? "fix" : "fixes"} done` : null,
    fresh ? `${fresh} new ${fresh === 1 ? "issue" : "issues"}` : null,
  ].filter(Boolean);

  return (
    <aside className="h-fit space-y-5 rounded-xl border bg-card p-5 lg:sticky lg:top-6" aria-live="polite">
      <div>
        <h2 className="text-sm font-semibold">Before you resubmit</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Rechecked as you type against v{previousVersion}. {summary.length ? `${summary.join(" · ")}.` : null}
        </p>
      </div>

      <div className={cn("space-y-5 transition-opacity", stale && "opacity-60")}>
        {requests.length ? (
          <section className="space-y-2">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Reviewer&apos;s requests</h3>
            <ul className="space-y-2">
              {requests.map((r) => (
                <RequestRow key={r.prior.id} item={r} />
              ))}
            </ul>
          </section>
        ) : null}

        <section className="space-y-2">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Other issues</h3>
          {issues.length ? (
            <ul className="space-y-2">
              {issues.map((i) => (
                <LiveFlagItem key={`${i.flag.rule_id}:${i.flag.start_offset}`} flag={i.flag} tag={i.isNew ? "New" : undefined} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">None. Your edits didn&apos;t add any new problems.</p>
          )}
        </section>

        {reviewed.length ? (
          <section className="space-y-2">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Already cleared by the reviewer</h3>
            <ul className="space-y-2">
              {reviewed.map((r) => (
                <LiveFlagItem
                  key={`${r.flag.rule_id}:${r.flag.start_offset}`}
                  flag={r.flag}
                  muted
                  note={
                    <p className="text-xs">
                      Dismissed on v{previousVersion}
                      {r.prior.resolved_by_name ? ` by ${r.prior.resolved_by_name}` : ""}
                      {r.prior.resolution_note ? `: “${r.prior.resolution_note}”` : "."}
                    </p>
                  }
                />
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </aside>
  );
}

function RequestRow({ item }: { item: RequestItem }) {
  const { prior, fixed, checkable } = item;
  const display = flagDisplay(prior.rule_id);
  const Icon = fixed ? CircleCheckIcon : checkable ? CircleAlertIcon : CircleDashedIcon;
  return (
    <li className={cn("flex gap-2.5 rounded-lg border p-3", fixed ? "border-emerald-200 bg-emerald-50/60" : "border-orange-200")}>
      <Icon className={cn("mt-0.5 size-4 shrink-0", fixed ? "text-emerald-600" : checkable ? "text-orange-600" : "text-muted-foreground")} aria-hidden />
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <SeverityBadge severity={prior.severity} />
          <span className={cn("text-sm font-medium", fixed && "text-muted-foreground line-through")}>{display.title}</span>
          <RegulationChip label={display.regulation} />
        </div>
        <p className="text-xs">
          {fixed ? (
            <span className="font-medium text-emerald-700">Fixed</span>
          ) : checkable ? (
            <>
              <span className="font-medium text-orange-700">{prior.matched_text === null ? "Still missing." : "Still in the copy."}</span>{" "}
              {prior.suggested_fix}
            </>
          ) : (
            "The AI review checks this again after you resubmit."
          )}
        </p>
      </div>
    </li>
  );
}
