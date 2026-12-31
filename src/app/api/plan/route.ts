import { z } from "zod";
import { runPlanner } from "@/lib/agents";
import { handler, mode, question } from "@/lib/api";

export const maxDuration = 120;
export const POST = handler(z.object({ question, mode, tried: z.array(z.string().max(120)).max(5).default([]) }), (b) => runPlanner(b.question, b.mode, b.tried));
