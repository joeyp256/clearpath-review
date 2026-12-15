import { Suspense } from "react";
import { cookies } from "next/headers";
import { parseSeen, seenCookieName, timeAgo } from "@/lib/notifications";
import { getNotifications } from "@/lib/queries";
import { getViewer } from "@/lib/viewer";
import { NotificationBellPlaceholder, NotificationMenu } from "./notification-menu";

async function Bell() {
  const viewer = await getViewer();
  const cookieName = seenCookieName(viewer.id);
  const lastSeen = parseSeen((await cookies()).get(cookieName)?.value);
  const now = new Date(); // after cookies(), so it's read per request
  const items = await getNotifications(viewer, lastSeen, now);
  return (
    <NotificationMenu
      items={items.map((i) => ({ ...i, ago: timeAgo(i.createdAt, now) }))}
      cookieName={cookieName}
      emptyText={
        viewer.role === "marketer"
          ? "Reviews and comments on your submissions show up here."
          : "New assignments, resubmissions and comments show up here."
      }
    />
  );
}

/** The bell in the top-right corner of every signed-in page. */
export function NotificationBell() {
  return (
    <div className="absolute top-6 right-4 z-30 md:top-8 md:right-6">
      <Suspense fallback={<NotificationBellPlaceholder />}>
        <Bell />
      </Suspense>
    </div>
  );
}
