/**
 * Splits text into segments for highlighting flags and comments. Ranges can
 * overlap ("lowest fixed rate" contains "fixed"), so every segment lists all
 * the ranges that cover it rather than assuming they are separate.
 */
import type { Severity } from "./domain";

/** A flag has a severity; a comment does not. */
export type HighlightSpan = { id: string; start: number; end: number; severity?: Severity };

export type Segment = { text: string; start: number; end: number; spans: HighlightSpan[] };

const SEVERITY_RANK: Record<Severity, number> = { blocker: 3, warning: 2, info: 1 };
const rank = (s: HighlightSpan) => (s.severity ? SEVERITY_RANK[s.severity] : 0);

export function segmentText(text: string, spans: HighlightSpan[]): Segment[] {
  const valid = spans
    .map((s) => ({ ...s, start: Math.max(0, s.start), end: Math.min(text.length, s.end) }))
    .filter((s) => s.start < s.end);

  const cuts = new Set<number>([0, text.length]);
  for (const s of valid) {
    cuts.add(s.start);
    cuts.add(s.end);
  }
  const points = [...cuts].sort((a, b) => a - b);

  const segments: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    if (start === end) continue;
    const covering = valid
      .filter((s) => s.start <= start && s.end >= end)
      .sort((a, b) => rank(b) - rank(a) || a.start - b.start);
    segments.push({ text: text.slice(start, end), start, end, spans: covering });
  }
  return segments;
}

/**
 * Tightens a selected range to the text inside it: no leading or trailing
 * whitespace. Returns null when nothing but whitespace was selected.
 */
export function trimRange(text: string, start: number, end: number): { start: number; end: number } | null {
  let s = Math.max(0, Math.min(start, end));
  let e = Math.min(text.length, Math.max(start, end));
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  return s < e ? { start: s, end: e } : null;
}
