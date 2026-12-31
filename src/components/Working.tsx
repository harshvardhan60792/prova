"use client";

import { useEffect, useMemo } from "react";
import type { Research } from "@/lib/useResearch";
import Glass from "./Glass";
import type { WorldHandle } from "./World";

/** The same scene as the home page, now showing the real papers of a real search. */
export default function Working({ r, world, onCancel }: { r: Research; world: WorldHandle; onCancel: () => void }) {
  const best = useMemo(() => new Set(r.passages.map((p) => p.paperId)), [r.passages]);

  const spot = r.phase === "write" ? 2 : r.phase === "read" ? 1 : 0;
  useEffect(() => world.go(spot), [world, spot]);

  const mine = r.papers.filter((p) => p.source === "Your PDF").length;
  const found = r.papers.length - mine;
  const say = {
    plan: ["Planning your research", "Breaking your question into focused lines of enquiry."],
    search: ["Searching the literature", "Querying arXiv and Europe PMC."],
    read: [found ? `${found} studies found` : "Reading your documents", "Selecting the strongest evidence."],
    write: ["Writing your report", `Drawing on ${r.passages.length} passages from ${best.size} ${best.size === 1 ? "source" : "sources"}.`],
  }[r.phase as "plan" | "search" | "read" | "write"] ?? ["", ""];

  return (
      <main className="working">
       <Glass className="caption">
        <p className="asked">{r.question}</p>
        <h1 role="status">{say[0]}</h1>
        <p>{say[1]}</p>
        {r.plan.length > 0 && (r.phase === "search" || r.phase === "read") && <ul>{r.plan.map((q) => <li key={q.id}>{q.question}</li>)}</ul>}
        <div className="steps-bar" aria-hidden="true" data-step={["plan", "search", "read", "write"].indexOf(r.phase)}><i /><i /><i /><i /></div>
        <button className="cancel" onClick={onCancel}>Cancel</button>
       </Glass>
      </main>
  );
}
