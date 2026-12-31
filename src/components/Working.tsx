"use client";

import { useEffect, useMemo, useState } from "react";
import type { Paper } from "@/lib/types";
import type { Research } from "@/lib/useResearch";
import Glass from "./Glass";
import type { WorldHandle } from "./World";

/** Counts up while mounted, once every `ms`. */
function useTurn(ms: number) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
  return n;
}

const byline = (p: Paper) => [p.kind, p.journal ?? p.source, p.year].filter(Boolean).join(", ");

/** Shows the real papers one after another, and brings each forward in the scene. */
function Showing({ items, world, ms }: { items: { paper: Paper; at: number; line?: string }[]; world: WorldHandle; ms: number }) {
  const { paper, at, line } = items[useTurn(ms) % items.length];
  // While papers are still being carried to the wall, none of them is held up in front.
  const front = line ? at : -1;
  useEffect(() => world.read(front), [world, front]);
  useEffect(() => () => world.read(-1), [world]);
  return (
    <div className="showing" data-quote={line ? "" : undefined}>
      <div key={paper.id + (line ?? "")}>
        {line && <blockquote><span>{line}</span></blockquote>}
        <h2>{paper.title}</h2>
        <p>{byline(paper)}</p>
      </div>
    </div>
  );
}

/** The same scene as the home page, now showing the real papers of a real search. */
export default function Working({ r, world, onCancel }: { r: Research; world: WorldHandle; onCancel: () => void }) {
  const best = useMemo(() => new Set(r.passages.map((p) => p.paperId)), [r.passages]);
  const papers = useMemo(() => r.papers.slice(0, 30).map((paper, at) => ({ paper, at })).filter(({ paper }) => !r.dropped.includes(paper.id)), [r.papers, r.dropped]);

  // One line from each chosen paper: the passage closest in meaning to the question.
  const lines = useMemo(() => {
    const top = new Map<string, string>();
    for (const p of [...r.passages].sort((a, b) => b.similarity - a.similarity)) if (!top.has(p.paperId)) top.set(p.paperId, p.text);
    return [...top].flatMap(([id, line]) => {
      const at = r.papers.findIndex((p) => p.id === id);
      return at < 0 ? [] : [{ paper: r.papers[at], at: at < 30 ? at : -1, line }];
    });
  }, [r.passages, r.papers]);

  const { phase } = r;
  useEffect(() => {
    world.go(phase === "write" ? 2 : phase === "read" ? 1 : 0);
    world.stir(phase === "plan" || phase === "search");
  }, [world, phase]);
  useEffect(() => () => world.stir(false), [world]);

  const mine = r.papers.filter((p) => p.source === "Your PDF").length;
  const found = r.papers.length - mine;
  const say = {
    plan: r.wider ? ["Widening the search", "Trying the terms researchers use for this."] : ["Planning your research", "Breaking your question into focused lines of enquiry."],
    search: ["Searching the literature", "Querying arXiv and Europe PMC."],
    read: [found ? `${found} studies found` : "Reading your documents", r.dropped.length ? `${r.dropped.length} off topic, set aside. Reading the rest.` : "Checking that each one fits your question."],
    write: ["Writing your report", `Drawing on ${r.passages.length} passages from ${best.size} ${best.size === 1 ? "source" : "sources"}.`],
  }[phase as "plan" | "search" | "read" | "write"] ?? ["", ""];

  return (
    <main className="working">
      <Glass className="caption">
        <p className="asked">{r.question}</p>
        <h1 role="status">{say[0]}</h1>
        <p>{say[1]}</p>
        {phase === "search" && <ul>{r.plan.map((q, i) => <li key={q.id} style={{ animationDelay: `${i * 0.5}s` }}>{q.question}</li>)}</ul>}
        {phase === "read" && papers.length > 0 && <Showing key="read" items={papers} world={world} ms={2100} />}
        {phase === "write" && lines.length > 0 && <Showing key="write" items={lines} world={world} ms={4600} />}
        <button className="cancel" onClick={onCancel}>Cancel</button>
      </Glass>
    </main>
  );
}
