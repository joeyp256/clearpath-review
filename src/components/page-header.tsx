import Link from "next/link";
/** The padded, centered column every page uses except the asset workspace, which fills the screen. */
export function PageShell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-8">{children}</div>;
}

export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
    </div>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="py-12 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

/** Underlined tabs for whose work a list shows (Mine / Team). Links, so the choice is in the URL. */
export function ScopeTabs({ label, tabs }: { label: string; tabs: { href: string; label: string; count?: number; active: boolean }[] }) {
  return (
    <nav className="flex gap-5 border-b text-sm" aria-label={label}>
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={
            t.active
              ? "-mb-px border-b-2 border-foreground pb-2 font-medium"
              : "-mb-px border-b-2 border-transparent pb-2 text-muted-foreground hover:text-foreground"
          }
        >
          {t.label}
          {t.count !== undefined ? <span className="ml-1.5 tabular-nums text-muted-foreground">{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
