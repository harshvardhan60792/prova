import { z } from "zod";
import { runScreen } from "@/lib/agents";
import { handler, paper, question } from "@/lib/api";

export const maxDuration = 60;
export const POST = handler(z.object({ question, papers: z.array(paper).min(1).max(72) }), (b) => runScreen(b.question, b.papers));
