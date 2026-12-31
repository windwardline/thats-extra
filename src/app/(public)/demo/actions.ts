"use server";

import { getDb } from "@/lib/db/client";
import { draftInputSchema, draftWording, type Draft } from "@/lib/draft";
import { visitorMayDraft } from "@/lib/draft-limits";
import { visitor } from "@/lib/extras/actions-support";

/**
 * Writes the demo's change order. It is the only thing the demo sends, and
 * nothing is stored. Over the limit, or with no database, the template answers.
 */
export async function draftForDemo(input: { request: string; location: string }): Promise<Draft | null> {
  const parsed = draftInputSchema.safeParse({ trade: "electrical", request: input?.request, location: input?.location });
  if (!parsed.success) return null;
  const { ip } = await visitor();
  return draftWording(parsed.data, { allowAi: () => visitorMayDraft(getDb(), ip, new Date()) });
}
