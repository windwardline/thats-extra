import { z } from "zod";

/** One line of text: a company, GC or job name. */
export const nameSchema = z
  .string()
  .transform((s) => s.replace(/[\s\p{Cc}]+/gu, " ").trim())
  .pipe(z.string().min(1).max(120));
