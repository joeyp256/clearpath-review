import Link from "next/link";
import { Suspense } from "react";
import { FilePlusIcon, FilesIcon, InboxIcon, LayoutDashboardIcon } from "lucide-react";
import { getStatusCounts } from "@/lib/queries";
import { getViewer } from "@/lib/viewer";
import { RoleSwitcher } from "./role-switcher";
import { NavLinks, type NavLink } from "./nav-links";

async function SidebarBody() {
  const viewer = await getViewer();
  let links: NavLink[];
  if (viewer.role === "reviewer") {
    const counts = await getStatusCounts();
    links = [
      { href: "/queue", label: "Review queue", icon: <InboxIcon />, count: counts.submitted + counts.in_review },
      { href: "/dashboard", label: "Dashboard", icon: <LayoutDashboardIcon /> },
    ];
  } else {
    links = [
      { href: "/my-submissions", label: "My submissions", icon: <FilesIcon /> },
      { href: "/submit", label: "New submission", icon: <FilePlusIcon /> },
    ];
  }

  return (
    <>
      <div className="min-w-0 flex-1 overflow-x-auto md:flex-none">
        <NavLinks links={links} />
      </div>
      <div className="hidden space-y-2 border-t pt-3 md:mt-auto md:block">
        <div className="px-1 text-sm leading-tight">
          <div className="font-medium">{viewer.name}</div>
          <div className="text-xs text-muted-foreground">{viewer.title}</div>
        </div>
        <RoleSwitcher role={viewer.role} />
      </div>
      <div className="md:hidden">
        <RoleSwitcher role={viewer.role} />
      </div>
    </>
  );
}

/** Left sidebar on desktop; a top bar on phones. */
export function SiteSidebar() {
  return (
    <aside className="sticky top-0 z-20 flex items-center gap-3 border-b bg-sidebar px-4 py-2 md:fixed md:inset-y-0 md:left-0 md:w-56 md:flex-col md:items-stretch md:gap-4 md:border-r md:border-b-0 md:px-3 md:py-4">
      <Link href="/" className="shrink-0 px-1 text-sm font-semibold tracking-tight md:text-base">
        ClearPath <span className="font-normal text-muted-foreground">Review</span>
      </Link>
      <Suspense fallback={<div className="flex-1" />}>
        <SidebarBody />
      </Suspense>
    </aside>
  );
}
