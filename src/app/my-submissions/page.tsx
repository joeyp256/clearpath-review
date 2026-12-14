import { Suspense } from "react";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { DueBadge, StatusBadge, VerdictBadge } from "@/components/badges";
import { EmptyState, PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { companyToday } from "@/lib/today";
import { CHANNEL_LABEL, PRODUCT_LABEL } from "@/lib/domain";
import { getSubmissionsBy } from "@/lib/queries";
import { tallyLabel } from "@/lib/verdict";
import { getViewer } from "@/lib/viewer";

async function Submissions() {
  const viewer = await getViewer();
  if (viewer.role !== "marketer") {
    return (
      <EmptyState>
        This page lists a marketer&apos;s own submissions. Switch to <strong>Marketer</strong> in the header to see it.
      </EmptyState>
    );
  }

  const items = await getSubmissionsBy(viewer.id);
  if (items.length === 0) {
    return (
      <EmptyState>
        You haven&apos;t submitted anything yet.{" "}
        <Link href="/submit" className="underline underline-offset-4">
          Submit your first asset
        </Link>
        .
      </EmptyState>
    );
  }

  const today = await companyToday();
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Asset</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Pre-screen</TableHead>
            <TableHead>Launch</TableHead>
            <TableHead className="pr-4">Last submitted</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id} className="relative">
              <TableCell className="max-w-80 pl-4">
                <Link href={`/assets/${item.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
                  {item.title}
                </Link>
                <div className="text-xs text-muted-foreground">
                  v{item.latest_version_number} · {PRODUCT_LABEL[item.product_type]} · {CHANNEL_LABEL[item.channel]}
                </div>
              </TableCell>
              <TableCell>
                <div className="flex flex-col items-start gap-1.5">
                  <StatusBadge status={item.status} />
                  {item.status === "changes_requested" ? (
                    // Sits above the row's stretched link.
                    <Link href={`/assets/${item.id}/resubmit`} className={buttonVariants({ size: "xs", className: "relative z-10" })}>
                      Revise &amp; resubmit
                    </Link>
                  ) : null}
                </div>
              </TableCell>
              <TableCell>
                <div className="flex flex-col items-start gap-0.5">
                  <VerdictBadge verdict={item.verdict} />
                  <span className="text-xs text-muted-foreground">{tallyLabel(item.tally)}</span>
                </div>
              </TableCell>
              <TableCell>
                <div className="flex flex-col items-start gap-0.5">
                  <span className="tabular-nums">{formatDate(item.launch_date)}</span>
                  <DueBadge launchDate={item.launch_date} today={today} status={item.status} />
                </div>
              </TableCell>
              <TableCell className="pr-4 text-muted-foreground">{formatTimestamp(item.latest_submitted_at)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function MySubmissionsPage() {
  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <PageHeader title="My submissions" description="Everything you've submitted and where it stands." />
        <Link href="/submit" className={buttonVariants()}>
          <PlusIcon aria-hidden />
          New submission
        </Link>
      </div>
      <Suspense fallback={<EmptyState>Loading…</EmptyState>}>
        <Submissions />
      </Suspense>
    </>
  );
}
