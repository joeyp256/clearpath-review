import "server-only";
import { cookies } from "next/headers";
import { db } from "./db";
import { ROLE_COOKIE, parseRole, type Role } from "./roles";

export type Viewer = { id: string; name: string; title: string; role: Role };

/** The role the UI is shown as. A display setting, not authentication. */
export async function getViewerRole(): Promise<Role> {
  const store = await cookies();
  return parseRole(store.get(ROLE_COOKIE)?.value);
}

/** The seeded user who acts for the current role (the role's first user by name). */
export async function getViewer(): Promise<Viewer> {
  const role = await getViewerRole();
  const { data, error } = await db()
    .from("users")
    .select("id, name, title, role")
    .eq("role", role)
    .order("name")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not load the ${role} user: ${error.message}`);
  if (!data) throw new Error(`No seeded ${role} user. Run \`npm run seed\`.`);
  return data as Viewer;
}
