"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BotIcon, LoaderCircleIcon, RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import { retryAiReview } from "@/app/assets/[id]/actions";
import { Button } from "@/components/ui/button";
import type { AiState } from "@/lib/ai-state";

const POLL_MS = 3000;

/**
 * Where the AI review stands for the version on screen. Nothing waits on it:
 * the rule flags are already shown, and a failed or stalled review can be retried.
 */
export function AiReviewStatus({
  assetId,
  versionId,
  state,
  aiFlags,
  canRetry,
}: {
  assetId: string;
  versionId: string;
  state: AiState;
  aiFlags: number;
  canRetry: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  // While the review runs after the submit response, refresh until it lands.
  // The server marks a review older than two minutes as unavailable, which ends the polling.
  useEffect(() => {
    if (state !== "running") return;
    const timer = setInterval(() => router.refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [state, router]);

  if (state === "running" || pending) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
        AI review running… The rule flags below are already final.
      </p>
    );
  }

  if (state === "completed") {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <BotIcon className="size-4" aria-hidden />
        {aiFlags === 0
          ? "AI review found nothing beyond the rules."
          : `AI review added ${aiFlags} advisory ${aiFlags === 1 ? "flag" : "flags"} (marked AI). They can't block approval.`}
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900" role="status">
      <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />
      <span className="flex-1">AI review unavailable — rules check completed. The rule flags below still apply.</span>
      {canRetry ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setError(undefined);
            startTransition(async () => {
              const result = await retryAiReview({ assetId, versionId });
              if (result.error) setError(result.error);
            });
          }}
        >
          <RotateCwIcon aria-hidden />
          Retry AI review
        </Button>
      ) : null}
      {error ? <p className="w-full text-destructive">{error}</p> : null}
    </div>
  );
}
