import { Suspense } from "react";
import { FormSkeleton } from "@/components/skeletons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { EmptyState } from "@/components/page-header";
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

/** The reviewer's request-changes comment. The flags they accepted are tracked in the checklist. */
function Feedback({ detail }: { detail: AssetDetail }) {
  const { audit, comments, users } = detail;
  const request = audit.findLast((e) => e.action === "changes_requested");
  const comment = comments.find((c) => c.id === request?.metadata.comment_id);
  if (!comment) return null;
  return (
    <section className="rounded-xl border border-orange-200 bg-orange-50/60 p-4" aria-label="Reviewer feedback">
      <p className="text-xs font-medium text-orange-900">
        {users.get(comment.author_id)?.name ?? "The reviewer"} asked for changes · {formatTimestamp(comment.created_at)}
      </p>
      <p className="mt-1 text-sm whitespace-pre-wrap">{comment.body}</p>
    </section>
  );
}

export default function ResubmitPage(props: PageProps<"/assets/[id]/resubmit">) {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <Resubmit params={props.params} />
    </Suspense>
  );
}
