"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Research } from "@/lib/useResearch";
import World, { type WorldHandle } from "./World";

/** The same scene as the home page, now showing the real papers of a real search. */
export default function Working({ r }: { r: Research }) {
  const world = useRef<WorldHandle | null>(null);
  const titles = useMemo(() => r.papers.map((p) => p.title), [r.papers]);
  const best = useMemo(() => {
    const at = new Map(r.papers.map((p, i) => [p.id, i]));
    return [...new Set(r.passages.map((p) => at.get(p.paperId) ?? 99))].filter((i) => i < 30);
  }, [r.papers, r.passages]);

  const spot = r.phase === "write" ? 2 : r.phase === "read" ? 1 : 0;
  const now = useRef(spot);
  useEffect(() => {
    now.current = spot;
    world.current?.go(spot);
  }, [spot]);
  const ready = useCallback((w: WorldHandle | null) => { world.current = w; w?.go(now.current, now.current === 0); }, []);

  const mine = r.papers.filter((p) => p.source === "Your PDF").length;
  const found = r.papers.length - mine;
  const say = {
    plan: ["Breaking it into smaller questions", ""],
    search: ["Searching for papers", "Looking through arXiv and Europe PMC."],
    read: [found ? `${found} papers found` : "Reading your PDF", "Choosing the passages closest to your question."],
    write: [`Writing from ${r.passages.length} passages`, `They come from ${best.length} ${best.length === 1 ? "source" : "sources"}. The Writer sees nothing else.`],
  }[r.phase as "plan" | "search" | "read" | "write"] ?? ["", ""];

  return (
    <>
      <World papers={titles} best={best} onReady={ready} />
      <main className="working">
        <p className="asked">{r.question}</p>
        <h1 role="status">{say[0]}</h1>
        <p>{say[1]}</p>
        {r.plan.length > 0 && (r.phase === "search" || r.phase === "read") && <ul>{r.plan.map((q) => <li key={q.id}>{q.question}</li>)}</ul>}
      </main>
    </>
  );
}
