"use client";

import { Fragment } from "react";
import { cn } from "cn";
import type { FlagStatus, Severity } from "@/lib/domain";
import { segmentText, type HighlightSpan } from "@/lib/highlight";

export type CopySpan = HighlightSpan & { status: FlagStatus };

const MARK_STYLE: Record<Severity, string> = {
  blocker: "bg-red-100 decoration-red-500",
  warning: "bg-amber-100 decoration-amber-500",
  info: "bg-sky-100 decoration-sky-500",
};

// Characters that render as nothing. Shown as a visible marker so reviewers can see them.
const HIDDEN = /[​-‏‪-‮⁠-⁤﻿]/g;

function renderText(text: string) {
  const parts = text.split(HIDDEN);
  if (parts.length === 1) return text;
  const hidden = text.match(HIDDEN) ?? [];
  return parts.map((part, i) => (
    <Fragment key={i}>
      {part}
      {i < hidden.length ? (
        <span
          className="mx-px rounded-sm bg-red-600 px-0.5 font-sans text-[10px] text-white"
          title={`Hidden character U+${hidden[i].codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`}
        >
          U+{hidden[i].codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}
        </span>
      ) : null}
    </Fragment>
  ));
}

/** Jumps to a flag card and briefly rings it. */
function focusFlag(id: string) {
  // A card can hold several matches of one rule; it lists all their ids.
  const card = document.querySelector<HTMLElement>(`[data-flag-ids~="${CSS.escape(id)}"]`);
  if (!card) return;
  card.scrollIntoView({ behavior: "smooth", block: "center" });
  card.dataset.focused = "true";
  window.setTimeout(() => delete card.dataset.focused, 1600);
}

/**
 * The copy with flagged text highlighted by severity. Flags may overlap, so
 * each segment takes the color of the strongest flag covering it, and a click
 * jumps to that flag's card. Dismissed flags stay visible but muted.
 */
export function HighlightedCopy({ body, spans }: { body: string; spans: CopySpan[] }) {
  const status = new Map(spans.map((s) => [s.id, s.status]));
  const segments = segmentText(body, spans);

  return (
    <div className="text-sm leading-relaxed break-words whitespace-pre-wrap">
      {segments.map((seg) => {
        const active = seg.spans.filter((s) => status.get(s.id) !== "dismissed");
        const top = active[0] ?? seg.spans[0];
        if (!top) return <Fragment key={seg.start}>{renderText(seg.text)}</Fragment>;
        const dismissed = active.length === 0;
        return (
          <mark
            key={seg.start}
            role="button"
            tabIndex={0}
            aria-label={`${top.severity} flag${seg.spans.length > 1 ? ` (+${seg.spans.length - 1} more)` : ""}: jump to details`}
            onClick={() => focusFlag(top.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                focusFlag(top.id);
              }
            }}
            className={cn(
              "cursor-pointer rounded-[3px] text-inherit underline decoration-2 underline-offset-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ring",
              dismissed ? "bg-transparent decoration-muted-foreground/50 decoration-dotted" : MARK_STYLE[top.severity],
            )}
          >
            {renderText(seg.text)}
          </mark>
        );
      })}
    </div>
  );
}
