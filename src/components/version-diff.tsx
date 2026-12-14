import { cn } from "cn";
import type { DiffPart } from "@/lib/word-diff";

/** Inline word diff: removed words struck through in red, added words in green. */
export function VersionDiff({ parts }: { parts: DiffPart[] }) {
  return (
    <p className="font-mono text-[13px] leading-relaxed break-words whitespace-pre-wrap">
      {parts.map((part, i) =>
        part.type === "same" ? (
          <span key={i}>{part.text}</span>
        ) : (
          <span
            key={i}
            className={cn(
              "rounded-sm px-0.5",
              part.type === "added" ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-900 line-through decoration-red-400",
            )}
          >
            <span className="sr-only">{part.type === "added" ? "[added: " : "[removed: "}</span>
            {part.text}
            <span className="sr-only">]</span>
          </span>
        ),
      )}
    </p>
  );
}
