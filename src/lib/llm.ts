import type { z } from "zod";

const URL = "https://api.groq.com/openai/v1/chat/completions";

/**
 * The Checker uses a different model from the Writer, so a model is never
 * marking its own homework. Each model also has its own free limit.
 */
const list = (value: string | undefined, fallback: string[]) => value?.split(",").map((m) => m.trim()).filter(Boolean) ?? fallback;
/** The first model is preferred. The next is used only when the first has reached its free limit. */
export const MODELS = {
  writer: list(process.env.GROQ_WRITER_MODEL, ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"]),
  checker: list(process.env.GROQ_CHECKER_MODEL, ["openai/gpt-oss-20b"]),
  reader: list(process.env.GROQ_READER_MODEL, ["qwen/qwen3.8-27b", "openai/gpt-oss-20b"]),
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

interface Ask<T> {
  system: string;
  user: string;
  schema: z.ZodType<T>;
  maxTokens: number;
}

export async function askJson<T>({ models, ...rest }: Ask<T> & { models: string[] }): Promise<T> {
  let busy: unknown;
  for (const [i, model] of models.entries()) {
    try {
      return await askOne({ ...rest, model }, i < models.length - 1);
    } catch (e) {
      if (!(e instanceof AppError) || e.status !== 429) throw e;
      busy = e;
    }
  }
  throw busy;
}

async function askOne<T>(opts: Ask<T> & { model: string }, hasBackup: boolean): Promise<T> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new AppError("Research is not available yet. The site owner needs to add a Groq API key.", 503);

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
    }).catch((e) => {
      console.error("Groq did not answer", (e as Error).name);
      return null;
    });
    if (!res) continue;

    if (res.status === 429) {
      const seconds = Math.ceil(Number(res.headers.get("retry-after")) || 15);
      if (seconds > (hasBackup ? 20 : 45) || waited + seconds > 90) {
        throw new AppError(seconds > 600 ? "Prova has reached its research limit for today. Example reports are still open on the home page." : "Prova is at capacity. Please try again in a few minutes.", 429, seconds);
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
  throw new AppError("The response could not be completed. Please try again.", 502);
}
