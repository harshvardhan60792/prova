import type { z } from "zod";

const URL = "https://api.groq.com/openai/v1/chat/completions";

/**
 * The Checker uses a different model from the Writer, so a model is never
 * marking its own homework. Each model also has its own free limit.
 */
export const MODELS = {
  writer: process.env.GROQ_WRITER_MODEL || "openai/gpt-oss-120b",
  checker: process.env.GROQ_CHECKER_MODEL || "openai/gpt-oss-20b",
};

export class AppError extends Error {
  constructor(message: string, readonly status = 500, readonly retryAfter?: number) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function parseJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  return JSON.parse(text.slice(start, end + 1));
}

export async function askJson<T>(opts: {
  model: string;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  maxTokens: number;
}): Promise<T> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new AppError("The server has no Groq key yet. Saved reports still work.", 503);

  let waited = 0;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: opts.model,
        temperature: 0.2,
        max_completion_tokens: opts.maxTokens,
        response_format: { type: "json_object" },
        ...(opts.model.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (res.status === 429) {
      const seconds = Math.ceil(Number(res.headers.get("retry-after")) || 15);
      if (seconds > 45 || waited + seconds > 90) {
        throw new AppError("The free AI limit is used up for now. Try again later, or open a saved report.", 429, seconds);
      }
      waited += seconds;
      await sleep(seconds * 1000);
      continue;
    }
    if (res.status === 401) throw new AppError("The Groq key was rejected. Check GROQ_API_KEY.", 503);
    // 400 here is usually Groq rejecting malformed JSON from the model: worth another go.
    if (!res.ok) {
      console.error("Groq", res.status, (await res.text()).slice(0, 400));
      continue;
    }

    const data = await res.json();
    try {
      return opts.schema.parse(parseJson(data.choices?.[0]?.message?.content ?? ""));
    } catch {
      console.error("Unusable model output, attempt", attempt + 1);
    }
  }
  throw new AppError("The AI gave an answer we could not use. Try again.", 502);
}
