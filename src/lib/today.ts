import "server-only";
import { io } from "next/cache";
import { COMPANY_TIME_ZONE, todayIn } from "./dates";

/**
 * Today's date in the company time zone, read at request time. `io()` tells
 * Cache Components this depends on the clock, so it is never baked into a
 * prerendered shell.
 */
export async function companyToday(): Promise<string> {
  await io();
  return todayIn(COMPANY_TIME_ZONE);
}
