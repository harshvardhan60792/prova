"use client";

import { useEffect, useState } from "react";
import { loadReports, storeReports } from "@/lib/library";
import type { Report } from "@/lib/types";
import { useResearch } from "@/lib/useResearch";
import type { AskOptions } from "./Ask";
import Nav from "./Nav";
import Reading from "./Reading";
import Story from "./Story";
import Working from "./Working";

const BLANK: AskOptions = { question: "", mode: "ask", pdfs: [], search: true, recent: false };

export default function Home({ examples }: { examples: Report[] }) {
  const [saved, setSaved] = useState<Report[]>([]);
  const [ask, setAsk] = useState(BLANK);
  const [run, setRun] = useState(0);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- storage only exists in the browser
  useEffect(() => setSaved(loadReports()), []);
  const keep = (r: Report) => setSaved(storeReports([r, ...loadReports().filter((x) => x.createdAt !== r.createdAt)]));
  const { state, start, open, follow, reset } = useResearch(keep);

  const begin = (o: AskOptions) => { setRun((n) => n + 1); scrollTo(0, 0); start(o); };
  const home = () => { reset(); setAsk((a) => ({ ...a, question: "" })); scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); setTimeout(() => document.getElementById("q1")?.focus({ preventScroll: true }), 50); };
  const { phase } = state;

  return (
    <>
      <Nav onHome={home} action={phase === "idle" ? "Get started" : "New question"} />
      {phase === "idle" ? (
        <Story
          value={ask} onChange={setAsk} onStart={begin} saved={saved.length ? saved : examples}
          onOpen={(r) => { setRun((n) => n + 1); scrollTo(0, 0); open(r); }}
          onDelete={(r) => setSaved(storeReports(saved.filter((x) => x !== r)))}
        />
      ) : phase === "error" ? (
        <main className="failed" role="alert">
          <h1>{state.error}</h1>
          <button className="btn" onClick={() => begin(ask)}>Try again</button>
          <button className="btn plain" onClick={reset}>Edit question</button>
        </main>
      ) : state.draft ? (
        <Reading key={run} r={state} onFollow={follow} />
      ) : (
        <Working key={run} r={state} />
      )}
    </>
  );
}
