import { z } from "zod";
import { runChecker, runFollowUp, toEnglish } from "@/lib/agents";
import { handler, paper, question } from "@/lib/api";
import { embed } from "@/lib/embed";
import { AppError } from "@/lib/llm";
import { retrieve } from "@/lib/retrieve";

export const maxDuration = 200;

/** Answers a follow-up from the papers already found: retrieve again, write, check. */
export const POST = handler(
  z.object({ topic: question, question, papers: z.array(paper).min(1).max(40) }),
  async (b) => {
    const english = await toEnglish(b.question);
    const found = await retrieve([{ id: "F", question: english, keywords: english }], b.papers, embed, 5);
    if (!found.passages.length) throw new AppError("These studies do not cover that.", 404);
    const passages = found.passages.map((p, i) => ({ ...p, id: `F${i + 1}` }));
    const claims = await runFollowUp(b.topic, b.question, passages);
    const checks = await runChecker(claims, passages);
    return { question: b.question, claims, checks, passages };
  },
);
