import { NotificationBell } from "@/components/notification-bell";
import { SiteSidebar } from "@/components/site-sidebar";

/** Every signed-in page: the sidebar plus the page. */
export default function WorkspaceLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteSidebar />
      <main className="relative min-w-0 flex-1 md:pl-56">
        <NotificationBell />
        {children}
      </main>
    </>
  );
}
