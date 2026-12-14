import { Suspense } from "react";
import { FormSkeleton } from "@/components/skeletons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { EmptyState, PageShell } from "@/components/page-header";
import { formatTimestamp } from "@/lib/dates";
import type { Channel, ProductType } from "@/lib/domain";
import { getAssetDetail, type AssetDetail } from "@/lib/queries";
import { getViewer } from "@/lib/viewer";
import { ResubmitForm } from "./resubmit-form";

async function Resubmit({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, viewer] = await Promise.all([params, getViewer()]);
  const detail = await getAssetDetail(id);
  if (!detail) notFound();
  const { asset, version } = detail;
  const back = (
    <Link href={`/assets/${asset.id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeftIcon className="size-3.5" aria-hidden />
      {asset.title}
    </Link>
  );

  const blocked =
    viewer.role !== "marketer"
      ? "Only marketers resubmit copy. Switch to Marketer in the sidebar."
      : asset.created_by !== viewer.id
        ? `Only ${asset.created_by_name}, who submitted this asset, can resubmit it.`
        : asset.status !== "changes_requested"
          ? "This asset isn't waiting on changes, so there's nothing to resubmit."
          : null;
  if (blocked) {
    return (
      <div className="space-y-4">
        {back}
        <EmptyState>{blocked}</EmptyState>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        {back}
        <h1 className="text-2xl font-semibold tracking-tight">Revise &amp; resubmit</h1>
        <p className="text-sm text-muted-foreground">
          Edit v{version.version_number} below. The checklist updates as you type, and the reviewer sees exactly what you changed.
        </p>
      </div>
      <Feedback detail={detail} />
      <ResubmitForm
        assetId={asset.id}
        nextVersion={version.version_number + 1}
        initialBody={version.body}
        product={asset.product_type as ProductType}
        channel={asset.channel as Channel}
        prior={detail.flags.map((f) => ({
          id: f.id,
          rule_id: f.rule_id,
          source: f.source,
          severity: f.severity,
          matched_text: f.matched_text,
          suggested_fix: f.suggested_fix,
          status: f.status,
          resolved_by_name: f.resolved_by ? (detail.users.get(f.resolved_by)?.name ?? null) : null,
          resolution_note: f.resolution_note,
        }))}
      />
    </div>
  );
}

/**
 * What the reviewer said: the request-changes summary and their comments on
 * passages of the version sent back. Flags they confirmed are in the checklist.
 */
function Feedback({ detail }: { detail: AssetDetail }) {
  const { audit, comments, users, version } = detail;
  const request = audit.findLast((e) => e.action === "changes_requested");
  const summary = comments.find((c) => c.id === request?.metadata.comment_id);
  const onCopy = comments
    .filter((c) => c.version_id === version.id && c.quote !== null && users.get(c.author_id)?.role === "reviewer")
    .sort((a, b) => a.start_offset! - b.start_offset!);
  if (!summary && onCopy.length === 0) return null;
  return (
    <section className="space-y-3" aria-label="Reviewer feedback">
      {summary ? (
        <div className="border-l-2 border-foreground/20 pl-4">
          <p className="text-xs text-muted-foreground">
            {users.get(summary.author_id)?.name ?? "The reviewer"} asked for changes · {formatTimestamp(summary.created_at)}
          </p>
          <p className="mt-1 text-sm whitespace-pre-wrap">{summary.body}</p>
        </div>
      ) : null}
      {onCopy.length ? (
        <div>
          <h2 className="text-sm font-medium">
            Comments on the copy <span className="ml-1 font-normal tabular-nums text-muted-foreground">{onCopy.length}</span>
          </h2>
          <ul className="mt-2 divide-y border-y">
            {onCopy.map((c) => (
              <li key={c.id} className="grid gap-1 py-2.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
                <p className="line-clamp-3 border-l-2 border-yellow-400 pl-2 text-sm text-muted-foreground">{c.quote}</p>
                <p className="text-sm whitespace-pre-wrap">
                  {c.body} <span className="text-xs text-muted-foreground">({users.get(c.author_id)?.name ?? "Reviewer"})</span>
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

export default function ResubmitPage(props: PageProps<"/assets/[id]/resubmit">) {
  return (
    <PageShell>
      <Suspense fallback={<FormSkeleton />}>
        <Resubmit params={props.params} />
      </Suspense>
    </PageShell>
  );
}
