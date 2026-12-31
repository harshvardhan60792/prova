import { z } from "zod";
import { handler, plan } from "@/lib/api";
import { searchPapers } from "@/lib/papers";

export const maxDuration = 60;
export const POST = handler(z.object({ plan }), (b) => searchPapers(b.plan));
