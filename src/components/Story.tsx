"use client";

import { useEffect, useRef, useState } from "react";
import type { Report } from "@/lib/types";
import Ask, { type AskOptions } from "./Ask";
import Glass from "./Glass";
import type { WorldHandle } from "./World";

const STEPS = [
  ["Millions of papers. One question.", "Prova searches arXiv and Europe PMC in seconds and brings the most relevant studies together."],
  ["Only the strongest evidence.", "Every passage is ranked by meaning, not just keywords. The twelve most relevant move forward."],
  ["Written from the source.", "Your report is composed from those passages alone, with every claim linked to the study behind it."],
  ["No evidence. No place in your report.", "A second, independent AI model tests each claim against its source. Anything unsupported is shredded."],
] as const;

export default function Story({ value, onChange, onStart, world, saved, examples, onOpen, onDelete }: {
  world: WorldHandle; examples: Report[];
  value: AskOptions; onChange: (v: AskOptions) => void; onStart: (v: AskOptions) => void;
  saved: Report[]; onOpen: (r: Report) => void; onDelete: (r: Report) => void;
}) {
  const root = useRef<HTMLElement>(null);
  const [all, setAll] = useState(false);

  /** Turns scroll position into story position: section n is centred when progress is n. */
  useEffect(() => {
    let centres: number[] = [];
    const follow = () => {
      const mid = scrollY + innerHeight / 2;
      let p = 0;
      for (let i = 0; i < centres.length - 1; i++) {
        if (centres[i] <= mid) p = i + Math.min(1, (mid - centres[i]) / (centres[i + 1] - centres[i]));
      }
      world.go(p);
    };
    // Measured only when the layout changes, so scrolling itself does no layout work.
    const measure = () => {
      centres = [...(root.current?.querySelectorAll<HTMLElement>(":scope > section") ?? [])].map((s) => { const b = s.getBoundingClientRect(); return scrollY + b.top + b.height / 2; });
      follow();
    };
    const watch = new ResizeObserver(measure);
    if (root.current) watch.observe(root.current);
    addEventListener("scroll", follow, { passive: true });
    addEventListener("resize", measure);
    return () => { watch.disconnect(); removeEventListener("scroll", follow); removeEventListener("resize", measure); };
  }, [world]);

  const rows = saved.length ? (all ? saved : saved.slice(0, 4)) : examples;
  return (
      <main className="story" ref={root}>
        <section className="first">
          <div>
            <h1>Research you can verify.</h1>
            <p>Ask a question. Get a clear answer from published studies, with every claim traced to its source.</p>
            <Ask id="q1" value={value} onChange={onChange} onStart={onStart} />
            {rows.length > 0 && (
              <div className="saved glass">
                <h2>{saved.length ? "Your reports" : "Example reports"}</h2>
                <ul>{rows.map((r) => (
                  <li key={r.createdAt}><button onClick={() => onOpen(r)}>{r.question}</button>{saved.length > 0 && <button className="del" aria-label={`Delete ${r.question}`} onClick={() => onDelete(r)}>Delete</button>}</li>
                ))}</ul>
                {saved.length > 4 && <button className="all" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${saved.length}`}</button>}
              </div>
            )}
          </div>
        </section>
        {STEPS.map(([h, t]) => <section key={h}><Glass className="caption"><h2>{h}</h2><p>{t}</p></Glass></section>)}
        <section className="last">
          <div>
            <Ask id="q2" value={value} onChange={onChange} onStart={onStart}>
              <div className="closing">
                <h2>See the proof for yourself.</h2>
                <p>Open any claim to read the exact words behind it. Compare the studies, ask follow-ups, then share the report or export it to Word, PDF or your reference manager.</p>
              </div>
            </Ask>
          </div>
        </section>
      </main>
  );
}
