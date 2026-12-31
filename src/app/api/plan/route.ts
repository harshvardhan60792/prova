import { z } from "zod";
import { runPlanner } from "@/lib/agents";
import { handler, mode, question } from "@/lib/api";

export const maxDuration = 120;
export const POST = handler(z.object({ question, mode }), async (b) => ({ plan: await runPlanner(b.question, b.mode) }));
