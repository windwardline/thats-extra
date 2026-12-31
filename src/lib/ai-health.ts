import { groqBaseUrl, groqModel } from "@/lib/draft";

export type AiHealth = {
  status: 200 | 503;
  json: {
    status: "ok" | "degraded";
    model: string;
    reason?: "key_missing" | "key_rejected" | "model_unavailable" | "provider_error" | "provider_unreachable";
  };
};

/**
 * Whether /api/generate can reach its model. The handler hides a dead model
 * behind the sample generator by design, so this is what reports one. It looks
 * the model up rather than generating, which costs no tokens.
 */
export async function checkAiHealth(
  deps: { apiKey?: string; model?: string; fetchFn?: typeof fetch } = {},
): Promise<AiHealth> {
  const apiKey = deps.apiKey ?? process.env.GROQ_API_KEY;
  const model = deps.model ?? groqModel();
  const degraded = (reason: AiHealth["json"]["reason"]): AiHealth => ({
    status: 503,
    json: { status: "degraded", model, reason },
  });
  if (!apiKey) return degraded("key_missing");

  try {
    const res = await (deps.fetchFn ?? fetch)(`${groqBaseUrl()}/models/${model}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (res.ok) return { status: 200, json: { status: "ok", model } };
    console.error(`ai-health: Groq answered ${res.status} for ${model}`);
    if (res.status === 404) return degraded("model_unavailable");
    if (res.status === 401 || res.status === 403) return degraded("key_rejected");
    return degraded("provider_error");
  } catch (err) {
    console.error("ai-health: Groq unreachable:", err);
    return degraded("provider_unreachable");
  }
}
