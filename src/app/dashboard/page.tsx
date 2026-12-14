import { Suspense } from "react";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/skeletons";
import { flagDisplay } from "@/lib/flag-display";
import { computeMetrics, formatDuration } from "@/lib/metrics";
import { getMetricsInput } from "@/lib/queries";
import { companyToday } from "@/lib/today";

function Tile({ label, value, note, href }: { label: string; value: string; note?: string; href?: string }) {
  const body = (
    <>
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className="mt-1 text-3xl font-semibold tracking-tight">{value}</div>
      {note ? <div className="mt-1 text-xs text-muted-foreground">{note}</div> : null}
    </>
  );
  const className = "block rounded-xl border bg-card p-4";
  return href ? (
    <Link href={href} className={`${className} transition-colors hover:bg-muted/50`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** One series, so one color and no legend; the count sits at each bar's end. */
function TopRulesChart({ rows, totalAssets }: { rows: { ruleId: string; assets: number }[]; totalAssets: number }) {
  const max = Math.max(...rows.map((r) => r.assets), 1);
  return (
    <div className="rounded-xl border bg-card p-4">
      <h2 className="font-medium">Rules that fire most</h2>
      <p className="text-sm text-muted-foreground">Assets flagged, out of {totalAssets}</p>
      <ul className="mt-4 space-y-3">
        {rows.map((r) => {
          const { title, regulation } = flagDisplay(r.ruleId);
          const label = `${title}: ${r.assets} of ${totalAssets} assets`;
          return (
            <li key={r.ruleId} title={label} aria-label={label} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 text-sm sm:grid-cols-[minmax(0,17rem)_1fr]">
              <div className="leading-snug">
                {title}
                <div className="text-xs text-muted-foreground">{regulation}</div>
              </div>
              <div className="flex items-center gap-2" aria-hidden>
                <div className="h-4 rounded-r-[4px] bg-[#257de0] dark:bg-[#338ced]" style={{ width: `${(r.assets / max) * 85}%` }} />
                <span className="tabular-nums text-muted-foreground">{r.assets}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

async function DashboardContent() {
  const [input, today] = await Promise.all([getMetricsInput(), companyToday()]);
  if (input.assets.length === 0) return <EmptyState>Metrics appear once assets have been submitted.</EmptyState>;
  const m = computeMetrics({ ...input, today });
  const approvedNote = m.approved === 1 ? "1 approved asset" : `Median of ${m.approved}`;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile
          label="Waiting on compliance"
          value={String(m.waitingOnCompliance)}
          note={m.urgent ? `${m.urgent} due within 3 days` : undefined}
          href="/queue"
        />
        <Tile label="Waiting on marketing" value={String(m.waitingOnMarketing)} href="/queue?tab=changes" />
        <Tile
          label="Time to approval"
          value={m.medianHoursToApproval === null ? "—" : formatDuration(m.medianHoursToApproval)}
          note={m.medianHoursToApproval === null ? undefined : approvedNote}
        />
        <Tile
          label="Blockers caught before review"
          value={String(m.ruleBlockersCaught)}
          note={`+ ${m.aiFlagsRaised} AI ${m.aiFlagsRaised === 1 ? "flag" : "flags"}`}
        />
      </div>
      {m.topRules.length ? <TopRulesChart rows={m.topRules} totalAssets={input.assets.length} /> : null}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading the dashboard" className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" />
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </>
  );
}
