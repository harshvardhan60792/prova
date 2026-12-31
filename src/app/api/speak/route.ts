import { z } from "zod";
import { handler } from "@/lib/api";
import { AppError } from "@/lib/llm";

export const maxDuration = 30;

/** Turns one sentence into natural speech. If this is unavailable, the player uses the visitor's own device voice. */
export const POST = handler(z.object({ text: z.string().trim().min(1).max(200), voice: z.enum(["hannah", "austin"]) }), async ({ text, voice }) => {
  const res = await fetch("https://api.groq.com/openai/v1/audio/speech", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY ?? ""}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "canopylabs/orpheus-v1-english", voice, input: text, response_format: "wav" }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!res?.ok) {
    if (res) console.error("Speech", res.status, (await res.text()).slice(0, 200));
    throw new AppError("The natural voice is not available right now.", 503);
  }
  return new Response(res.body, { headers: { "Content-Type": "audio/wav", "Cache-Control": "private, max-age=86400" } });
});
