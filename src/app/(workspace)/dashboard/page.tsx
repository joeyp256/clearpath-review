import { Suspense } from "react";
import Link from "next/link";
import { DueBadge } from "@/components/badges";
import { EmptyState, PageHeader, PageShell } from "@/components/page-header";
import { Skeleton } from "@/components/skeletons";
import { flagDisplay } from "@/lib/flag-display";
import { computeMetrics, formatDuration, type Metrics } from "@/lib/metrics";
import { getMetricsInput } from "@/lib/queries";
import { companyToday } from "@/lib/today";
import { getViewer } from "@/lib/viewer";

const BAR = "bg-[#257de0] dark:bg-[#338ced]";

function Tile({ label, value, note, href }: { label: string; value: string; note?: string; href?: string }) {
  const body = (
    <>
      <div className="text-sm text-muted-foreground group-hover:text-foreground group-hover:underline group-hover:underline-offset-4">{label}</div>
      <div className="mt-1 text-3xl font-semibold tracking-tight">{value}</div>
      {note ? <div className="mt-1 text-xs text-muted-foreground">{note}</div> : null}
    </>
  );
  const className = "block py-4 sm:px-6 sm:first:pl-0";
  return href ? (
    <Link href={href} className={`${className} group`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="border-t pt-5">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="font-medium">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function AtRiskList({ rows, today }: { rows: Metrics["atRisk"]; today: string }) {
  if (rows.length === 0) return <p className="py-6 text-sm text-muted-foreground">Nothing launching in the next 3 days is waiting on a decision.</p>;
  return (
    <ul className="divide-y">
      {rows.map((a) => (
        <li key={a.id} className="flex items-start justify-between gap-4 py-2.5 text-sm">
          <div className="min-w-0">
            <Link href={`/assets/${a.id}`} className="font-medium hover:underline">
              {a.title}
            </Link>
            <div className="text-xs text-muted-foreground">
              {a.waitingOn === "compliance"
                ? a.assignee_name
                  ? `With ${a.assignee_name}`
                  : "Waiting for a reviewer"
                : "Sent back to marketing"}
            </div>
          </div>
          <DueBadge launchDate={a.launch_date} today={today} status={a.status} />
        </li>
      ))}
    </ul>
  );
}

function hoursLabel(hours: number | null) {
  return hours === null ? "—" : formatDuration(hours);
}

function Workload({ rows }: { rows: Metrics["workload"] }) {
  const max = Math.max(...rows.map((r) => r.open), 1);
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-muted-foreground">
          <th className="pb-2 font-normal">Reviewer</th>
          <th className="pb-2 font-normal">Open</th>
          <th className="pb-2 text-right font-normal">Oldest waiting</th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.map((r) => (
          <tr key={r.id ?? "unassigned"}>
            <td className={r.id ? "py-2.5" : "py-2.5 text-muted-foreground"}>{r.name}</td>
            <td className="w-1/2 py-2.5">
              <div className="flex items-center gap-2">
                <div className={`h-3 rounded-r-[4px] ${r.id ? BAR : "bg-muted-foreground/40"}`} style={{ width: `${(r.open / max) * 80}%` }} aria-hidden />
                <span className="tabular-nums">{r.open}</span>
              </div>
            </td>
            <td className="py-2.5 text-right tabular-nums text-muted-foreground">{hoursLabel(r.oldestHours)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function shortDate(isoDate: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(new Date(`${isoDate}T00:00:00Z`));
}

/** One series, so one color and no legend; each bar carries its count. */
function WeeklyChart({ weeks }: { weeks: Metrics["weekly"] }) {
  const max = Math.max(...weeks.map((w) => w.approved), 1);
  return (
    <div className="flex h-44 items-end gap-6 px-2">
      {weeks.map((w, i) => {
        const last = i === weeks.length - 1;
        const label = last ? "This week" : `Week of ${shortDate(w.weekStart)}`;
        return (
          <div key={w.weekStart} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={`${label}: ${w.approved} approved`}>
            <span className="text-sm tabular-nums">{w.approved}</span>
            <div className={`w-full max-w-14 rounded-t-[4px] ${BAR}`} style={{ height: `${(w.approved / max) * 75}%`, minHeight: w.approved ? 4 : 1 }} aria-hidden />
            <span className="whitespace-nowrap text-xs text-muted-foreground">{last ? "This week" : shortDate(w.weekStart)}</span>
          </div>
        );
      })}
    </div>
  );
}

function Checks({ rows }: { rows: Metrics["checks"] }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-muted-foreground">
          <th className="pb-2 font-normal">Rule</th>
          <th className="pb-2 text-right font-normal">Flagged</th>
          <th className="pb-2 text-right font-normal">Confirmed</th>
          <th className="pb-2 text-right font-normal">Dismissed</th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.map((r) => (
          <tr key={r.ruleId}>
            <td className="py-2 pr-3 leading-snug">
              {flagDisplay(r.ruleId).title}
              <div className="text-xs text-muted-foreground">{flagDisplay(r.ruleId).regulation}</div>
            </td>
            <td className="py-2 text-right tabular-nums">{r.flagged}</td>
            <td className="py-2 text-right tabular-nums">{r.confirmed}</td>
            <td className={r.dismissed ? "py-2 text-right font-medium tabular-nums text-amber-700" : "py-2 text-right tabular-nums text-muted-foreground"}>
              {r.dismissed}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

async function DashboardContent() {
  const [viewer, input, today] = await Promise.all([getViewer(), getMetricsInput(), companyToday()]);
  if (!viewer.isLead) {
    return (
      <EmptyState>
        The dashboard is for the compliance lead. Your work is in the{" "}
        <Link href="/queue" className="underline underline-offset-4">
          review queue
        </Link>
        .
      </EmptyState>
    );
  }
  if (input.assets.length === 0) return <EmptyState>Metrics appear once assets have been submitted.</EmptyState>;
  const m = computeMetrics({ ...input, today, now: new Date() });
  const unassigned = m.workload.find((w) => w.id === null)?.open ?? 0;

  return (
    <div className="space-y-8">
      <div className="grid divide-y border-y sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <Tile
          label="Waiting on compliance"
          value={String(m.waitingOnCompliance)}
          note={unassigned ? `${unassigned} not picked up yet` : "All assigned"}
          href="/queue?who=all"
        />
        <Tile label="Waiting on marketing" value={String(m.waitingOnMarketing)} note="Sent back for changes" href="/queue?who=all&tab=changes" />
        <Tile
          label="Time to approval"
          value={m.medianHoursToApproval === null ? "—" : formatDuration(m.medianHoursToApproval)}
          note={m.medianHoursToApproval === null ? undefined : `Median, first submission to approval (${m.approved} assets)`}
        />
        <Tile
          label="Approved first time"
          value={m.approved ? `${Math.round((m.approvedFirstTime / m.approved) * 100)}%` : "—"}
          note={m.approved ? `${m.approvedFirstTime} of ${m.approved} needed no changes` : undefined}
        />
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Launching within 3 days, not approved">
          <AtRiskList rows={m.atRisk} today={today} />
        </Section>
        <Section
          title="Team workload"
          action={
            <Link href="/queue?who=all" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
              Assign in the queue
            </Link>
          }
        >
          <Workload rows={m.workload} />
        </Section>
        <Section title="Approved per week">
          <WeeklyChart weeks={m.weekly} />
        </Section>
        <Section title="How the checks hold up">
          <p className="-mt-2 mb-3 text-xs text-muted-foreground">Reviewer decisions on each rule. A rule that&apos;s often dismissed needs tuning.</p>
          <Checks rows={m.checks} />
        </Section>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading the dashboard" className="space-y-8">
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-56" />
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <PageShell>
      <PageHeader title="Dashboard" />
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </PageShell>
  );
}
