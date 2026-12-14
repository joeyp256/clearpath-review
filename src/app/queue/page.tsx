import { Suspense } from "react";
import { TableSkeleton } from "@/components/skeletons";
import Link from "next/link";
import { cn } from "cn";
import { DueBadge, StatusBadge, VerdictBadge } from "@/components/badges";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/dates";
import { companyToday } from "@/lib/today";
import { CHANNEL_LABEL, PRODUCT_LABEL, PRODUCT_TYPES, type AssetStatus, type ProductType } from "@/lib/domain";
import { getQueue, getStatusCounts, type QueueItem } from "@/lib/queries";
import { tallyLabel } from "@/lib/verdict";

const TABS = [
  { key: "review", label: "Needs review", statuses: ["submitted", "in_review"] },
  { key: "changes", label: "Changes requested", statuses: ["changes_requested"] },
  { key: "approved", label: "Approved", statuses: ["approved"] },
] as const satisfies { key: string; label: string; statuses: AssetStatus[] }[];

type TabKey = (typeof TABS)[number]["key"];

const EMPTY: Record<TabKey, string> = {
  review: "Nothing waiting on compliance. New submissions show up here, already pre-screened.",
  changes: "No assets are waiting on marketing changes.",
  approved: "Nothing approved yet.",
};

function queueHref(tab: TabKey, product?: ProductType) {
  const params = new URLSearchParams();
  if (tab !== "review") params.set("tab", tab);
  if (product) params.set("product", product);
  const query = params.toString();
  return query ? `/queue?${query}` : "/queue";
}

async function QueueContent({ searchParams }: { searchParams: PageProps<"/queue">["searchParams"] }) {
  const params = await searchParams;
  const tab = TABS.find((t) => t.key === params.tab) ?? TABS[0];
  const product = PRODUCT_TYPES.find((p) => p === params.product);

  const [items, counts, today] = await Promise.all([
    getQueue({ statuses: [...tab.statuses], product }),
    getStatusCounts(),
    companyToday(),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1" aria-label="Queue status">
          {TABS.map((t) => {
            const count = t.statuses.reduce((n, s) => n + counts[s], 0);
            const active = t.key === tab.key;
            return (
              <Link
                key={t.key}
                href={queueHref(t.key, product)}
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
              href={queueHref(tab.key, p)}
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
        <EmptyState>{product ? `No ${PRODUCT_LABEL[product].toLowerCase()} assets here.` : EMPTY[tab.key]}</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Asset</TableHead>
                <TableHead className="hidden md:table-cell">Product · channel</TableHead>
                <TableHead className="hidden md:table-cell">Status</TableHead>
                <TableHead className="hidden md:table-cell">Pre-screen</TableHead>
                <TableHead className="hidden md:table-cell">Launch</TableHead>
                <TableHead className="hidden pr-4 md:table-cell">Assignee</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <QueueRowView key={item.id} item={item} today={today} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function QueueRowView({ item, today }: { item: QueueItem; today: string }) {
  return (
    <TableRow className="relative">
      <TableCell className="whitespace-normal pl-4 md:max-w-72">
        {/* The title link stretches over the whole row. */}
        <Link href={`/assets/${item.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
          {item.title}
        </Link>
        <div className="text-xs text-muted-foreground">
          v{item.latest_version_number} · {item.created_by_name}
          <span className="md:hidden">
            {" "}· {PRODUCT_LABEL[item.product_type]} · {CHANNEL_LABEL[item.channel]} · launches {formatDate(item.launch_date)}
          </span>
        </div>
        {/* On narrow screens the other columns are hidden, so the key facts sit under the title. */}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 md:hidden">
          <StatusBadge status={item.status} />
          <VerdictBadge verdict={item.verdict} />
          <DueBadge launchDate={item.launch_date} today={today} status={item.status} />
        </div>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <div>{PRODUCT_LABEL[item.product_type]}</div>
        <div className="max-w-48 truncate text-xs text-muted-foreground">
          {CHANNEL_LABEL[item.channel]}
          {item.partner_name ? ` · ${item.partner_name}` : ""}
        </div>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <StatusBadge status={item.status} />
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <div className="flex flex-col items-start gap-0.5">
          <VerdictBadge verdict={item.verdict} />
          <span className="text-xs text-muted-foreground">{tallyLabel(item.tally)}</span>
        </div>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <div className="flex flex-col items-start gap-0.5">
          <span className="tabular-nums">{formatDate(item.launch_date)}</span>
          <DueBadge launchDate={item.launch_date} today={today} status={item.status} />
        </div>
      </TableCell>
      <TableCell className="hidden pr-4 md:table-cell">{item.assignee_name ?? <span className="text-muted-foreground">Unassigned</span>}</TableCell>
    </TableRow>
  );
}

export default function QueuePage({ searchParams }: PageProps<"/queue">) {
  return (
    <>
      <PageHeader title="Review queue" description="Every asset is pre-screened before it lands here. Open blockers first, then soonest launch." />
      <Suspense fallback={<TableSkeleton label="Loading the queue" />}>
        <QueueContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
