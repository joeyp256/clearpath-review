import "server-only";
import { cookies } from "next/headers";
import { ROLE_COOKIE, parseRole, type Role } from "./roles";

/** The role the UI is shown as. A display setting, not authentication. */
export async function getViewerRole(): Promise<Role> {
  const store = await cookies();
  return parseRole(store.get(ROLE_COOKIE)?.value);
}
