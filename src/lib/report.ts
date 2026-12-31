import type { Check, Claim, Draft, FollowUp, Paper, Passage } from "./types";

export const allClaims = (draft: Draft | null): Claim[] => (draft ? [draft.answer, ...draft.sections.flatMap((s) => s.claims)] : []);

interface Parts { draft: Draft; checks: Record<string, Check>; passages: Passage[]; followUps: FollowUp[]; papers: Paper[] }

/** Numbers the papers in the order the report uses them. Papers behind removed claims are left out. */
export function numberPapers({ draft, checks, passages, followUps }: Omit<Parts, "papers">): Map<string, number> {
  const map = new Map<string, number>();
  const add = (claims: Claim[], from: Passage[], verdict: (id: string) => string | undefined) => {
    for (const c of claims) {
      if (verdict(c.id) === "unsupported") continue;
      for (const id of c.passageIds) {
        const p = from.find((x) => x.id === id);
        if (p && !map.has(p.paperId)) map.set(p.paperId, map.size + 1);
      }
    }
  };
  add(allClaims(draft), passages, (id) => checks[id]?.verdict);
  for (const f of followUps) add(f.claims, f.passages, (id) => f.checks.find((k) => k.claimId === id)?.verdict);
  return map;
}

export function citedPapers(r: Parts): Paper[] {
  return [...numberPapers(r).keys()].flatMap((id) => r.papers.find((p) => p.id === id) ?? []);
}
