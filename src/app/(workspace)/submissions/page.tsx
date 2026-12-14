import { Suspense } from "react";
import { TableSkeleton } from "@/components/skeletons";
import Link from "next/link";
import { DueBadge, StatusBadge, VerdictBadge } from "@/components/badges";
import { EmptyState, PageHeader, PageShell, ScopeTabs } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { companyToday } from "@/lib/today";
import { CHANNEL_LABEL, PRODUCT_LABEL } from "@/lib/domain";
import { getSubmissions, type QueueItem } from "@/lib/queries";
import { tallyLabel } from "@/lib/verdict";
import { getViewer } from "@/lib/viewer";

type Scope = "mine" | "team";

async function Submissions({ searchParams }: { searchParams: PageProps<"/submissions">["searchParams"] }) {
  const [viewer, params] = await Promise.all([getViewer(), searchParams]);
  if (viewer.role !== "marketer") {
    return (
      <EmptyState>
        This page lists the marketing team&apos;s submissions. Reviewers work from the{" "}
        <Link href="/queue" className="underline underline-offset-4">
          review queue
        </Link>
        .
      </EmptyState>
    );
  }

  const scope: Scope = params.who === "team" ? "team" : "mine";
  const [items, today] = await Promise.all([getSubmissions(scope === "mine" ? viewer.id : undefined), companyToday()]);
  const showSubmitter = scope === "team";

  return (
    <div className="space-y-4">
      <ScopeTabs
        label="Whose submissions"
        tabs={[
          { href: "/submissions", label: "Mine", active: scope === "mine" },
          { href: "/submissions?who=team", label: "Marketing team", active: scope === "team" },
        ]}
      />
      {items.length === 0 ? (
        <EmptyState>
          {scope === "mine" ? (
            <>
              You haven&apos;t submitted anything yet.{" "}
              <Link href="/submit" className="underline underline-offset-4">
                Submit your first asset
              </Link>
              .
            </>
          ) : (
            "The team hasn't submitted anything yet."
          )}
        </EmptyState>
      ) : (
        <SubmissionsTable items={items} today={today} viewerId={viewer.id} showSubmitter={showSubmitter} />
      )}
    </div>
  );
}

function SubmissionsTable({ items, today, viewerId, showSubmitter }: { items: QueueItem[]; today: string; viewerId: string; showSubmitter: boolean }) {
  return (
    <div className="border-t">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Asset</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="hidden lg:table-cell">Pre-screen</TableHead>
            <TableHead className="hidden lg:table-cell">Launch</TableHead>
            <TableHead className="hidden pr-4 lg:table-cell">Last submitted</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id} className="relative">
              <TableCell className="whitespace-normal pl-4 lg:max-w-80">
                <Link href={`/assets/${item.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
                  {item.title}
                </Link>
                <div className="text-xs text-muted-foreground">
                  v{item.latest_version_number} · {PRODUCT_LABEL[item.product_type]} · {CHANNEL_LABEL[item.channel]}
                  {item.partner_name ? ` · ${item.partner_name}` : ""}
                  {showSubmitter ? ` · ${item.created_by === viewerId ? "you" : item.created_by_name}` : ""}
                  <span className="lg:hidden"> · launches {formatDate(item.launch_date)}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 lg:hidden">
                  <VerdictBadge verdict={item.verdict} />
                  <DueBadge launchDate={item.launch_date} today={today} status={item.status} />
                </div>
              </TableCell>
              <TableCell>
                <div className="flex flex-col items-start gap-1.5">
                  <StatusBadge status={item.status} />
                  {item.status === "changes_requested" && item.created_by === viewerId ? (
                    // Sits above the row's stretched link.
                    <Link href={`/assets/${item.id}/resubmit`} className={buttonVariants({ size: "xs", className: "relative z-10" })}>
                      Revise &amp; resubmit
                    </Link>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="hidden lg:table-cell">
                <div className="flex flex-col items-start gap-0.5">
                  <VerdictBadge verdict={item.verdict} />
                  {item.verdict === "pass" ? null : <span className="text-xs text-muted-foreground">{tallyLabel(item.tally)}</span>}
                </div>
              </TableCell>
              <TableCell className="hidden lg:table-cell">
                <div className="flex flex-col items-start gap-0.5">
                  <span className="tabular-nums">{formatDate(item.launch_date)}</span>
                  <DueBadge launchDate={item.launch_date} today={today} status={item.status} />
                </div>
              </TableCell>
              <TableCell className="hidden pr-4 text-muted-foreground lg:table-cell">{formatTimestamp(item.latest_submitted_at)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function SubmissionsPage({ searchParams }: PageProps<"/submissions">) {
  return (
    <PageShell>
      <PageHeader title="Submissions" />
      <Suspense fallback={<TableSkeleton rows={4} label="Loading submissions" />}>
        <Submissions searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}
