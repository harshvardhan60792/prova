import { z } from "zod";
import { handler, paper, plan } from "@/lib/api";
import { embed } from "@/lib/embed";
import { retrieve } from "@/lib/retrieve";

export const maxDuration = 60;
export const POST = handler(z.object({ plan, papers: z.array(paper).max(40) }), (b) =>
  retrieve(b.plan, b.papers, embed),
);
