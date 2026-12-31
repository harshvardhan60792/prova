import type { Paper } from "./types";

export const ENOUGH = 3;

/**
 * Which papers go forward after screening. Off-topic papers are dropped, and
 * neighbouring ones only fill in when there is little on the exact subject.
 */
export function shortlisted(papers: Paper[], useful: string[], close: string[]): Paper[] {
  const own = (p: Paper) => p.source === "Your PDF";
  const good = papers.filter((p) => own(p) || useful.includes(p.id));
  if (good.length >= ENOUGH) return good;
  const near = papers.filter((p) => !own(p) && close.includes(p.id)).slice(0, 8 - good.length);
  return papers.filter((p) => good.includes(p) || near.includes(p));
}
