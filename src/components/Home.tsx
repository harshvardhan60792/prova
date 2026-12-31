"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import HoldButton from "@/vendor/react-bits/HoldButton";
import Topography from "@/vendor/react-bits/Topography";
import type { Report } from "@/lib/types";
import { useResearch } from "@/lib/useResearch";
import Workspace from "./Workspace";

const calm = "(prefers-reduced-motion: reduce)";
const useCalm = () =>
  useSyncExternalStore(
    (f) => { const m = matchMedia(calm); m.addEventListener("change", f); return () => m.removeEventListener("change", f); },
    () => matchMedia(calm).matches,
    () => true,
  );

export default function Home({ saved }: { saved: Report[] }) {
  const { state, start, replay, reset } = useResearch();
  const [text, setText] = useState("");
  const [hint, setHint] = useState("");
  const [run, setRun] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const still = useCalm();

  useEffect(() => { scrollTo(0, 0); }, [run]);

  const ask = (q: string) => {
    if (q.trim().length < 8) {
      setHint("Write your question first.");
      box.current?.focus();
      return;
    }
    setHint("");
    setRun((n) => n + 1);
    start(q.trim());
  };
  const open = (r: Report) => { setRun((n) => n + 1); replay(r); };
  const idle = state.phase === "idle";

  return (
    <>
      <header className="bar">
        <button className="mark" onClick={reset}>Paper Trail</button>
        <Link href="/how-it-works">How it works</Link>
      </header>
      {idle ? (
        <main className="home">
          <div className="hills" aria-hidden="true">
            <Topography dpr={1} color="#2f4bd8" lightMode lineCount={24} lineWidth={1.3} glow={0.1} depthOfField={0.2} fog={0.45} tilt={30} elevation={1.15} speed={still ? 0 : 0.18} morph={still ? 0 : 0.2} intro={!still} mouseInteraction={!still} hoverEffect="lift" clickEffect="pulse" />
          </div>
          <div className="hero">
            <h1>Answers that have to show their papers</h1>
            <p>Four AI agents read real research, write you a short report, then shred every claim the papers do not back.</p>
            <form onSubmit={(e) => { e.preventDefault(); ask(text); }}>
              <label htmlFor="q">What do you want to know?</label>
              <textarea
                id="q" ref={box} rows={2} maxLength={300} value={text}
                placeholder="Does sleep help people remember what they study?"
                onChange={(e) => { setText(e.target.value); setHint(""); }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(text); } }}
              />
              <div className="go" onPointerUp={() => { if (text.trim()) setHint("Keep holding to start, or press Enter."); }}>
                <HoldButton size="lg" radius={8} holdTime={450} backgroundColor="#16235c" fillColor="#ffdf3d" textColor="#ffffff" fillTextColor="#16235c" doneLabel="Starting" glow={false}
                  onHold={() => ask(text)} onTap={() => setHint(text.trim() ? "Keep holding to start, or press Enter." : "Write your question first.")}>
                  Hold to research
                </HoldButton>
                <span role="status">{hint}</span>
              </div>
            </form>
            {saved.length > 0 && (
              <div className="saved">
                <h2>Or watch a finished one</h2>
                <ul>{saved.map((r) => <li key={r.question}><button onClick={() => open(r)}>{r.question}</button></li>)}</ul>
              </div>
            )}
          </div>
        </main>
      ) : (
        <Workspace key={run} r={state} onReset={reset} onRetry={() => ask(state.question)} />
      )}
    </>
  );
}
