"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircleIcon, RotateCwIcon } from "lucide-react";
import { retryAiReview } from "@/app/(workspace)/assets/[id]/actions";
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
        AI review running…
      </p>
    );
  }

  if (state === "completed") {
    return (
      <p className="text-sm text-muted-foreground">
        {aiFlags === 0
          ? "AI review: no additional findings."
          : `AI review: ${aiFlags} advisory ${aiFlags === 1 ? "flag" : "flags"}.`}
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm" role="status">
      <span className="flex items-center gap-2">
        <span className="size-2 rounded-full bg-amber-500" aria-hidden />
        AI review unavailable. Rule checks still apply.
      </span>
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
