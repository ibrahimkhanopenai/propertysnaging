import "server-only";
import { AI_INSTRUCTIONS } from "./prompts";

/**
 * Client rule: the name of the AI provider and model must not be public. This repository is public,
 * so both live only in the server's .env (AI_API_URL, AI_API_KEY, AI_MODEL). Don't write them here,
 * in the docs or in error messages.
 */
type AiResult = { ok: true; text: string } | { ok: false; limitReached: boolean };

type AiBody = {
  status?: string;
  output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
  error?: { code?: string; message?: string };
  incomplete_details?: { reason?: string };
};

/** Sends one prompt and tries once more if the service is busy. Both tries end before `deadline` (epoch ms). */
export async function askAi(prompt: string, deadline: number): Promise<AiResult> {
  const { AI_API_URL: url, AI_API_KEY: key, AI_MODEL: model } = process.env;
  if (!url || !key || !model) {
    console.error("[ai-report] AI_API_URL, AI_API_KEY or AI_MODEL is missing in .env");
    return { ok: false, limitReached: false };
  }

  let limitReached = false;
  for (let attempt = 1; attempt <= 2; attempt++) {
    let status = 0;
    let body: AiBody = {};
    let failure = "";
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, instructions: AI_INSTRUCTIONS, input: prompt, reasoning: { effort: "low" }, max_output_tokens: 8000, store: false }),
        signal: AbortSignal.timeout(Math.max(1000, deadline - Date.now())),
        cache: "no-store",
      });
      status = res.status;
      body = (await res.json()) as AiBody;
    } catch (e) {
      failure = e instanceof Error ? e.message : "request failed";
    }

    const text = (body.output ?? [])
      .flatMap((item) => item.content ?? [])
      .map((part) => (part.type === "output_text" ? (part.text ?? "") : ""))
      .join("")
      .trim();
    if (status === 200 && body.status === "completed" && text) return { ok: true, text };

    console.error(`[ai-report] AI request failed: HTTP ${status} ${body.error?.message ?? body.incomplete_details?.reason ?? (failure || "no answer text")}`);
    limitReached = status === 429;
    // insufficient_quota = the credit is used up, so trying again cannot help
    const busy = status === 0 || status >= 500 || (status === 429 && body.error?.code !== "insufficient_quota");
    if (!busy || deadline - Date.now() < 20_000) break;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return { ok: false, limitReached };
}
