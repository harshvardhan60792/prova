"use client";

import { useMemo, useState } from "react";
import SloshGauge from "@/vendor/react-bits/SloshGauge";
import { savePdf } from "@/lib/pdf";
import { allClaims, type Research } from "@/lib/useResearch";
import Agents from "./Agents";
import Board from "./Board";
import Passages from "./Passages";
import ReportSheet from "./ReportSheet";
import Shred from "./Shred";
import SourceCard from "./SourceCard";

export default function Workspace({ r, onReset, onRetry }: { r: Research; onReset: () => void; onRetry: () => void }) {
  const [gone, setGone] = useState<string[]>([]);
  const [lit, setLit] = useState<number | null>(null);
  const claims = useMemo(() => allClaims(r.draft), [r.draft]);

  // Papers get their number in the order the report first uses them.
  const cite = useMemo(() => {
    const paperOf = new Map(r.passages.map((p) => [p.id, p.paperId]));
    const map = new Map<string, number>();
    for (const c of claims) for (const id of c.passageIds) {
      const paper = paperOf.get(id);
      if (paper && !map.has(paper)) map.set(paper, map.size + 1);
    }
    return map;
  }, [claims, r.passages]);

  const rejected = claims.filter((c) => r.checks[c.id]?.verdict === "unsupported");
  const good = claims.filter((c) => r.checks[c.id]?.verdict === "supported").length;
  const score = claims.length ? Math.round((good / claims.length) * 100) : 0;
  const searching = r.phase === "plan" || r.phase === "search" || r.phase === "read";

  return (
    <div className="desk">
      <aside className="rail">
        <Agents r={r} />
        {r.draft && (
          <div className="score-box">
            <SloshGauge value={score} width={92} height={92} radius={10} liquidColor="#ffdf3d" glassColor="#ffffff" ticks={0} unit="%" interactive={false} ariaLabel="Claims supported" />
            <p><strong>{good} of {claims.length}</strong> claims the Writer made are supported by a paper.</p>
          </div>
        )}
        {r.draft && (
          <div className="shred-box">
            <Shred
              shredded={gone.length}
              slips={rejected.filter((c) => !gone.includes(c.id)).map((c) => ({ id: c.id, text: c.text }))}
              onShred={(id) => setGone((g) => [...g, id])}
            />
            {gone.length > 0 ? (
              <details>
                <summary>See what was shredded ({gone.length})</summary>
                <ul>{rejected.filter((c) => gone.includes(c.id)).map((c) => <li key={c.id}><s>{c.text}</s> {r.checks[c.id].reason}</li>)}</ul>
              </details>
            ) : (
              <p className="quiet">{r.phase === "done" ? "Nothing was shredded this time." : "Claims with no support end up here."}</p>
            )}
          </div>
        )}
      </aside>

      <main className="centre">
        {r.phase === "error" ? (
          <div className="notice" role="alert">
            <h1>{r.error}</h1>
            <div className="actions"><button className="btn" onClick={onRetry}>Try again</button><button className="btn plain" onClick={onReset}>Ask something else</button></div>
          </div>
        ) : searching ? (
          <>
            <h1 className="asking">{r.question}</h1>
            <Board papers={r.papers} />
            {r.plan.length > 0 && <ol className="parts">{r.plan.map((q) => <li key={q.id}>{q.question}</li>)}</ol>}
          </>
        ) : r.phase === "write" ? (
          <>
            <h1 className="asking">The Writer may only use these passages</h1>
            <Passages plan={r.plan} passages={r.passages} papers={r.papers} />
          </>
        ) : (
          <>
            <ReportSheet r={r} cite={cite} onLight={setLit} />
            {r.phase === "done" && r.draft && (
              <>
                <div className="actions">
                  <button className="btn" onClick={() => savePdf(r.question, r.draft!, r.checks, r.papers, r.passages, cite)}>Download PDF</button>
                  <button className="btn plain" onClick={onReset}>Ask something else</button>
                </div>
                <p className="quiet">
                  {r.saved ? "This is a saved report, played back. " : ""}{r.note} Paper Trail reads abstracts, not full papers, and its Checker is an AI that can be wrong. Open the papers before you rely on this.
                </p>
                <details className="behind">
                  <summary>See every passage the Writer was given</summary>
                  <Passages plan={r.plan} passages={r.passages} papers={r.papers} />
                </details>
              </>
            )}
          </>
        )}
      </main>

      <aside className="sources" aria-label="Papers used">
        {cite.size > 0 && <h2>Papers used</h2>}
        {[...cite].map(([id, n]) => {
          const p = r.papers.find((x) => x.id === id);
          return p && <SourceCard key={id} paper={p} n={n} lit={lit === n} />;
        })}
      </aside>
    </div>
  );
}
