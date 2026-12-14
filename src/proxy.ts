import { NextResponse, type NextRequest } from "next/server";
import { ROLE_COOKIE, ROLE_HOME, parseRole } from "@/lib/roles";

/** Send "/" to the current role's home page. */
export function proxy(request: NextRequest) {
  const role = parseRole(request.cookies.get(ROLE_COOKIE)?.value);
  return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
}

export const config = { matcher: "/" };
