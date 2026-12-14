import { Suspense } from "react";
import { WorkspaceSkeleton } from "@/components/skeletons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, CheckCircle2Icon } from "lucide-react";
import { cn } from "cn";
import { AiReviewStatus } from "@/components/ai-review-status";
import { AuditTimeline } from "@/components/audit-timeline";
import { DueBadge, StatusBadge } from "@/components/badges";
import { FlagCard } from "@/components/flag-card";
import { HighlightedCopy, type CopySpan } from "@/components/highlighted-copy";
import { EmptyState } from "@/components/page-header";
import { RiskSummary } from "@/components/risk-summary";
import { VersionDiff } from "@/components/version-diff";
import { buttonVariants } from "@/components/ui/button";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { companyToday } from "@/lib/today";
import { CHANNEL_LABEL, PRODUCT_LABEL } from "@/lib/domain";
import { getAssetDetail, type AssetDetail, type AuditEvent, type Flag } from "@/lib/queries";
import { ROLE_HOME } from "@/lib/roles";
import { aiReviewState } from "@/lib/ai-state";
import { getViewer } from "@/lib/viewer";
import { diffStats, wordDiff } from "@/lib/word-diff";
import { CommentForm, DecisionPanel, FlagActions } from "./review-controls";

async function AssetWorkspace({ params, searchParams }: PageProps<"/assets/[id]">) {
  const [{ id }, query, viewer] = await Promise.all([params, searchParams, getViewer()]);
  const role = viewer.role;
  const versionNumber = typeof query.v === "string" ? Number.parseInt(query.v, 10) : undefined;
  const [detail, today] = await Promise.all([getAssetDetail(id, versionNumber), companyToday()]);
  if (!detail) notFound();

  const { asset, version, flags, users } = detail;
  const isLatest = version.id === asset.latest_version_id;
  const awaitingReview = asset.status === "submitted" || asset.status === "in_review";
  // Decisions apply only to the latest version of an asset still under review.
  const canDecide = role === "reviewer" && isLatest && awaitingReview;
  // companyToday() above marks this render as request-time, so the helper may read the clock.
  const aiState = aiReviewState(version.llm_status, version.submitted_at);
  const canResubmit = role === "marketer" && asset.created_by === viewer.id && asset.status === "changes_requested";
  const previous = detail.versions.find((v) => v.version_number === version.version_number - 1);
  const showDiff = query.view === "changes" && previous !== undefined;
  const diff = previous ? wordDiff(previous.body, version.body) : null;
  const stats = diff ? diffStats(diff) : null;
  const versionHref = (view?: string) => {
    const params = new URLSearchParams();
    if (!isLatest) params.set("v", String(version.version_number));
    if (view) params.set("view", view);
    const qs = params.toString();
    return `/assets/${asset.id}${qs ? `?${qs}` : ""}`;
  };
  const located = flags.filter((f) => f.start_offset !== null && f.end_offset !== null);
  const missing = flags.filter((f) => f.start_offset === null || f.end_offset === null);
  const spans: CopySpan[] = located.map((f) => ({
    id: f.id,
    start: f.start_offset!,
    end: f.end_offset!,
    severity: f.severity,
    status: f.status,
  }));

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link href={ROLE_HOME[role]} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-3.5" aria-hidden />
          {role === "reviewer" ? "Review queue" : "My submissions"}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{asset.title}</h1>
          <StatusBadge status={asset.status} />
        </div>
        <AssetFacts detail={detail} today={today} />
      </div>

      {query.submitted === "1" ? (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2Icon className="size-4 shrink-0" aria-hidden />
          Submitted. Compliance sees the same pre-screen results below.
        </p>
      ) : null}
      {query.resubmitted === "1" ? (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2Icon className="size-4 shrink-0" aria-hidden />
          Resubmitted as v{asset.latest_version_number}. The pre-screen ran again and the asset is back in review.
        </p>
      ) : null}

      <VersionBar detail={detail} isLatest={isLatest} />
      <RiskSummary flags={flags} />
      <AiReviewStatus
        assetId={asset.id}
        versionId={version.id}
        state={aiState}
        aiFlags={flags.filter((f) => f.source === "llm").length}
        canRetry={isLatest}
      />
      {canDecide ? (
        <DecisionPanel
          assetId={asset.id}
          versionId={version.id}
          versionNumber={version.version_number}
          assignedToMe={asset.assignee_id === viewer.id}
          assigneeName={asset.assignee_id === viewer.id ? null : asset.assignee_name}
          openBlockers={flags.filter((f) => f.severity === "blocker" && f.status === "open").length}
          acceptedBlockers={flags.filter((f) => f.severity === "blocker" && f.status === "accepted").length}
        />
      ) : (
        <StatusNote detail={detail} canResubmit={canResubmit} />
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <section className="h-fit rounded-xl border bg-card lg:sticky lg:top-6">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
            {previous ? (
              <nav className="flex gap-1 rounded-lg bg-muted p-0.5 text-sm" aria-label="Copy view">
                <Link
                  href={versionHref()}
                  aria-current={!showDiff ? "page" : undefined}
                  className={cn("rounded-md px-2.5 py-0.5 font-medium", !showDiff ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}
                >
                  Copy · v{version.version_number}
                </Link>
                <Link
                  href={versionHref("changes")}
                  aria-current={showDiff ? "page" : undefined}
                  className={cn("rounded-md px-2.5 py-0.5 font-medium", showDiff ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}
                >
                  Changes since v{previous.version_number}
                </Link>
              </nav>
            ) : (
              <h2 className="text-sm font-semibold">Copy · v{version.version_number}</h2>
            )}
            {showDiff && stats ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                <span className="text-emerald-700">+{stats.added}</span> / <span className="text-red-700">−{stats.removed}</span> words
              </span>
            ) : located.length ? (
              <span className="text-xs text-muted-foreground">Click a highlight to see its flag</span>
            ) : null}
          </header>
          <div className="max-h-[70vh] overflow-y-auto p-4">
            {showDiff && diff ? <VersionDiff parts={diff} /> : <HighlightedCopy body={version.body} spans={spans} />}
          </div>
        </section>

        <section className="space-y-5" aria-label="Flags">
          {flags.length === 0 ? (
            <EmptyState>The pre-screen found no issues in this version.</EmptyState>
          ) : (
            <>
              <FlagGroup title="In the copy" flags={located} detail={detail} canResolve={canDecide} />
              <FlagGroup title="Missing disclosures" flags={missing} detail={detail} canResolve={canDecide} />
            </>
          )}
        </section>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="text-sm font-semibold">Comments</h2>
          <Comments detail={detail} />
          <CommentForm assetId={asset.id} versionId={version.id} />
        </section>
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="text-sm font-semibold">Activity</h2>
          <AuditTimeline events={detail.audit} users={users} />
        </section>
      </div>
    </div>
  );
}

function lastEvent(audit: AuditEvent[], action: string): AuditEvent | undefined {
  return audit.findLast((e) => e.action === action);
}

/** Where the asset stands when there is no decision to make here. */
function StatusNote({ detail, canResubmit }: { detail: AssetDetail; canResubmit: boolean }) {
  const { asset, audit, users } = detail;
  const actor = (e?: AuditEvent) => (e?.actor_id ? users.get(e.actor_id)?.name : undefined) ?? "a reviewer";
  let text: string | null = null;
  let tone = "border-border bg-card";
  if (asset.status === "approved") {
    const e = lastEvent(audit, "approved");
    const v = e?.metadata.version_number;
    text = `Approved${v ? ` v${v}` : ""} by ${actor(e)}${e ? ` · ${formatTimestamp(e.created_at)}` : ""}. Any edit needs a new version and a new review.`;
    tone = "border-emerald-200 bg-emerald-50 text-emerald-900";
  } else if (asset.status === "changes_requested") {
    const e = lastEvent(audit, "changes_requested");
    const when = e ? ` · ${formatTimestamp(e.created_at)}` : "";
    tone = "border-orange-200 bg-orange-50 text-orange-900";
    if (canResubmit) {
      return (
        <div className={cn("flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm", tone)}>
          <span>
            {actor(e)} requested changes{when}. See the comments and accepted flags below.
          </span>
          <Link href={`/assets/${asset.id}/resubmit`} className={buttonVariants({ size: "sm" })}>
            Revise &amp; resubmit
          </Link>
        </div>
      );
    }
    text = `${actor(e)} requested changes${when}. Waiting for ${asset.created_by_name} to resubmit.`;
  } else {
    text = asset.assignee_name ? `In review with ${asset.assignee_name}.` : "Waiting for a reviewer to pick it up.";
  }
  return <p className={cn("rounded-xl border px-4 py-3 text-sm", tone)}>{text}</p>;
}

function AssetFacts({ detail, today }: { detail: AssetDetail; today: string }) {
  const { asset } = detail;
  const facts = [
    PRODUCT_LABEL[asset.product_type],
    CHANNEL_LABEL[asset.channel] + (asset.partner_name ? ` · ${asset.partner_name}` : ""),
    `Submitted by ${asset.created_by_name}`,
    asset.assignee_name ? `Assigned to ${asset.assignee_name}` : "Unassigned",
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      {facts.map((fact) => (
        <span key={fact} className="after:ml-2 after:content-['·']">
          {fact}
        </span>
      ))}
      <span>Launches {formatDate(asset.launch_date)}</span>
      <DueBadge launchDate={asset.launch_date} today={today} status={asset.status} />
    </div>
  );
}

function VersionBar({ detail, isLatest }: { detail: AssetDetail; isLatest: boolean }) {
  const { asset, version, versions, users } = detail;
  const submitter = users.get(version.submitted_by)?.name ?? "Unknown user";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Version</span>
        <nav className="flex gap-1" aria-label="Versions">
          {versions.map((v) => {
            const active = v.id === version.id;
            const latest = v.id === asset.latest_version_id;
            return (
              <Link
                key={v.id}
                href={latest ? `/assets/${asset.id}` : `/assets/${asset.id}?v=${v.version_number}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums transition-colors",
                  active ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
                )}
              >
                v{v.version_number}
                {latest ? " · latest" : ""}
                {v.id === asset.approved_version_id ? " · approved" : ""}
              </Link>
            );
          })}
        </nav>
        <span className="text-muted-foreground">
          Submitted by {submitter} · {formatTimestamp(version.submitted_at)}
        </span>
      </div>
      {version.change_note ? (
        <p className="text-sm">
          <span className="text-muted-foreground">What changed: </span>
          {version.change_note}
        </p>
      ) : null}
      {!isLatest ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          You&apos;re viewing v{version.version_number}, an older version. Decisions apply only to the{" "}
          <Link href={`/assets/${asset.id}`} className="font-medium underline underline-offset-4">
            latest version (v{asset.latest_version_number})
          </Link>
          .
        </p>
      ) : null}
    </div>
  );
}

function FlagGroup({ title, flags, detail, canResolve }: { title: string; flags: Flag[]; detail: AssetDetail; canResolve: boolean }) {
  if (flags.length === 0) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {title} <span className="tabular-nums">({flags.length})</span>
      </h3>
      {flags.map((flag) => (
        <FlagCard
          key={flag.id}
          flag={flag}
          users={detail.users}
          actions={canResolve ? <FlagActions assetId={detail.asset.id} flagId={flag.id} severity={flag.severity} /> : undefined}
        />
      ))}
    </div>
  );
}

function Comments({ detail }: { detail: AssetDetail }) {
  const { comments, versions, users } = detail;
  if (comments.length === 0) return <p className="text-sm text-muted-foreground">No comments yet.</p>;
  const versionNumber = new Map(versions.map((v) => [v.id, v.version_number]));
  return (
    <ul className="space-y-3">
      {comments.map((c) => {
        const author = users.get(c.author_id);
        const v = c.version_id ? versionNumber.get(c.version_id) : undefined;
        return (
          <li key={c.id} className="space-y-1 rounded-lg bg-muted/50 p-3">
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{author?.name ?? "Unknown user"}</span>
              {author ? ` · ${author.title}` : ""} · {formatTimestamp(c.created_at)}
              {v ? ` · on v${v}` : ""}
            </p>
            <p className="text-sm whitespace-pre-wrap">{c.body}</p>
          </li>
        );
      })}
    </ul>
  );
}

export default function AssetPage(props: PageProps<"/assets/[id]">) {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <AssetWorkspace {...props} />
    </Suspense>
  );
}
