"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Crew, CrewMode, CrewPlan } from "@/scene/Crew";
import type { Research } from "@/lib/useResearch";
import type { WorldHandle } from "./World";

const PART: Partial<Record<Research["phase"], [CrewMode, string]>> = {
  plan: ["gather", "Planner"], search: ["hunt", "Searcher"], read: ["carry", "Searcher"], write: ["best", "Writer"], check: ["report", "Writer"], fix: ["check", "Writer"], done: ["leave", ""],
};

/** The crew of cursors over the page while a report is being made. */
export default function Agents({ r, world }: { r: Research; world: WorldHandle }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const crew = useRef<Crew | null>(null);

  const plan = useMemo<CrewPlan>(() => {
    const [mode, name] = PART[r.phase] ?? ["leave", ""];
    const shown = r.papers.slice(0, 30);
    const labels: Record<number, string> = {};
    let sheets = Array.from({ length: shown.length || 30 }, (_, i) => (i * 7 + 2) % (shown.length || 30));
    if (r.phase === "read") {
      sheets = shown.map((_, i) => i);
      shown.forEach((p, i) => { labels[i] = [p.kind, p.year].filter(Boolean).join(", "); });
    }
    if (r.phase === "read" && r.dropped.length) {
      const out = new Set(r.dropped);
      return { mode: "toss", name, sheets: shown.flatMap((p, i) => (out.has(p.id) ? [i] : [])), labels };
    }
    if (r.phase === "write") {
      const score = new Map<string, number>();
      for (const p of r.passages) score.set(p.paperId, Math.max(score.get(p.paperId) ?? 0, p.similarity));
      sheets = shown.flatMap((p, i) => (score.has(p.id) ? [i] : []));
      for (const i of sheets) labels[i] = `${score.get(shown[i].id)!.toFixed(2)} match`;
    }
    return { mode, name, sheets: [...new Set(sheets)], labels };
  }, [r.phase, r.papers, r.passages, r.dropped]);
  const latest = useRef(plan);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let gone = false;
    import("@/scene/Crew").then(({ Crew }) => {
      if (gone || !canvas.current) return;
      crew.current = new Crew(canvas.current, { quad: (i) => world.quad(i), tip: (i) => world.tip(i), act: (d, i, to) => world.act(d, i, to) }, getComputedStyle(document.body).fontFamily);
      crew.current.set(latest.current);
      world.setHands(true);
    }).catch(() => { /* The research works the same without the crew. */ });
    return () => { gone = true; crew.current?.dispose(); crew.current = null; world.setHands(false); };
  }, [world]);

  // A second search starts with every paper back in the air.
  useEffect(() => { if (r.wider && crew.current) world.setHands(true); }, [r.wider, world]);

  // Claims wait for a cursor to highlight them, but only while there is a crew to do it.
  const busy = r.phase === "check" || r.phase === "fix";
  useEffect(() => {
    if (!busy || !crew.current) return;
    document.documentElement.dataset.crew = "";
    return () => { delete document.documentElement.dataset.crew; };
  }, [busy]);

  useEffect(() => {
    latest.current = plan;
    crew.current?.set(plan);
    if (plan.mode !== "report") return;
    // Once the blocks are up, the Checker takes over.
    const t = setInterval(() => {
      if (document.querySelector(".sheet [data-build]:not([data-built])")) return;
      latest.current = { ...plan, mode: "check", name: "Checker" };
      crew.current?.set(latest.current);
      clearInterval(t);
    }, 300);
    return () => clearInterval(t);
  }, [plan]);

  return <canvas ref={canvas} className="crew" data-over={plan.mode === "report" || plan.mode === "check" || plan.mode === "leave" || undefined} aria-hidden="true" />;
}
