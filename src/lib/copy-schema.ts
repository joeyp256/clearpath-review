import { z } from "zod";
import { MAX_BODY } from "./domain";

/**
 * Submitted copy. Browsers send textarea line breaks as CRLF; store LF so flag
 * offsets match what the marketer saw.
 */
export const CopyBody = z
  .string()
  .transform((s) => s.replace(/\r\n?/g, "\n"))
  .pipe(
    z
      .string()
      .refine((s) => s.trim().length > 0, "Paste the copy to review.")
      .refine((s) => s.length <= MAX_BODY, `Copy is limited to ${MAX_BODY.toLocaleString()} characters.`),
  );
