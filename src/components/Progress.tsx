"use client";

import { useEffect, useRef, useState } from "react";
import { allClaims } from "@/lib/report";
import type { Research } from "@/lib/useResearch";
import Glass from "./Glass";

const STEPS = ["plan", "search", "read", "write", "check"] as const;
/** Typical seconds for each step, used until this browser has timed a few reports of its own. */
const TYPICAL = [3, 7, 7, 13, 13];
const KEY = "prova-times";

function usual(): number[] {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? "");
    if (Array.isArray(t) && t.length === 5 && t.every((n) => n > 0 && n < 200)) return t;
  } catch { /* nothing timed yet */ }
  return TYPICAL;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** How far the research is, from the steps really finished and the claims really checked. */
export default function Progress({ r }: { r: Research }) {
  const step = r.phase === "fix" ? 4 : STEPS.indexOf(r.phase as (typeof STEPS)[number]);
  const claims = r.draft ? allClaims(r.draft).length : 0;
  const checked = Object.keys(r.checks).length;
  const [view, setView] = useState({ part: 0, left: 0, spent: 0, late: false });
  const run = useRef({ began: 0, since: 0, step: -1, part: 0, times: [] as number[], expect: TYPICAL });

  useEffect(() => {
    const tick = () => {
      const now = performance.now() / 1000;
      const s = run.current;
      if (!s.began) { s.began = now; s.expect = usual(); }
      if (s.step !== step) {
        if (s.step >= 0) s.times[s.step] = now - s.since;
        s.step = step;
        s.since = now;
      }
      const e = s.expect;
      const t = now - s.since;
      // Inside a step the bar slows as it nears the end, and only finishing the step completes it.
      let within = 1 - Math.exp((-1.9 * t) / e[step]);
      if (step === 4 && claims) within = r.phase === "fix" ? 0.8 + within * 0.15 : Math.max(within * 0.25, (checked / claims) * 0.8);
      const total = e.reduce((a, b) => a + b);
      s.part = Math.max(s.part, (e.slice(0, step).reduce((a, b) => a + b, 0) + e[step] * Math.min(0.96, within)) / total);
      const left = Math.max(e[step] - t, 0) + e.slice(step + 1).reduce((a, b) => a + b, 0);
      setView({ part: s.part, left, spent: now - s.began, late: t > e[step] * 1.6 });
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [step, claims, checked, r.phase]);

  // Remember how long each step took here, so the next estimate is closer.
  useEffect(() => {
    const s = run.current;
    return () => {
      if (s.step !== 4) return;
      s.times[4] = performance.now() / 1000 - s.since;
      if ([0, 1, 2, 3, 4].some((i) => !(s.times[i] > 0))) return;
      try { localStorage.setItem(KEY, JSON.stringify(s.expect.map((e, i) => Math.round((e * 0.5 + s.times[i] * 0.5) * 10) / 10))); } catch { /* storage is full or off */ }
    };
  }, []);

  const kept = r.papers.length - r.dropped.length;
  const label = {
    plan: r.wider ? "Planning a wider search" : "Planning the research",
    search: "Searching two databases",
    read: r.dropped.length ? `${kept} of ${r.papers.length} studies are on topic` : `Screening ${r.papers.length} studies`,
    write: `Writing from ${r.passages.length} passages`,
    check: `${checked} of ${claims} claims checked`,
    fix: "Refining partly supported claims",
  }[r.phase as "plan"] ?? "";
  const about = Math.max(5, Math.ceil(view.left / 5) * 5);
  const left = view.late ? "Taking longer than usual" : view.left < 4 ? "Almost done" : `About ${about} seconds left`;

  return (
    <Glass className="progress">
      <div><b>Step {step + 1} of 5</b><span>{label}</span></div>
      <progress max={1} value={view.part} aria-label="Research progress" style={{ "--p": view.part } as React.CSSProperties} />
      <div><span>{Math.round(view.part * 100)}%</span><span>{left}</span><span>{clock(view.spent)}</span></div>
    </Glass>
  );
}
