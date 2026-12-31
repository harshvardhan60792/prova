import { z } from "zod";
import { runWriter } from "@/lib/agents";
import { handler, mode, paper, passage, plan, question } from "@/lib/api";

export const maxDuration = 200;
export const POST = handler(
  z.object({ question, mode, plan, papers: z.array(paper).max(72), passages: z.array(passage).min(1).max(12) }),
  (b) => runWriter(b.question, b.plan, b.papers, b.passages, b.mode),
);
