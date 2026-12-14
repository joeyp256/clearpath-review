import { Suspense } from "react";
import { TableSkeleton } from "@/components/skeletons";
import Link from "next/link";
import { cn } from "cn";
import { DueBadge, StatusBadge, VerdictBadge } from "@/components/badges";
import { EmptyState, PageHeader, PageShell, ScopeTabs } from "@/components/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/dates";
import { companyToday } from "@/lib/today";
import { CHANNEL_LABEL, PRODUCT_LABEL, PRODUCT_TYPES, type AssetStatus, type ProductType } from "@/lib/domain";
import { getOpenCountsFor, getQueue, getReviewers, getStatusCounts, type QueueItem, type User } from "@/lib/queries";
import { getViewer } from "@/lib/viewer";
import { AssignMenu } from "../assets/[id]/review-controls";
import { tallyLabel } from "@/lib/verdict";

const TABS = [
  { key: "review", label: "Needs review", statuses: ["submitted", "in_review"] },
  { key: "changes", label: "Changes requested", statuses: ["changes_requested"] },
  { key: "approved", label: "Approved", statuses: ["approved"] },
] as const satisfies { key: string; label: string; statuses: AssetStatus[] }[];

type TabKey = (typeof TABS)[number]["key"];

const EMPTY: Record<TabKey | "mine", string> = {
  review: "Nothing waiting on compliance. New submissions show up here, already pre-screened.",
  changes: "No assets are waiting on marketing changes.",
  approved: "Nothing approved yet.",
  mine: "Nothing assigned to you. Pick something up from Unassigned.",
};

const SCOPES = [
  { key: "mine", label: "Assigned to me" },
  { key: "unassigned", label: "Unassigned" },
  { key: "all", label: "Everyone" },
] as const;

type ScopeKey = (typeof SCOPES)[number]["key"];

function queueHref(scope: ScopeKey, tab: TabKey, product?: ProductType) {
  const params = new URLSearchParams();
  params.set("who", scope);
  if (tab !== "review") params.set("tab", tab);
  if (product) params.set("product", product);
  const query = params.toString();
  return query ? `/queue?${query}` : "/queue";
}

async function QueueContent({ searchParams }: { searchParams: PageProps<"/queue">["searchParams"] }) {
  const [params, viewer] = await Promise.all([searchParams, getViewer()]);
  if (viewer.role !== "reviewer") {
    return (
      <EmptyState>
        The review queue is compliance&apos;s view. Your work is under{" "}
        <Link href="/submissions" className="underline underline-offset-4">
          Submissions
        </Link>
        .
      </EmptyState>
    );
  }
  // The lead watches everything; an analyst starts on their own work.
  const scope: ScopeKey = SCOPES.find((s) => s.key === params.who)?.key ?? (viewer.isLead ? "all" : "mine");
  const assignee = scope === "mine" ? viewer.id : scope === "unassigned" ? null : undefined;
  const tab = TABS.find((t) => t.key === params.tab) ?? TABS[0];
  const product = PRODUCT_TYPES.find((p) => p === params.product);

  const [items, counts, openCounts, reviewers, today] = await Promise.all([
    getQueue({ statuses: [...tab.statuses], product, assignee }),
    getStatusCounts(assignee),
    getOpenCountsFor(viewer.id),
    viewer.isLead ? getReviewers() : Promise.resolve(null),
    companyToday(),
  ]);

  return (
    <div className="space-y-4">
      <ScopeTabs
        label="Whose work"
        tabs={SCOPES.map((s) => ({ href: queueHref(s.key, "review"), label: s.label, count: openCounts[s.key], active: s.key === scope }))}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1" aria-label="Queue status">
          {TABS.map((t) => {
            const count = t.statuses.reduce((n, s) => n + counts[s], 0);
            const active = t.key === tab.key;
            return (
              <Link
                key={t.key}
                href={queueHref(scope, t.key, product)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium transition-colors",
                  active ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label} <span className="ml-1 tabular-nums text-muted-foreground">{count}</span>
              </Link>
            );
          })}
        </nav>
        <nav className="flex flex-wrap items-center gap-1.5 text-sm" aria-label="Product filter">
          <span className="mr-1 text-muted-foreground">Product</span>
          {[undefined, ...PRODUCT_TYPES].map((p) => (
            <Link
              key={p ?? "all"}
              href={queueHref(scope, tab.key, p)}
              aria-current={p === product ? "page" : undefined}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs transition-colors",
                p === product ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
              )}
            >
              {p ? PRODUCT_LABEL[p] : "All"}
            </Link>
          ))}
        </nav>
      </div>

      {items.length === 0 ? (
        <EmptyState>
          {product ? `No ${PRODUCT_LABEL[product].toLowerCase()} assets here.` : scope === "mine" && tab.key === "review" ? EMPTY.mine : EMPTY[tab.key]}
        </EmptyState>
      ) : (
        <div className="border-t">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Asset</TableHead>
                <TableHead className="hidden lg:table-cell">Status</TableHead>
                <TableHead className="hidden lg:table-cell">Pre-screen</TableHead>
                <TableHead className="hidden lg:table-cell">Launch</TableHead>
                <TableHead className="hidden pr-4 lg:table-cell">Assignee</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <QueueRowView key={item.id} item={item} today={today} reviewers={reviewers} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function QueueRowView({ item, today, reviewers }: { item: QueueItem; today: string; reviewers: User[] | null }) {
  const assignable = reviewers !== null && (item.status === "submitted" || item.status === "in_review");
  const meta = [
    PRODUCT_LABEL[item.product_type],
    CHANNEL_LABEL[item.channel],
    item.partner_name,
    `v${item.latest_version_number} by ${item.created_by_name}`,
  ].filter(Boolean);
  return (
    <TableRow className="relative">
      <TableCell className="whitespace-normal pl-4">
        {/* The title link stretches over the whole row. */}
        <Link href={`/assets/${item.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
          {item.title}
        </Link>
        <div className="text-xs text-muted-foreground">
          {meta.join(" · ")}
          <span className="lg:hidden"> · launches {formatDate(item.launch_date)}</span>
        </div>
        {/* On narrow screens the other columns are hidden, so the key facts sit under the title. */}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 lg:hidden">
          <StatusBadge status={item.status} />
          <VerdictBadge verdict={item.verdict} />
          <DueBadge launchDate={item.launch_date} today={today} status={item.status} />
        </div>
      </TableCell>
      <TableCell className="hidden lg:table-cell">
        <StatusBadge status={item.status} />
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
      <TableCell className="hidden pr-4 lg:table-cell">
        {assignable ? (
          // Sits above the row's stretched link so the lead can assign from the list.
          <AssignMenu assetId={item.id} assigneeId={item.assignee_id} reviewers={reviewers} className="relative z-10" />
        ) : (
          (item.assignee_name ?? <span className="text-muted-foreground">Unassigned</span>)
        )}
      </TableCell>
    </TableRow>
  );
}

export default function QueuePage({ searchParams }: PageProps<"/queue">) {
  return (
    <PageShell>
      <PageHeader title="Review queue" />
      <Suspense fallback={<TableSkeleton label="Loading the queue" />}>
        <QueueContent searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}
