/**
 * Word-level diff between two versions of copy, for the reviewer's
 * "Changes since vN" view. Tokens are words and the whitespace between them,
 * compared with a longest-common-subsequence table. Copy is capped at 5,000
 * characters (about 2,000 tokens a side), so the table stays small.
 */

export type DiffPart = { type: "same" | "added" | "removed"; text: string };

function tokenize(text: string): string[] {
  return text.split(/(\s+)/).filter((t) => t.length > 0);
}

export function wordDiff(before: string, after: string): DiffPart[] {
  const a = tokenize(before);
  const b = tokenize(after);

  // Trim the shared start and end first: most revisions touch a few lines.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  const n = midA.length;
  const m = midB.length;
  // lcs[i][j] = length of the LCS of midA[i:] and midB[j:]
  const lcs = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = midA[i] === midB[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const parts: DiffPart[] = [];
  const push = (type: DiffPart["type"], text: string) => {
    const last = parts.at(-1);
    if (last?.type === type) last.text += text;
    else parts.push({ type, text });
  };

  a.slice(0, start).forEach((t) => push("same", t));
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (midA[i] === midB[j]) {
      push("same", midA[i++]);
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      push("removed", midA[i++]);
    } else {
      push("added", midB[j++]);
    }
  }
  while (i < n) push("removed", midA[i++]);
  while (j < m) push("added", midB[j++]);
  a.slice(endA).forEach((t) => push("same", t));

  return readable(parts);
}

/** A short run of shared words, with no line break, sitting between two edits. */
function isFiller(text: string): boolean {
  return !text.includes("\n") && text.trim().split(/\s+/).filter(Boolean).length <= 2 && text.trim().length <= 12;
}

/**
 * Raw word diffs of a rewritten sentence interleave tiny matches ("the", "of")
 * with the edits, which is hard to read. Fold short shared runs between edits
 * into the edit, and show each edit as all removed text, then all added text.
 * Both versions can still be rebuilt exactly from the result.
 */
function readable(parts: DiffPart[]): DiffPart[] {
  const out: DiffPart[] = [];
  let removed = "";
  let added = "";
  const emit = (type: DiffPart["type"], text: string) => {
    const last = out.at(-1);
    if (last?.type === type) last.text += text;
    else out.push({ type, text });
  };
  const flush = () => {
    if (removed) emit("removed", removed);
    if (added) emit("added", added);
    removed = added = "";
  };
  parts.forEach((part, k) => {
    if (part.type === "removed") removed += part.text;
    else if (part.type === "added") added += part.text;
    else if ((removed || added) && k < parts.length - 1 && isFiller(part.text)) {
      removed += part.text;
      added += part.text;
    } else {
      flush();
      emit("same", part.text);
    }
  });
  flush();
  return out;
}

/** Counts of changed words, for a one-line summary. Whitespace doesn't count. */
export function diffStats(parts: DiffPart[]): { added: number; removed: number } {
  const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
  let added = 0;
  let removed = 0;
  for (const p of parts) {
    if (p.type === "added") added += words(p.text);
    if (p.type === "removed") removed += words(p.text);
  }
  return { added, removed };
}
