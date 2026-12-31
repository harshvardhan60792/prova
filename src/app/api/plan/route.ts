import { z } from "zod";
import { runPlanner } from "@/lib/agents";
import { handler, question } from "@/lib/api";

export const maxDuration = 120;
export const POST = handler(z.object({ question }), async (b) => ({ plan: await runPlanner(b.question) }));
