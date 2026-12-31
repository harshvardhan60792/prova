import type { Mode, Paper, Study } from "@/lib/types";

const SAYS = {
  ask: { yes: "Says yes", no: "Says no", mixed: "Mixed", unclear: "" },
  claim: { yes: "Supports it", no: "Goes against it", mixed: "Mixed", unclear: "" },
};

/** Every cited study side by side. */
export default function Studies({ leaves, studies, mode, loading }: { leaves: { paper: Paper; n: number }[]; studies: Study[]; mode: Mode; loading: boolean }) {
  return (
    <section className="studies">
      <h2>Studies compared</h2>
      <ol>
        {leaves.map(({ paper: p, n }) => {
          const s = studies.find((x) => x.paperId === p.id);
          const facts = [["Design", s?.design || p.kind], ["Studied", s?.people], ["Cited by", p.citations ? p.citations.toLocaleString("en") : ""]].filter(([, v]) => v);
          return (
            <li key={p.id} id={`study-${n}`}>
              <span className="n">{n}</span>
              <div>
                <h3>{p.url ? <a href={p.url} target="_blank" rel="noreferrer">{p.title}</a> : p.title}</h3>
                <p className="by">{p.authors.slice(0, 2).join(", ")}{p.authors.length > 2 ? " and others" : ""}{p.year && `, ${p.year}`}{p.journal && `. ${p.journal}`}</p>
                {s?.finding && <p>{s.finding}</p>}
                {facts.length > 0 && <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
                <p className="tags">
                  {s && SAYS[mode][s.stance] && <span data-stance={s.stance}>{SAYS[mode][s.stance]}</span>}
                  {p.free && <a href={p.free} target="_blank" rel="noreferrer">Read free full text</a>}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {loading && <p role="status" className="by">Reading study details</p>}
    </section>
  );
}
