"use client";

import { Fragment, type Ref } from "react";
import { cn } from "cn";
import type { FlagStatus, Severity } from "@/lib/domain";
import { segmentText, type HighlightSpan } from "@/lib/highlight";
import { showWorkspaceTab } from "./workspace-tabs";

export type CopySpan = HighlightSpan & { severity: Severity; status: FlagStatus };
export type CommentSpan = { id: string; start: number; end: number };

/** Id of the passage being commented on, before the comment exists. */
export const PENDING_COMMENT = "pending";

// Automated checks are an underline; reviewer comments get the highlight.
const FLAG_UNDERLINE: Record<Severity, string> = {
  blocker: "decoration-red-500",
  warning: "decoration-amber-500",
  info: "decoration-sky-400",
};

// Characters that render as nothing. Shown as a visible marker so reviewers can see them.
const HIDDEN = /[​-‏‪-‮⁠-⁤﻿]/g;

/**
 * Renders a piece of the copy. Each run of text carries its position in the
 * body (data-o) so a selection can be mapped back to offsets; the markers for
 * hidden characters are skipped.
 */
function renderText(text: string, offset: number) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(HIDDEN)) {
    const i = match.index;
    if (i > last) parts.push(<span key={`t${last}`} data-o={offset + last}>{text.slice(last, i)}</span>);
    const code = `U+${match[0].codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`;
    parts.push(
      <span key={`h${i}`} data-skip className="mx-px rounded-sm bg-red-600 px-0.5 font-sans text-[10px] text-white select-none" title={`Hidden character ${code}`}>
        {code}
      </span>,
    );
    last = i + match[0].length;
  }
  if (last < text.length) parts.push(<span key={`t${last}`} data-o={offset + last}>{text.slice(last)}</span>);
  return parts;
}

/** A click that ends a text selection is a selection, not a click. */
function selecting() {
  const selection = window.getSelection();
  return selection !== null && !selection.isCollapsed;
}

/** Shows a tab of the side panel, then scrolls to an item in it and shades it briefly. */
function focusItem(tab: string, selector: string) {
  showWorkspaceTab(tab);
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    el.dataset.focused = "true";
    window.setTimeout(() => delete el.dataset.focused, 1600);
  });
}

export const focusFlag = (id: string) => focusItem("checks", `[data-flag-ids~="${CSS.escape(id)}"]`);
export const focusComment = (id: string) => focusItem("comments", `[data-comment-id="${CSS.escape(id)}"]`);

function activate(handler: () => void) {
  return {
    role: "button" as const,
    tabIndex: 0,
    onClick: () => {
      if (!selecting()) handler();
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handler();
      }
    },
  };
}

/**
 * The copy with reviewer comments highlighted and automated flags underlined.
 * Ranges may overlap: a passage with a comment opens the comment, otherwise a
 * flagged passage opens its flag. Dismissed flags keep a faint dotted line.
 */
export function HighlightedCopy({
  body,
  flags,
  comments = [],
  pending = null,
  ref,
}: {
  body: string;
  flags: CopySpan[];
  comments?: CommentSpan[];
  pending?: { start: number; end: number } | null;
  ref?: Ref<HTMLDivElement>;
}) {
  const flagById = new Map(flags.map((f) => [f.id, f]));
  const commentSpans: HighlightSpan[] = [...comments, ...(pending ? [{ id: PENDING_COMMENT, ...pending }] : [])];
  const segments = segmentText(body, [...flags, ...commentSpans]);

  return (
    <div ref={ref} className="text-[15px] leading-7 break-words whitespace-pre-wrap">
      {segments.map((seg) => {
        const text = renderText(seg.text, seg.start);
        const segFlags = seg.spans.map((s) => flagById.get(s.id)).filter((f) => f !== undefined);
        const openFlags = segFlags.filter((f) => f.status !== "dismissed");
        const topFlag = openFlags[0] ?? segFlags[0];
        const segComments = seg.spans.filter((s) => !flagById.has(s.id));
        const isPending = segComments.some((s) => s.id === PENDING_COMMENT);
        const saved = segComments.filter((s) => s.id !== PENDING_COMMENT);
        const underline = topFlag
          ? cn(
              "underline decoration-2 underline-offset-[5px]",
              openFlags.length ? FLAG_UNDERLINE[topFlag.severity] : "decoration-muted-foreground/40 decoration-dotted",
            )
          : null;

        if (saved.length || isPending) {
          return (
            <mark
              key={seg.start}
              data-comment-ids={saved.map((s) => s.id).join(" ")}
              {...(saved.length ? activate(() => focusComment(saved[0].id)) : {})}
              aria-label={saved.length ? "Commented text: open the comment" : undefined}
              className={cn(
                "rounded-[2px] text-inherit outline-none focus-visible:ring-2 focus-visible:ring-ring data-[focused=true]:bg-yellow-300",
                isPending ? "bg-yellow-300" : "cursor-pointer bg-yellow-100 hover:bg-yellow-200",
                underline,
              )}
            >
              {text}
            </mark>
          );
        }
        if (topFlag) {
          return (
            <mark
              key={seg.start}
              {...activate(() => focusFlag(topFlag.id))}
              aria-label={`${topFlag.severity} flag: open details`}
              className={cn("cursor-pointer bg-transparent text-inherit outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring", underline)}
            >
              {text}
            </mark>
          );
        }
        return <Fragment key={seg.start}>{text}</Fragment>;
      })}
    </div>
  );
}

/**
 * Maps a point in the rendered copy (from a DOM selection) to an offset in the
 * body, using the data-o positions on each run of text.
 */
export function offsetInCopy(root: HTMLElement, node: Node, offset: number, bodyLength: number): number {
  if (node.nodeType === Node.TEXT_NODE) {
    const run = node.parentElement?.closest<HTMLElement>("[data-o]");
    if (run && root.contains(run)) return Number(run.dataset.o) + Math.min(offset, node.textContent?.length ?? 0);
  }
  // The point sits between elements: use the first run of text at or after it.
  const point = document.createRange();
  point.setStart(node, offset);
  for (const run of root.querySelectorAll<HTMLElement>("[data-o]")) {
    const first = run.firstChild;
    if (first && point.comparePoint(first, 0) >= 0) return Number(run.dataset.o);
  }
  return bodyLength;
}
