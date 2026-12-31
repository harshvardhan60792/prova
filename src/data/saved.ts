import type { Report } from "@/lib/types";
import reports from "./saved.json";

/** Real reports made by the app (see scripts/evaluate.ts), kept for demos. */
export const saved = reports as unknown as Report[];
