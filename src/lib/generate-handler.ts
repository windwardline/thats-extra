import { fieldReportSchema, type GenerateResponse } from "@/lib/schema";
import { generateSamplePackage } from "@/lib/generator";
import { generateWithGroq } from "@/lib/groq";

export type GenerateResult = {
  status: number;
  json: GenerateResponse | { error: string };
};

/**
 * Framework-free request handler for /api/generate. Validates the body,
 * tries Groq when a key is configured and the caller is within its limit, and
 * falls back to the deterministic sample generator otherwise — the demo never
 * 500s. The endpoint is public, so it sends nothing anywhere else: a report
 * carries an email address that any visitor can choose.
 */
export async function handleGenerate(
  body: unknown,
  deps: { generate?: typeof generateWithGroq; allowLive?: () => boolean } = {},
): Promise<GenerateResult> {
  const parsed = fieldReportSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const field = first.path.join(".") || "request body";
    return {
      status: 400,
      json: { error: `Invalid field report: ${field} — ${first.message}` },
    };
  }

  const report = parsed.data;
  const generate = deps.generate ?? generateWithGroq;
  let limited = false;

  if (process.env.GROQ_API_KEY) {
    limited = !(deps.allowLive?.() ?? true);
    if (!limited) {
      try {
        return { status: 200, json: { source: "groq", pkg: await generate(report), limited } };
      } catch (err) {
        console.warn("generate: falling back to sample:", err);
      }
    }
  }

  return { status: 200, json: { source: "sample", pkg: generateSamplePackage(report), limited } };
}
