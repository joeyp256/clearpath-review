import { Suspense } from "react";
import { WorkspaceSkeleton } from "@/components/skeletons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, CheckCircle2Icon, TextCursorInputIcon } from "lucide-react";
import { cn } from "cn";
import { AiReviewStatus } from "@/components/ai-review-status";
import { AuditTimeline } from "@/components/audit-timeline";
import { DueBadge, StatusBadge } from "@/components/badges";
import { FlagCard } from "@/components/flag-card";
import { groupFlags } from "@/lib/flag-groups";
import type { CommentSpan, CopySpan } from "@/components/highlighted-copy";
import { RiskSummary } from "@/components/risk-summary";
import { WorkspaceTabs } from "@/components/workspace-tabs";
import { VersionDiff } from "@/components/version-diff";
import { buttonVariants } from "@/components/ui/button";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { companyToday } from "@/lib/today";
import { CHANNEL_LABEL, PRODUCT_LABEL } from "@/lib/domain";
import { getAssetDetail, type AssetDetail, type AuditEvent, type Comment, type Flag } from "@/lib/queries";
import { homeFor } from "@/lib/roles";
import { aiReviewState } from "@/lib/ai-state";
import { getViewer } from "@/lib/viewer";
import { diffStats, wordDiff } from "@/lib/word-diff";
import { CommentableCopy, QuoteButton } from "./commentable-copy";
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

  const issues = groupFlags(flags).length;
  // Comments on a passage of the version on screen, in reading order.
  const onCopy = detail.comments
    .filter((c) => c.version_id === version.id && c.quote !== null)
    .sort((a, b) => a.start_offset! - b.start_offset!);
  const commentSpans: CommentSpan[] = onCopy.map((c) => ({ id: c.id, start: c.start_offset!, end: c.end_offset! }));
  const reviewerNotes = onCopy.filter((c) => users.get(c.author_id)?.role === "reviewer").length;
  const copyToolbar = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <VersionPicker detail={detail} />
      {previous ? (
        <nav className="flex gap-3 text-sm" aria-label="Copy view">
          <Link
            href={versionHref()}
            aria-current={!showDiff ? "page" : undefined}
            className={cn(!showDiff ? "font-medium" : "text-muted-foreground hover:text-foreground")}
          >
            Copy
          </Link>
          <Link
            href={versionHref("changes")}
            aria-current={showDiff ? "page" : undefined}
            className={cn(showDiff ? "font-medium" : "text-muted-foreground hover:text-foreground")}
          >
            Changes since v{previous.version_number}
            {stats ? (
              <span className="ml-1.5 text-xs tabular-nums">
                <span className="text-emerald-700">+{stats.added}</span> <span className="text-red-700">−{stats.removed}</span>
              </span>
            ) : null}
          </Link>
        </nav>
      ) : null}
    </div>
  );

  return (
    // On large screens the workspace fills the window and each pane scrolls on its own.
    <div className="flex flex-col lg:h-dvh">
      <header className="shrink-0 space-y-3 border-b py-4 pr-14 pl-4 md:pr-16 md:pl-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
          <div className="min-w-0 flex-1 space-y-1">
            <Link href={homeFor(role)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <ArrowLeftIcon className="size-3" aria-hidden />
              {role === "reviewer" ? "Review queue" : "Submissions"}
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{asset.title}</h1>
              <StatusBadge status={asset.status} />
            </div>
            <AssetFacts detail={detail} today={today} />
          </div>
          {canDecide ? (
            <DecisionPanel
              assetId={asset.id}
              versionId={version.id}
              versionNumber={version.version_number}
              assignedToMe={asset.assignee_id === viewer.id}
              assigneeName={asset.assignee_id === viewer.id ? null : asset.assignee_name}
              openBlockers={countIssues(flags, "open")}
              acceptedBlockers={countIssues(flags, "accepted")}
              copyComments={reviewerNotes}
              assign={
                viewer.isLead
                  ? { assigneeId: asset.assignee_id, reviewers: [...users.values()].filter((u) => u.role === "reviewer") }
                  : undefined
              }
            />
          ) : (
            <StatusNote detail={detail} canResubmit={canResubmit} />
          )}
        </div>
        <RiskSummary flags={flags} />
        {query.submitted === "1" || query.resubmitted === "1" ? (
          <p className="flex items-center gap-2 text-sm">
            <CheckCircle2Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            {query.submitted === "1" ? "Submitted for review." : `Resubmitted as v${asset.latest_version_number}.`}
          </p>
        ) : null}
        {!isLatest ? (
          <p className="text-sm">
            <span className="mr-2 inline-block size-1.5 rounded-full bg-amber-500 align-middle" aria-hidden />
            You&apos;re viewing v{version.version_number}, an older version. Decisions apply only to the{" "}
            <Link href={`/assets/${asset.id}`} className="font-medium underline underline-offset-4">
              latest version (v{asset.latest_version_number})
            </Link>
            .
          </p>
        ) : null}
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
        <section className="min-h-0 overflow-y-auto" aria-label="Copy">
          <div className="sticky top-0 z-10 border-b bg-background/95 px-4 py-2 backdrop-blur md:px-8">{copyToolbar}</div>
          <div className="max-w-3xl space-y-6 px-4 py-6 md:px-8 md:py-8">
            {showDiff && diff ? (
              <VersionDiff parts={diff} />
            ) : (
              <CommentableCopy assetId={asset.id} versionId={version.id} body={version.body} flags={spans} comments={commentSpans} />
            )}
            <p className="border-t pt-3 text-xs text-muted-foreground">
              v{version.version_number} submitted by {users.get(version.submitted_by)?.name ?? "Unknown user"},{" "}
              {formatTimestamp(version.submitted_at)}
              {version.change_note ? <span className="mt-1 block text-sm text-foreground">What changed: {version.change_note}</span> : null}
            </p>
          </div>
        </section>

        <aside className="flex min-h-0 flex-col overflow-y-auto border-t lg:border-t-0 lg:border-l" aria-label="Review panel">
          <WorkspaceTabs
            tabs={[
              {
                key: "comments",
                label: "Comments",
                count: detail.comments.length,
                content: <CommentsPanel detail={detail} onCopy={onCopy} canSelect={!showDiff} />,
              },
              {
                key: "checks",
                label: "Checks",
                count: issues,
                content: (
                  <>
                    <div className="border-b px-4 py-3">
                      <AiReviewStatus
                        assetId={asset.id}
                        versionId={version.id}
                        state={aiState}
                        aiFlags={groupFlags(flags.filter((f) => f.source === "llm")).length}
                        canRetry={isLatest}
                      />
                    </div>
                    {flags.length === 0 ? (
                      <p className="px-4 py-6 text-sm text-muted-foreground">The rules found no issues in this version.</p>
                    ) : (
                      <>
                        <FlagGroup title="In the copy" flags={located} detail={detail} canResolve={canDecide} />
                        <FlagGroup title="Missing disclosures" flags={missing} detail={detail} canResolve={canDecide} />
                      </>
                    )}
                  </>
                ),
              },
              {
                key: "activity",
                label: "Activity",
                content: (
                  <div className="px-4 py-4">
                    <AuditTimeline events={detail.audit} users={users} />
                  </div>
                ),
              },
            ]}
          />
        </aside>
      </div>
    </div>
  );
}

