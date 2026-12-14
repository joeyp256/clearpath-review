import Link from "next/link";
import { Suspense } from "react";
import { FilePlusIcon, FilesIcon, InboxIcon, LayoutDashboardIcon, LogOutIcon } from "lucide-react";
import { signOut } from "@/app/actions";
import { getOpenCount } from "@/lib/queries";
import { getViewer } from "@/lib/viewer";
import { NavLinks, type NavLink } from "./nav-links";

async function SidebarBody() {
  const viewer = await getViewer();
  let links: NavLink[];
  if (viewer.role === "reviewer") {
    // The lead watches everything waiting on compliance; an analyst, their own work.
    const open = await getOpenCount(viewer.isLead ? undefined : viewer.id);
    links = [{ href: "/queue", label: "Review queue", icon: <InboxIcon />, count: open }];
    if (viewer.isLead) links.push({ href: "/dashboard", label: "Dashboard", icon: <LayoutDashboardIcon /> });
  } else {
    links = [
      { href: "/submissions", label: "Submissions", icon: <FilesIcon /> },
      { href: "/submit", label: "New submission", icon: <FilePlusIcon /> },
    ];
  }

  return (
    <>
      <div className="min-w-0 flex-1 overflow-x-auto md:flex-none">
        <NavLinks links={links} />
      </div>
      <div className="flex shrink-0 items-center gap-2 md:mt-auto md:border-t md:pt-3">
        <div className="hidden min-w-0 flex-1 px-1 text-sm leading-tight md:block">
          <div className="truncate font-medium">{viewer.name}</div>
          <div className="truncate text-xs text-muted-foreground">{viewer.title}</div>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
            title={`Signed in as ${viewer.email}`}
          >
            <LogOutIcon className="size-3.5" aria-hidden />
            Switch user
          </button>
        </form>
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
