"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ROLE_COOKIE, ROLE_HOME, parseRole } from "@/lib/roles";

export async function setViewerRole(formData: FormData) {
  const role = parseRole(String(formData.get("role") ?? ""));
  const store = await cookies();
  store.set(ROLE_COOKIE, role, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect(ROLE_HOME[role]);
}
