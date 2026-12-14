import { cn } from "cn";

/** Grey placeholder blocks shown while a page's data loads. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-muted", className)} />;
}

function Loading({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-label={label}>
      {children}
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function TableSkeleton({ rows = 5, label = "Loading" }: { rows?: number; label?: string }) {
  return (
    <Loading label={label}>
      <div className="border-t">
        <div className="border-b px-4 py-3">
          <Skeleton className="h-4 w-1/3" />
        </div>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-6 border-b px-4 py-4 last:border-0">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3 w-1/4" />
            </div>
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-5 w-24" />
            <Skeleton className="hidden h-5 w-24 sm:block" />
          </div>
        ))}
      </div>
    </Loading>
  );
}

export function WorkspaceSkeleton() {
  return (
    <Loading label="Loading the asset">
      <div className="flex flex-col lg:h-dvh">
        <div className="space-y-3 border-b px-4 py-4 md:px-6">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-6 w-2/5" />
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-4 w-1/4" />
        </div>
        <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
          <div className="bg-muted/40 px-4 py-6 md:px-6">
            <Skeleton className="mx-auto h-72 max-w-2xl bg-muted-foreground/10" />
          </div>
          <div className="space-y-4 border-l px-4 py-4">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        </div>
      </div>
    </Loading>
  );
}

export function FormSkeleton() {
  return (
    <Loading label="Loading the form">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Skeleton className="h-[28rem]" />
        <Skeleton className="h-48" />
      </div>
    </Loading>
  );
}
