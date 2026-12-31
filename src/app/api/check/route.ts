import { z } from "zod";
import { runChecker } from "@/lib/agents";
import { claim, handler, passage } from "@/lib/api";

export const maxDuration = 200;
export const POST = handler(
  z.object({ claims: z.array(claim).min(1).max(15), passages: z.array(passage).max(12) }),
  async (b) => ({ checks: await runChecker(b.claims, b.passages) }),
);
