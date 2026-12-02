import Anthropic from "@anthropic-ai/sdk";
import type { AiRequest } from "../shared/api/handler.ts";

export const MODEL = "claude-opus-5-5";

export function aiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

/** Ett anrop med strukturerat JSON-svar. Används för AI-förslag på krav och på bedömningsmodellen. */
export async function generateJson(req: AiRequest): Promise<unknown> {
  const client = new Anthropic();
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: { type: "json_schema", schema: req.schema as Record<string, unknown> } },
    system: req.system,
    messages: [{ role: "user", content: req.prompt }],
  });

  if (response.stop_reason === "refusal") throw new Error("AI-tjänsten avböjde förfrågan.");
  if (response.stop_reason === "max_tokens") throw new Error("AI-svaret blev för långt och avbröts. Försök igen.");
  const text = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  return JSON.parse(text);
}
