import { z } from "zod";
import { AppError } from "./llm";

/* Limits on what a visitor can send, so nobody can use our key as a free chatbot. */
export const question = z.string().trim().min(3, "Write a little more than that.").max(300, "Keep it under 300 characters.");
export const subQuestion = z.object({ id: z.string().max(8), question: z.string().max(300), keywords: z.string().max(120) });
export const mode = z.enum(["ask", "claim"]).default("ask");
export const plan = z.array(subQuestion).min(1).max(3);
export const paper = z.object({
  id: z.string().max(80),
  title: z.string().max(600),
  authors: z.array(z.string().max(200)).max(5000),
  year: z.string().max(4),
  url: z.string().max(300),
  abstract: z.string().max(60_000),
  source: z.enum(["arXiv", "Europe PMC", "Your PDF"]),
  journal: z.string().max(300).optional(),
  doi: z.string().max(200).optional(),
  kind: z.enum(["Meta-analysis", "Systematic review", "Guideline", "Clinical trial", "Review", "Preprint"]).optional(),
  citations: z.number().optional(),
  free: z.string().max(400).optional(),
});
export const passage = z.object({
  id: z.string().max(8),
  paperId: z.string().max(80),
  text: z.string().max(4000),
  subQuestionId: z.string().max(8),
  similarity: z.number(),
  keywordRank: z.number().nullable(),
});
export const claim = z.object({
  id: z.string().max(8),
  text: z.string().max(600),
  passageIds: z.array(z.string().max(8)).max(12),
});

/* A light per-visitor limit. It lives in one server's memory, so it slows abuse rather than stopping it. */
const hits = new Map<string, number[]>();
function tooMany(ip: string, limit = 120, windowMs = 10 * 60_000): boolean {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > limit;
}

export function handler<S extends z.ZodType>(schema: S, run: (body: z.infer<S>) => Promise<unknown>) {
  return async (req: Request) => {
    try {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
      if (tooMany(ip)) throw new AppError("You have reached the request limit. Please try again in ten minutes.", 429);
      const parsed = schema.safeParse(await req.json().catch(() => null));
      if (!parsed.success) throw new AppError(parsed.error.issues[0]?.message ?? "Bad request.", 400);
      const out = await run(parsed.data);
      return out instanceof Response ? out : Response.json(out);
    } catch (e) {
      if (e instanceof AppError) {
        return Response.json({ error: e.message, retryAfter: e.retryAfter }, { status: e.status });
      }
      console.error(e);
      return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
    }
  };
}
