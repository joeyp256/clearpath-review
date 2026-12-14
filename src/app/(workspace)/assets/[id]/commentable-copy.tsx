"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MessageSquarePlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { HighlightedCopy, focusComment, offsetInCopy, type CommentSpan, type CopySpan } from "@/components/highlighted-copy";
import { trimRange } from "@/lib/highlight";
import { addComment } from "./actions";
import { ErrorText, useAction } from "./review-controls";

type Selected = { start: number; end: number; top: number; left: number };

const PANEL_WIDTH = 320;

/**
 * The copy, where selecting text offers "Comment" and opens a comment box
 * under the selection. The passage stays highlighted while the box is open.
 */
export function CommentableCopy({
  assetId,
  versionId,
  body,
  flags,
  comments,
}: {
  assetId: string;
  versionId: string;
  body: string;
  flags: CopySpan[];
  comments: CommentSpan[];
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [composing, setComposing] = useState(false);
  const [text, setText] = useState("");
  const { pending, error, perform } = useAction();
  const inputId = useId();

  const close = () => {
    setSelected(null);
    setComposing(false);
    setText("");
  };

  // Reads the current selection; offers a comment if it lies inside the copy.
  const readSelection = () => {
    if (composing) return;
    const selection = window.getSelection();
    const root = copy.current;
    const box = wrapper.current;
    if (!selection || selection.isCollapsed || selection.rangeCount === 0 || !root || !box) {
      setSelected(null);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
      setSelected(null);
      return;
    }
    const start = offsetInCopy(root, range.startContainer, range.startOffset, body.length);
    const end = offsetInCopy(root, range.endContainer, range.endOffset, body.length);
    const trimmed = trimRange(body, start, end);
    if (!trimmed) {
      setSelected(null);
      return;
    }
    // Place the button under the end of the selection, inside the copy column.
    const rects = range.getClientRects();
    const last = rects[rects.length - 1] ?? range.getBoundingClientRect();
    const outer = box.getBoundingClientRect();
    const left = Math.max(0, Math.min(last.right - outer.left - 40, outer.width - PANEL_WIDTH));
    setSelected({ ...trimmed, top: last.bottom - outer.top + 6, left });
  };

  useEffect(() => {
    if (!composing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [composing]);

  const startComment = () => {
    window.getSelection()?.removeAllRanges();
    setComposing(true);
  };

  const submit = () => {
    if (!selected) return;
    perform(
      () => addComment({ assetId, versionId, body: text, anchor: { start: selected.start, end: selected.end } }),
      close,
    );
  };

  return (
    <div ref={wrapper} className="relative" onMouseUp={readSelection} onKeyUp={readSelection} onTouchEnd={readSelection}>
      <HighlightedCopy ref={copy} body={body} flags={flags} comments={comments} pending={composing && selected ? selected : null} />

      {selected && !composing ? (
        <Button
          size="sm"
          className="absolute z-20 shadow-md"
          style={{ top: selected.top, left: selected.left }}
          // Keep the text selected while the button is pressed.
          onMouseDown={(e) => e.preventDefault()}
          onClick={startComment}
        >
          <MessageSquarePlusIcon aria-hidden />
          Comment
        </Button>
      ) : null}

      {selected && composing ? (
        <div
          role="dialog"
          aria-label="Comment on the selected text"
          className="absolute z-20 space-y-2 rounded-md border bg-background p-3 shadow-lg"
          style={{ top: selected.top, left: selected.left, width: PANEL_WIDTH }}
        >
          <label htmlFor={inputId} className="sr-only">
            Comment on “{body.slice(selected.start, selected.end)}”
          </label>
          <Textarea
            id={inputId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && text.trim()) submit();
            }}
            rows={3}
            maxLength={2000}
            placeholder="What should change here?"
            autoFocus
          />
          <ErrorText error={error} />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">⌘↵ to post</span>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" disabled={pending} onClick={close}>
                Cancel
              </Button>
              <Button size="sm" disabled={pending || !text.trim()} onClick={submit}>
                {pending ? "Posting…" : "Comment"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** A comment's quoted passage; clicking it finds the passage in the copy. */
export function QuoteButton({ commentId, quote }: { commentId: string; quote: string }) {
  const find = () => {
    const mark = document.querySelector<HTMLElement>(`[data-comment-ids~="${CSS.escape(commentId)}"]`);
    if (!mark) return;
    mark.scrollIntoView({ behavior: "smooth", block: "center" });
    mark.dataset.focused = "true";
    window.setTimeout(() => delete mark.dataset.focused, 1600);
    focusComment(commentId);
  };
  return (
    <button
      type="button"
      onClick={find}
      className="line-clamp-3 w-full border-l-2 border-yellow-400 pl-2 text-left text-sm text-muted-foreground hover:text-foreground"
    >
      {quote}
    </button>
  );
}
