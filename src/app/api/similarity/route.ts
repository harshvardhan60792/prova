import { z } from "zod";
import { handler } from "@/lib/api";
import { cosine, embed } from "@/lib/embed";

const text = z.string().trim().min(1, "Write something in every box.").max(300);
export const POST = handler(z.object({ query: text, others: z.array(text).min(1).max(5) }), async (b) => {
  const [q, ...rest] = await embed([b.query, ...b.others]);
  return { scores: rest.map((v) => cosine(q, v)) };
});
