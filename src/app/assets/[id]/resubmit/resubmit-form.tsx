"use client";

import { useActionState, useState } from "react";
import { cn } from "cn";
import { useLiveRules } from "@/components/live-check";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_BODY, type Channel, type ProductType } from "@/lib/domain";
import type { PriorFlag } from "@/lib/resubmit-check";
import { resubmitAsset, type ResubmitState } from "./actions";
import { ResubmitCheck } from "./resubmit-check";

export function ResubmitForm({
  assetId,
  nextVersion,
  initialBody,
  product,
  channel,
  prior,
}: {
  assetId: string;
  nextVersion: number;
  initialBody: string;
  product: ProductType;
  channel: Channel;
  prior: PriorFlag[];
}) {
  const [state, formAction, pending] = useActionState<ResubmitState, FormData>(resubmitAsset, {});
  const [body, setBody] = useState(initialBody);
  const [note, setNote] = useState("");
  const { flags, stale } = useLiveRules(body, product, channel);
  const errors = state.fieldErrors ?? {};
  const unchanged = body === initialBody;

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <input type="hidden" name="assetId" value={assetId} />
      <div className="space-y-5 rounded-xl border bg-card p-5">
        <div className="space-y-1.5">
          <Label htmlFor="body">Copy for v{nextVersion}</Label>
          <Textarea
            id="body"
            name="body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={MAX_BODY}
            rows={14}
            aria-invalid={errors.body ? true : undefined}
            aria-describedby={errors.body ? "body-error" : undefined}
            className="min-h-72 font-mono text-[13px] leading-relaxed"
          />
          <div className="flex justify-between gap-3 text-xs">
            {errors.body ? (
              <p id="body-error" className="text-destructive">
                {errors.body}
              </p>
            ) : (
              <span className="text-muted-foreground">{unchanged ? "Edit the copy above to address the feedback." : "Edited."}</span>
            )}
            <span className={cn("tabular-nums", body.length > MAX_BODY * 0.9 ? "text-amber-700" : "text-muted-foreground")}>
              {body.length.toLocaleString()} / {MAX_BODY.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="change_note">What did you change?</Label>
          <Input
            id="change_note"
            name="change_note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="Added the APR and NMLS ID, removed “lowest”."
            aria-invalid={errors.change_note ? true : undefined}
            aria-describedby={errors.change_note ? "change_note-error" : undefined}
          />
          {errors.change_note ? (
            <p id="change_note-error" className="text-xs text-destructive">
              {errors.change_note}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">The reviewer sees this next to a highlighted diff of your edits.</p>
          )}
        </div>

        {state.error ? (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {state.error}
          </p>
        ) : null}

        <div className="flex justify-end">
          <Button type="submit" disabled={pending || unchanged || !note.trim()}>
            {pending ? "Resubmitting…" : `Resubmit as v${nextVersion}`}
          </Button>
        </div>
      </div>

      <ResubmitCheck flags={flags} stale={stale} prior={prior} previousVersion={nextVersion - 1} />
    </form>
  );
}
