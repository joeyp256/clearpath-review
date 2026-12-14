import { CheckCircle2Icon, CircleAlertIcon, TriangleAlertIcon } from "lucide-react";
import { cn } from "cn";
import { dueLabel, dueStatus } from "@/lib/dates";
import type { AssetStatus, Severity } from "@/lib/domain";
import { VERDICT_LABEL, type Verdict } from "@/lib/verdict";

const pill = "inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap";

const VERDICT_STYLE: Record<Verdict, string> = {
  fail: "bg-red-50 text-red-700 ring-1 ring-red-200 ring-inset",
  warning: "bg-amber-50 text-amber-800 ring-1 ring-amber-200 ring-inset",
  pass: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 ring-inset",
};

const VERDICT_ICON: Record<Verdict, typeof CheckCircle2Icon> = {
  fail: CircleAlertIcon,
  warning: TriangleAlertIcon,
  pass: CheckCircle2Icon,
};

export function VerdictBadge({ verdict, className }: { verdict: Verdict; className?: string }) {
  const Icon = VERDICT_ICON[verdict];
  return (
    <span className={cn(pill, VERDICT_STYLE[verdict], className)}>
      <Icon className="size-3" aria-hidden />
      {VERDICT_LABEL[verdict]}
    </span>
  );
}

const SEVERITY_STYLE: Record<Severity, string> = {
  blocker: "bg-red-600 text-white",
  warning: "bg-amber-400 text-amber-950",
  info: "bg-sky-100 text-sky-800",
};

const SEVERITY_LABEL: Record<Severity, string> = { blocker: "Blocker", warning: "Warning", info: "Info" };

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <span className={cn(pill, "h-[18px] uppercase tracking-wide text-[10px]", SEVERITY_STYLE[severity])}>{SEVERITY_LABEL[severity]}</span>;
}

const STATUS_STYLE: Record<AssetStatus, string> = {
  submitted: "bg-sky-50 text-sky-700 ring-1 ring-sky-200 ring-inset",
  in_review: "bg-violet-50 text-violet-700 ring-1 ring-violet-200 ring-inset",
  changes_requested: "bg-orange-50 text-orange-700 ring-1 ring-orange-200 ring-inset",
  approved: "bg-emerald-600 text-white",
};

export const STATUS_LABEL: Record<AssetStatus, string> = {
  submitted: "Submitted",
  in_review: "In review",
  changes_requested: "Changes requested",
  approved: "Approved",
};

export function StatusBadge({ status }: { status: AssetStatus }) {
  return <span className={cn(pill, STATUS_STYLE[status])}>{STATUS_LABEL[status]}</span>;
}

/** Due-date badge, computed from calendar dates only (see lib/dates.ts). Hidden once there's nothing left to do. */
export function DueBadge({ launchDate, today, status }: { launchDate: string; today: string; status: AssetStatus }) {
  if (status === "approved") return null;
  const due = dueStatus(launchDate, today);
  if (due.kind === "later") return null;
  const urgent = due.kind === "overdue" || due.kind === "today";
  return (
    <span className={cn(pill, urgent ? "bg-red-50 text-red-700 ring-1 ring-red-200 ring-inset" : "bg-amber-50 text-amber-800 ring-1 ring-amber-200 ring-inset")}>
      {dueLabel(due)}
    </span>
  );
}

export function RegulationChip({ label }: { label: string }) {
  return (
    <span className="inline-flex h-5 items-center rounded-md border bg-background px-1.5 font-mono text-[11px] text-muted-foreground">
      {label}
    </span>
  );
}
