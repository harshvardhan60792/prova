"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Report } from "@/lib/types";
import Ask, { type AskOptions } from "./Ask";
import Glass from "./Glass";
import World, { type WorldHandle } from "./World";

const STEPS = [
  ["Millions of papers. One question.", "Paper Trail searches arXiv and Europe PMC in seconds and brings the most relevant studies together."],
  ["Only the strongest evidence.", "Every passage is ranked by meaning, not just keywords. The twelve most relevant move forward."],
  ["Written from the source.", "Your report is composed from those passages alone, with every claim linked to the study behind it."],
  ["No evidence. No place in your report.", "A second, independent AI model tests each claim against its source. Anything unsupported is shredded."],
] as const;

export default function Story({ value, onChange, onStart, saved, onOpen, onDelete }: {
  value: AskOptions; onChange: (v: AskOptions) => void; onStart: (v: AskOptions) => void;
  saved: Report[]; onOpen: (r: Report) => void; onDelete: (r: Report) => void;
}) {
  const root = useRef<HTMLElement>(null);
  const world = useRef<WorldHandle | null>(null);

  /** Turns scroll position into story position: section n is centred when progress is n. */
  const follow = useCallback((jump = false) => {
    const parts = root.current?.querySelectorAll<HTMLElement>(":scope > section");
    if (!parts?.length) return;
    const mid = innerHeight / 2;
    const centres = [...parts].map((s) => { const b = s.getBoundingClientRect(); return b.top + b.height / 2; });
    let p = 0;
    for (let i = 0; i < centres.length - 1; i++) {
      if (centres[i] <= mid) p = i + Math.min(1, (mid - centres[i]) / (centres[i + 1] - centres[i]));
    }
    world.current?.go(p, jump);
  }, []);

  useEffect(() => {
    const on = () => follow();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, [follow]);

  const ready = useCallback((w: WorldHandle | null) => { world.current = w; if (w) follow(true); }, [follow]);

  return (
    <>
      <World clear onReady={ready} />
      <main className="story" ref={root}>
        <section className="first">
          <div>
            <h1>Research you can verify.</h1>
            <p>Ask a question. Get a clear answer from published studies, with every claim traced to its source.</p>
            <Ask id="q1" value={value} onChange={onChange} onStart={onStart} />
            {saved.length > 0 && (
              <div className="saved">
                <h2>Recent reports</h2>
                <ul>{saved.slice(0, 5).map((r) => (
                  <li key={r.createdAt}><button onClick={() => onOpen(r)}>{r.question}</button><button className="del" aria-label={`Delete ${r.question}`} onClick={() => onDelete(r)}>Delete</button></li>
                ))}</ul>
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
            <p>Open any claim to read the exact words behind it. Ask follow-ups, export citations, and save your report as a PDF.</p>
              </div>
            </Ask>
          </div>
        </section>
      </main>
    </>
  );
}
