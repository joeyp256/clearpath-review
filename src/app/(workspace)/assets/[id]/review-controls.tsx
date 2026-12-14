"use client";

import { useId, useState, useTransition } from "react";
import { CheckIcon, MessageSquareWarningIcon, UserPlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Severity } from "@/lib/domain";
import { addComment, approveAsset, assignAsset, assignToMe, requestChanges, resolveFlag, type ActionResult } from "./actions";

export function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const perform = (action: () => Promise<ActionResult>, onSuccess?: () => void) => {
    setError(undefined);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else onSuccess?.();
    });
  };
  return { pending, error, perform };
}

export function ErrorText({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );
}

function count(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function approvalHint(versionNumber: number, open: number, accepted: number): string {
  if (accepted > 0) {
    return `${count(accepted, "confirmed blocker")} ${accepted === 1 ? "needs" : "need"} a copy change, so this can't be approved. Use Request changes.`;
  }
  if (open > 0) {
    return `To approve, dismiss ${open === 1 ? "the open blocker" : `the ${open} open blockers`} with a written reason, or request changes.`;
  }
  return `Approval applies to v${versionNumber} exactly as shown.`;
}

/** Assign, approve or request changes on the latest version. */
export function DecisionPanel({
  assetId,
  versionId,
  versionNumber,
  assignedToMe,
  assigneeName,
  openBlockers,
  acceptedBlockers,
  copyComments,
  assign,
}: {
  assetId: string;
  versionId: string;
  versionNumber: number;
  assignedToMe: boolean;
  assigneeName: string | null;
  openBlockers: number;
  acceptedBlockers: number;
  /** Reviewer comments on passages of this version, sent along with the request. */
  copyComments: number;
  /** For the compliance lead: assign the asset to any reviewer. */
  assign?: { assigneeId: string | null; reviewers: { id: string; name: string }[] };
}) {
  const { pending, error, perform } = useAction();
  const [requesting, setRequesting] = useState(false);
  const [comment, setComment] = useState("");
  const commentId = useId();
  const reasonId = useId();
  const canApprove = openBlockers === 0 && acceptedBlockers === 0;

  return (
    <section className="flex shrink-0 flex-col items-start gap-1.5 lg:max-w-xl lg:items-end" aria-label="Decision">
      <div className="flex flex-wrap items-center gap-2">
        {assign ? (
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
            Reviewer
            <AssignMenu assetId={assetId} assigneeId={assign.assigneeId} reviewers={assign.reviewers} />
          </span>
        ) : !assignedToMe ? (
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => perform(() => assignToMe(assetId))}>
            <UserPlusIcon aria-hidden />
            {assigneeName ? `Take over from ${assigneeName}` : "Assign to me"}
          </Button>
        ) : null}
        <Button variant="outline" size="sm" disabled={pending || requesting} onClick={() => setRequesting(true)}>
          <MessageSquareWarningIcon aria-hidden />
          Request changes
        </Button>
        <Button size="sm" disabled={pending || !canApprove} aria-describedby={reasonId} onClick={() => perform(() => approveAsset({ assetId, versionId }))}>
          <CheckIcon aria-hidden />
          Approve v{versionNumber}
        </Button>
      </div>
      <p id={reasonId} className="text-xs text-muted-foreground lg:text-right">
        {approvalHint(versionNumber, openBlockers, acceptedBlockers)}
      </p>

      {requesting ? (
        <div className="w-full space-y-2 pt-1 lg:w-96">
          <Label htmlFor={commentId}>What needs to change?</Label>
          <Textarea
            id={commentId}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder={
              copyComments
                ? copyComments === 1
                  ? "Summarize for the marketer. Your comment on the copy goes with it."
                  : `Summarize for the marketer. Your ${copyComments} comments on the copy go with it.`
                : "This goes to the marketer and stays in the comment thread."
            }
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={pending} onClick={() => setRequesting(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || !comment.trim()}
              onClick={() =>
                perform(
                  () => requestChanges({ assetId, versionId, comment }),
                  () => {
                    setRequesting(false);
                    setComment("");
                  },
                )
              }
            >
              {pending ? "Sending…" : "Send back to marketer"}
            </Button>
          </div>
        </div>
      ) : null}
      <ErrorText error={error} />
    </section>
  );
}

/** Confirm (a real problem that needs a copy change) or dismiss one open flag. Stored as "accepted". */
export function FlagActions({ assetId, flagIds, severity }: { assetId: string; flagIds: string[]; severity: Severity }) {
  const { pending, error, perform } = useAction();
  const [dismissing, setDismissing] = useState(false);
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const needsReason = severity === "blocker";

  if (dismissing) {
    return (
      <div className="space-y-2 pt-1">
        <Label htmlFor={reasonId} className="text-xs">
          Why is this OK? {needsReason ? "(required for blockers)" : "(optional)"}
        </Label>
        <Textarea
          id={reasonId}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder="e.g. The APR is in the linked disclosure, checked on Dec 14."
          autoFocus
          className="text-sm"
        />
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setDismissing(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={pending || (needsReason && !reason.trim())}
            onClick={() => perform(() => resolveFlag({ assetId, flagIds, decision: "dismissed", note: reason }))}
          >
            {pending ? "Saving…" : "Dismiss flag"}
          </Button>
        </div>
        <ErrorText error={error} />
      </div>
    );
  }

  return (
    <div className="space-y-1.5 pt-1">
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => perform(() => resolveFlag({ assetId, flagIds, decision: "accepted", note: "" }))}
        >
          Confirm issue
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setDismissing(true)}>
          Dismiss
        </Button>
      </div>
      <ErrorText error={error} />
    </div>
  );
}

export function CommentForm({ assetId, versionId }: { assetId: string; versionId: string }) {
  const { pending, error, perform } = useAction();
  const [body, setBody] = useState("");
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="sr-only">
        Add a comment
      </Label>
      <Textarea id={id} value={body} onChange={(e) => setBody(e.target.value)} rows={2} maxLength={2000} placeholder="Comment on the whole asset" />
      <div className="flex justify-end">
        <Button size="sm" disabled={pending || !body.trim()} onClick={() => perform(() => addComment({ assetId, versionId, body }), () => setBody(""))}>
          {pending ? "Posting…" : "Post comment"}
        </Button>
      </div>
      <ErrorText error={error} />
    </div>
  );
}

/**
 * The compliance lead's assignment menu: pick who reviews an asset.
 * Used on queue rows and in the review page header.
 */
export function AssignMenu({
  assetId,
  assigneeId,
  reviewers,
  className,
}: {
  assetId: string;
  assigneeId: string | null;
  reviewers: { id: string; name: string }[];
  className?: string;
}) {
  const { pending, error, perform } = useAction();
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="sr-only">
        Assign to
      </label>
      <select
        id={id}
        value={assigneeId ?? ""}
        disabled={pending}
        onChange={(e) => {
          if (e.target.value) perform(() => assignAsset({ assetId, assigneeId: e.target.value }));
        }}
        className="h-7 max-w-40 rounded-md border border-input bg-background px-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {assigneeId ? null : <option value="">Unassigned</option>}
        {reviewers.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      <ErrorText error={error} />
    </div>
  );
}
