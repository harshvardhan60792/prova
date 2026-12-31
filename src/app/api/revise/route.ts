import { z } from "zod";
import { runReviser } from "@/lib/agents";
import { claim, handler, passage } from "@/lib/api";

export const maxDuration = 200;
export const POST = handler(
  z.object({
    items: z.array(z.object({ claim, reason: z.string().max(500) })).min(1).max(20),
    passages: z.array(passage).max(12),
  }),
  async (b) => ({ claims: await runReviser(b.items, b.passages) }),
);
