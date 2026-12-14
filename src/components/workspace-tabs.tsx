"use client";

import { useEffect, useState } from "react";
import { cn } from "cn";

export type WorkspaceTab = { key: string; label: string; count?: number; content: React.ReactNode };

const SHOW_TAB_EVENT = "workspace:show-tab";

/** Switches the side panel to a tab, e.g. when a highlight in the copy is clicked. */
export function showWorkspaceTab(key: string) {
  window.dispatchEvent(new CustomEvent(SHOW_TAB_EVENT, { detail: key }));
}

/** The right-hand panel of the asset workspace: Comments | Checks | Activity. */
export function WorkspaceTabs({ tabs }: { tabs: WorkspaceTab[] }) {
  const [active, setActive] = useState(tabs[0].key);

  useEffect(() => {
    const show = (e: Event) => setActive((e as CustomEvent<string>).detail);
    window.addEventListener(SHOW_TAB_EVENT, show);
    return () => window.removeEventListener(SHOW_TAB_EVENT, show);
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="tablist" aria-label="Review panel" className="sticky top-0 z-10 flex shrink-0 gap-4 border-b bg-background px-4">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            role="tab"
            id={`tab-${tab.key}`}
            aria-selected={tab.key === active}
            aria-controls={`panel-${tab.key}`}
            onClick={() => setActive(tab.key)}
            className={cn(
              "-mb-px border-b-2 py-2.5 text-sm transition-colors",
              tab.key === active ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
            {tab.count ? <span className="ml-1.5 tabular-nums text-muted-foreground">{tab.count}</span> : null}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.key} role="tabpanel" id={`panel-${tab.key}`} aria-labelledby={`tab-${tab.key}`} hidden={tab.key !== active}>
          {tab.content}
        </div>
      ))}
    </div>
  );
}
