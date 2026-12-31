import type { Paper, Passage, SubQuestion } from "@/lib/types";

/** Shows exactly what retrieval gave the Writer, with the scores that chose it. */
export default function Passages({ plan, passages, papers }: { plan: SubQuestion[]; passages: Passage[]; papers: Paper[] }) {
  const title = new Map(papers.map((p) => [p.id, p.title]));
  return (
    <div className="passages">
      {plan.map((q) => (
        <section key={q.id}>
          <h3>{q.question}</h3>
          <ul>
            {passages.filter((p) => p.subQuestionId === q.id).map((p) => (
              <li key={p.id}>
                <span className="score" style={{ "--s": Math.max(0.03, p.similarity) } as React.CSSProperties}>
                  <b>{p.similarity.toFixed(2)}</b> meaning{p.keywordRank ? `, #${p.keywordRank} on keywords` : ", no keyword match"}
                </span>
                <p>{p.text}</p>
                <small>{title.get(p.paperId)}</small>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
