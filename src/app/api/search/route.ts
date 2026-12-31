import { z } from "zod";
import { handler, plan } from "@/lib/api";
import { searchPapers } from "@/lib/papers";

export const maxDuration = 60;
export const POST = handler(z.object({ plan, recent: z.boolean().default(false), strong: z.boolean().default(false), topic: z.string().max(80).default("") }), (b) =>
  searchPapers(b.plan, b.recent ? new Date().getFullYear() - 5 : undefined, b.strong, b.topic),
);
