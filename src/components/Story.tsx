"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Report } from "@/lib/types";
import Ask, { type AskOptions } from "./Ask";
import World, { type WorldHandle } from "./World";

const STEPS = [
  ["It searches real research", "Your question becomes three smaller ones. Each goes to arXiv and Europe PMC, and up to thirty papers come back."],
  ["It keeps the lines that matter", "The best twelve passages stay. They are chosen by meaning, not just matching words. The rest are dropped."],
  ["It writes from those lines only", "Every sentence must point to the passage it came from. Nothing comes from the AI's memory."],
  ["Then it checks its own work", "A second AI compares each claim with its source. If the papers do not back it, it goes in the shredder."],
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
      <World onReady={ready} />
      <main className="story" ref={root}>
        <section className="first">
          <div>
            <h1>Answers that show their papers</h1>
            <p>Ask anything research can answer. Paper Trail reads the studies, writes a short report, and shreds whatever it cannot prove.</p>
            <Ask id="q1" value={value} onChange={onChange} onStart={onStart} />
            {saved.length > 0 && (
              <div className="saved">
                <h2>Your reports</h2>
                <ul>{saved.slice(0, 5).map((r) => (
                  <li key={r.createdAt}><button onClick={() => onOpen(r)}>{r.question}</button><button className="del" aria-label={`Delete ${r.question}`} onClick={() => onDelete(r)}>Delete</button></li>
                ))}</ul>
              </div>
            )}
          </div>
        </section>
        {STEPS.map(([h, t]) => <section key={h}><div><h2>{h}</h2><p>{t}</p></div></section>)}
        <section className="last">
          <div>
            <h2>What is left, you can trace</h2>
            <p>Open any claim and see the exact words behind it. Then ask a follow-up, copy the citations, or save it as a PDF.</p>
            <Ask id="q2" value={value} onChange={onChange} onStart={onStart} />
          </div>
        </section>
      </main>
    </>
  );
}
