import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import ws from "ws";

let client: SupabaseClient | undefined;

/**
 * Server-only Supabase client using the secret key. The browser never talks to
 * the database: the publishable key has no grants at all (see the lock_down
 * migration).
 */
export function db(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) {
      throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set (see .env.example).");
    }
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      // Realtime is unused, but supabase-js needs a WebSocket on Node < 22.
      realtime: { transport: ws as unknown as typeof WebSocket }, // ws matches the browser API at runtime
    });
  }
  return client;
}