/** Blocker issues (rules, not matches) with this status. */
function countIssues(flags: Flag[], status: Flag["status"]): number {
  return new Set(flags.filter((f) => f.severity === "blocker" && f.status === status).map((f) => f.rule_id)).size;
}

function lastEvent(audit: AuditEvent[], action: string): AuditEvent | undefined {
  return audit.findLast((e) => e.action === action);
}

/** Where the asset stands when there is no decision to make here. */
function StatusNote({ detail, canResubmit }: { detail: AssetDetail; canResubmit: boolean }) {
  const { asset, audit, users } = detail;
  const actor = (e?: AuditEvent) => (e?.actor_id ? users.get(e.actor_id)?.name : undefined) ?? "a reviewer";
  let text: string;
  if (asset.status === "approved") {
    const e = lastEvent(audit, "approved");
    const v = e?.metadata.version_number;
    text = `Approved${v ? ` v${v}` : ""} by ${actor(e)}${e ? `, ${formatTimestamp(e.created_at)}` : ""}.`;
  } else if (asset.status === "changes_requested") {
    const e = lastEvent(audit, "changes_requested");
    const when = e ? `, ${formatTimestamp(e.created_at)}` : "";
    text = canResubmit
      ? `${actor(e)} requested changes${when}.`
      : `${actor(e)} requested changes${when}. Waiting on ${asset.created_by_name}.`;
  } else {
    text = asset.assignee_name ? `In review with ${asset.assignee_name}.` : "Not assigned yet.";
  }
  return (
    <div className="flex shrink-0 flex-col items-start gap-2 text-sm lg:max-w-sm lg:items-end">
      <p className="text-muted-foreground lg:text-right">{text}</p>
      {canResubmit ? (
        <Link href={`/assets/${asset.id}/resubmit`} className={buttonVariants({ size: "sm" })}>
          Revise &amp; resubmit
        </Link>
      ) : null}
    </div>
  );
}

