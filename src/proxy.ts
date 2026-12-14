import { NextResponse, type NextRequest } from "next/server";
import { HOMES, HOME_COOKIE, USER_COOKIE } from "@/lib/roles";

/** Sends anyone not signed in to /login, and "/" to the signed-in person's home page. */
export function proxy(request: NextRequest) {
  if (!request.cookies.get(USER_COOKIE)?.value) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (request.nextUrl.pathname === "/") {
    const home = HOMES.find((h) => h === request.cookies.get(HOME_COOKIE)?.value) ?? "/login";
    return NextResponse.redirect(new URL(home, request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!login|_next/|favicon\\.ico).*)"] };
