/**
 * Resets the demo database to a known state.
 *
 *   npm run seed
 *
 * Users only for now; seed assets are added with the rules engine (build step 3),
 * which generates every flag so none are hand-written.
 */
import { createClient } from "@supabase/supabase-js";
import ws from "ws";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local");
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { persistSession: false },
  realtime: { transport: ws as unknown as typeof WebSocket }, // unused, but required on Node < 22
});

export const SEED_USERS = [
  { name: "Shaggy Rogers", title: "Growth Marketing", role: "marketer" },
  { name: "Fred Jones", title: "Mystery Machine Media (affiliate)", role: "marketer" },
  { name: "Scooby-Doo", title: "Compliance Lead", role: "reviewer" },
  { name: "Velma Dinkley", title: "Compliance Analyst", role: "reviewer" },
] as const;

async function main() {
  const reset = await supabase.rpc("reset_demo_data");
  if (reset.error) throw reset.error;

  const users = await supabase.from("users").insert(SEED_USERS).select("id, name, role");
  if (users.error) throw users.error;

  console.log(`Seeded ${users.data.length} users:`);
  for (const u of users.data) console.log(`  ${u.role.padEnd(9)} ${u.name}`);
}

main().catch((err) => {
  console.error("Seed failed:", err.message ?? err);
  process.exit(1);
});
