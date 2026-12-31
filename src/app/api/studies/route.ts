import { z } from "zod";
import { runReader } from "@/lib/agents";
import { handler, mode, paper, question } from "@/lib/api";

export const maxDuration = 200;
export const POST = handler(
  z.object({ question, mode, yesNo: z.boolean(), papers: z.array(paper).min(1).max(12) }),
  async (b) => ({ studies: await runReader(b.question, b.papers, b.yesNo, b.mode) }),
);
