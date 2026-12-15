"use client";

import Link from "next/link";
import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { BellIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Notification } from "@/lib/notifications";

export type MenuItem = Notification & { ago: string };

const ONE_YEAR = 60 * 60 * 24 * 365;

/** The bell, its unread count, and the list that opens from it. */
export function NotificationMenu({ items, cookieName, emptyText }: { items: MenuItem[]; cookieName: string; emptyText: string }) {
  const [open, setOpen] = useState(false);
  // Newest notification time the viewer has opened the menu on, in this tab.
  // The cookie carries it to the next page load.
  const [seenUpTo, setSeenUpTo] = useState<string | null>(null);
  const unread = items.filter((i) => i.unread && (!seenUpTo || i.createdAt > seenUpTo)).length;

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next && items.length > 0) {
      // Use the newest notification's own time, not this browser's clock, so a
      // skewed clock can't hide notifications that arrive later.
      const newest = items[0].createdAt;
      document.cookie = `${cookieName}=${encodeURIComponent(newest)}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
      setSeenUpTo(newest);
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-[popup-open]:bg-muted data-[popup-open]:text-foreground"
      >
        <BellIcon className="size-4" aria-hidden />
        {unread ? (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-medium tabular-nums text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} className="isolate z-50">
          <Popover.Popup className="w-[min(380px,calc(100vw-2rem))] origin-(--transform-origin) rounded-lg border bg-popover text-popover-foreground shadow-lg outline-none data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0">
            <Popover.Title className="border-b px-4 py-2.5 text-sm font-medium">Notifications</Popover.Title>
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">{emptyText}</p>
            ) : (
              <ul className="max-h-[min(420px,70vh)] divide-y overflow-y-auto">
                {items.map((item) => {
                  const isNew = item.unread;
                  return (
                    <li key={item.id}>
                      <Link
                        href={`/assets/${item.assetId}`}
                        onClick={() => setOpen(false)}
                        className={cn("flex gap-3 px-4 py-3 text-sm hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none", isNew && "bg-muted/30")}
                      >
                        <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", isNew ? "bg-red-600" : "bg-transparent")} aria-hidden />
                        <span className="min-w-0 flex-1 space-y-0.5">
                          <span className="block leading-snug">
                            <span className="font-medium">{item.actorName}</span> {item.verb}{" "}
                            <span className="font-medium">{item.assetTitle}</span>
                            {item.suffix ? ` ${item.suffix}` : null}
                            {isNew ? <span className="sr-only"> (new)</span> : null}
                          </span>
                          {item.detail ? <span className="block truncate text-muted-foreground">{item.detail}</span> : null}
                          <span className="block text-xs text-muted-foreground">{item.ago}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Shown while the notifications load. */
export function NotificationBellPlaceholder() {
  return (
    <span className="flex size-8 items-center justify-center text-muted-foreground/50" aria-hidden>
      <BellIcon className="size-4" />
    </span>
  );
}