function AssetFacts({ detail, today }: { detail: AssetDetail; today: string }) {
  const { asset } = detail;
  const facts: [string, string][] = [
    ["Product", PRODUCT_LABEL[asset.product_type]],
    ["Channel", CHANNEL_LABEL[asset.channel]],
    ...(asset.partner_name ? ([["Partner", asset.partner_name]] as [string, string][]) : []),
    ["Submitter", asset.created_by_name],
    ["Reviewer", asset.assignee_name ?? "Unassigned"],
  ];
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-sm">
      {facts.map(([term, value]) => (
        <div key={term} className="flex gap-1.5">
          <dt className="text-muted-foreground">{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      <div className="flex items-center gap-1.5">
        <dt className="text-muted-foreground">Launch</dt>
        <dd className="flex items-center gap-2">
          {formatDate(asset.launch_date)}
          <DueBadge launchDate={asset.launch_date} today={today} status={asset.status} />
        </dd>
      </div>
    </dl>
  );
}

function VersionPicker({ detail }: { detail: AssetDetail }) {
  const { asset, version, versions } = detail;
  return (
    <nav className="flex items-center gap-1 text-sm" aria-label="Versions">
      {versions.map((v) => {
        const active = v.id === version.id;
        const latest = v.id === asset.latest_version_id;
        return (
          <Link
            key={v.id}
            href={latest ? `/assets/${asset.id}` : `/assets/${asset.id}?v=${v.version_number}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded px-2 py-0.5 tabular-nums transition-colors",
              active ? "bg-background font-medium shadow-xs ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
            )}
          >
            v{v.version_number}
            {v.id === asset.approved_version_id ? " · approved" : ""}
          </Link>
        );
      })}
    </nav>
  );
}

function FlagGroup({ title, flags, detail, canResolve }: { title: string; flags: Flag[]; detail: AssetDetail; canResolve: boolean }) {
  if (flags.length === 0) return null;
  const groups = groupFlags(flags);
  return (
    <section>
      <h3 className="border-b bg-muted/40 px-4 py-1.5 text-xs font-medium text-muted-foreground">
        {title} <span className="ml-1 tabular-nums">{groups.length}</span>
      </h3>
      <div className="divide-y border-b">
        {groups.map((group) => (
          <FlagCard
            key={group[0].id}
            flags={group}
            users={detail.users}
            actions={
              canResolve ? (
                <FlagActions assetId={detail.asset.id} flagIds={group.map((f) => f.id)} severity={group[0].severity} />
              ) : undefined
            }
          />
        ))}
      </div>
    </section>
  );
}

/** Comments on passages of this version first (in reading order), then the general thread. */
function CommentsPanel({ detail, onCopy, canSelect }: { detail: AssetDetail; onCopy: Comment[]; canSelect: boolean }) {
  const { asset, version, comments } = detail;
  const onCopyIds = new Set(onCopy.map((c) => c.id));
  const thread = comments.filter((c) => !onCopyIds.has(c.id));
  return (
    <div>
      {canSelect ? (
        <p className="flex items-center gap-2 border-b px-4 py-3 text-sm text-muted-foreground">
          <TextCursorInputIcon className="size-4 shrink-0" aria-hidden />
          Select text in the copy to comment on it.
        </p>
      ) : null}
      {onCopy.length ? (
        <section>
          <h3 className="border-b bg-muted/40 px-4 py-1.5 text-xs font-medium text-muted-foreground">
            On the copy <span className="ml-1 tabular-nums">{onCopy.length}</span>
          </h3>
          <ul className="divide-y border-b">
            {onCopy.map((c) => (
              <CommentItem key={c.id} comment={c} detail={detail} />
            ))}
          </ul>
        </section>
      ) : null}
      <section>
        <h3 className="border-b bg-muted/40 px-4 py-1.5 text-xs font-medium text-muted-foreground">
          Discussion <span className="ml-1 tabular-nums">{thread.length || ""}</span>
        </h3>
        {thread.length ? (
          <ul className="divide-y border-b">
            {thread.map((c) => (
              <CommentItem key={c.id} comment={c} detail={detail} />
            ))}
          </ul>
        ) : null}
        <div className="px-4 py-3">
          <CommentForm assetId={asset.id} versionId={version.id} />
        </div>
      </section>
    </div>
  );
}

function CommentItem({ comment: c, detail }: { comment: Comment; detail: AssetDetail }) {
  const author = detail.users.get(c.author_id);
  const v = c.version_id ? detail.versions.find((x) => x.id === c.version_id)?.version_number : undefined;
  const otherVersion = c.version_id !== detail.version.id;
  return (
    <li data-comment-id={c.id} className="scroll-mt-16 space-y-1.5 px-4 py-3 transition-colors data-[focused=true]:bg-muted">
      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{author?.name ?? "Unknown user"}</span>
        {author ? ` · ${author.title}` : ""} · {formatTimestamp(c.created_at)}
        {v && otherVersion ? ` · on v${v}` : ""}
      </p>
      {c.quote ? (
        otherVersion ? (
          <p className="line-clamp-3 border-l-2 border-yellow-400/60 pl-2 text-sm text-muted-foreground">{c.quote}</p>
        ) : (
          <QuoteButton commentId={c.id} quote={c.quote} />
        )
      ) : null}
      <p className="text-sm whitespace-pre-wrap">{c.body}</p>
    </li>
  );
}

export default function AssetPage(props: PageProps<"/assets/[id]">) {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <AssetWorkspace {...props} />
    </Suspense>
  );
}
