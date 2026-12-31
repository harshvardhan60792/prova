"use client";

import { useState } from "react";

const START = ["A nap after class helped students recall more words.", "Resting overnight strengthens what we learned.", "Coffee prices rose in Brazil last year."];

/** Lets a visitor feel what an embedding does. */
export default function Playground() {
  const [query, setQuery] = useState("Does sleep improve memory?");
  const [others, setOthers] = useState(START);
  const [scores, setScores] = useState<number[] | null>(null);
  const [state, setState] = useState<"" | "busy" | string>("");

  const compare = async () => {
    setState("busy");
    try {
      const res = await fetch("/api/similarity", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, others }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setScores(data.scores);
      setState("");
    } catch (e) {
      setState((e as Error).message || "Could not compare. Try again.");
    }
  };

  return (
    <form className="play" onSubmit={(e) => { e.preventDefault(); compare(); }}>
      <label>Question<input value={query} maxLength={300} onChange={(e) => { setQuery(e.target.value); setScores(null); }} /></label>
      {others.map((t, i) => (
        <label key={i}>Sentence {i + 1}
          <input value={t} maxLength={300} onChange={(e) => { setOthers(others.map((o, j) => (j === i ? e.target.value : o))); setScores(null); }} />
          {scores && <span className="score" style={{ "--s": Math.max(0.03, scores[i]) } as React.CSSProperties}><b>{scores[i].toFixed(2)}</b></span>}
        </label>
      ))}
      <button className="btn" disabled={state === "busy"}>{state === "busy" ? "Comparing" : "Compare meanings"}</button>
      {state && state !== "busy" && <p role="alert">{state}</p>}
    </form>
  );
}
