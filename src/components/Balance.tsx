import type { Mode, Paper, Study } from "@/lib/types";

const STRONG = new Set(["Meta-analysis", "Systematic review", "Guideline", "Clinical trial"]);

/** Where the studies stand on a yes-or-no question. One sheet is one study. */
export default function Balance({ studies, papers, mode, cite }: { studies: Study[]; papers: Paper[]; mode: Mode; cite: Map<string, number> }) {
  const voting = studies.filter((s) => s.stance !== "unclear" && cite.has(s.paperId));
  if (voting.length < 2) return null;
  const strong = (id: string) => STRONG.has(papers.find((p) => p.id === id)?.kind ?? "");
  const groups = [["yes", mode === "claim" ? "For" : "Yes"], ["mixed", "Mixed"], ["no", mode === "claim" ? "Against" : "No"]] as const;
  const heavy = voting.filter((s) => strong(s.paperId)).length;
  return (
    <section className="balance">
      <h2>Where the studies stand</h2>
      <dl>
        {groups.map(([stance, label]) => {
          const list = voting.filter((s) => s.stance === stance).sort((a, b) => cite.get(a.paperId)! - cite.get(b.paperId)!);
          return (
            <div key={stance} data-stance={stance}>
              <dt>{label}</dt>
              <dd>
                <b>{list.length}</b>
                <span className="stack">
                  {list.map((s) => <a key={s.paperId} href={`#study-${cite.get(s.paperId)}`} data-strong={strong(s.paperId) || undefined} aria-label={`Study ${cite.get(s.paperId)}: ${s.finding}`} title={s.finding}>{cite.get(s.paperId)}</a>)}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
      <p>
        {heavy > 0 ? `${heavy} of these ${voting.length} ${heavy === 1 ? "is a review, guideline or trial" : "are reviews, guidelines or trials"}, the stronger kinds of evidence (outlined).` : "None of these is a review, guideline or trial, so treat the balance with care."}
        {" "}This is a count of the studies cited here, not of all research.
      </p>
    </section>
  );
}
