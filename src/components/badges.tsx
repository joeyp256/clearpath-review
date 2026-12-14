import { cn } from "cn";
import { dueLabel, dueStatus } from "@/lib/dates";
import type { AssetStatus, Severity } from "@/lib/domain";
import { VERDICT_LABEL, type Verdict } from "@/lib/verdict";

/**
 * Color is reserved for problems: red for blockers, failures and overdue work,
 * amber for warnings and work due soon. Everything else is neutral.
 */
const DOT = {
  red: "bg-red-600",
  amber: "bg-amber-500",
  neutral: "bg-muted-foreground/40",
} as const;

function Dot({ tone }: { tone: keyof typeof DOT }) {
  return <span className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])} aria-hidden />;
}

const label = "inline-flex shrink-0 items-center gap-1.5 text-xs font-medium whitespace-nowrap";

const VERDICT_TONE: Record<Verdict, keyof typeof DOT> = { fail: "red", warning: "amber", pass: "neutral" };

export function VerdictBadge({ verdict, className }: { verdict: Verdict; className?: string }) {
  return (
    <span className={cn(label, className)}>
      <Dot tone={VERDICT_TONE[verdict]} />
      {VERDICT_LABEL[verdict]}
    </span>
  );
}

const SEVERITY_TONE: Record<Severity, keyof typeof DOT> = { blocker: "red", warning: "amber", info: "neutral" };
const SEVERITY_LABEL: Record<Severity, string> = { blocker: "Blocker", warning: "Warning", info: "Info" };

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className={cn(label, severity === "info" && "text-muted-foreground")}>
      <Dot tone={SEVERITY_TONE[severity]} />
      {SEVERITY_LABEL[severity]}
    </span>
  );
}

export const STATUS_LABEL: Record<AssetStatus, string> = {
  submitted: "Submitted",
  in_review: "In review",
  changes_requested: "Changes requested",
  approved: "Approved",
};

export function StatusBadge({ status }: { status: AssetStatus }) {
  return (
    <span className="inline-flex h-5 shrink-0 items-center rounded border px-1.5 text-xs whitespace-nowrap text-muted-foreground">
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Due date, computed from calendar dates only (see lib/dates.ts). Hidden once there's nothing left to do. */
export function DueBadge({ launchDate, today, status }: { launchDate: string; today: string; status: AssetStatus }) {
  if (status === "approved") return null;
  const due = dueStatus(launchDate, today);
  if (due.kind === "later") return null;
  const urgent = due.kind === "overdue" || due.kind === "today";
  return <span className={cn("text-xs font-medium whitespace-nowrap", urgent ? "text-red-700" : "text-amber-700")}>{dueLabel(due)}</span>;
}

export function RegulationChip({ label: text }: { label: string }) {
  return <span className="text-xs text-muted-foreground">{text}</span>;
}
