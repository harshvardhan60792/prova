"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { loadReports, storeReports } from "@/lib/library";
import type { Report } from "@/lib/types";
import { useResearch } from "@/lib/useResearch";
import type { AskOptions } from "./Ask";
import Agents from "./Agents";
import Nav from "./Nav";
import Progress from "./Progress";
import Reading from "./Reading";
import { scrollPage } from "./SmoothScroll";
import Story from "./Story";
import Working from "./Working";
import World, { WorldHandle } from "./World";

const BLANK: AskOptions = { question: "", mode: "ask", pdfs: [], search: true, recent: false, strong: false };
/** A report's address, so the back button and refresh work. */
const tagOf = (createdAt: string) => `#report-${Date.parse(createdAt).toString(36)}`;

export default function Home({ examples }: { examples: Report[] }) {
  const [saved, setSaved] = useState<Report[]>([]);
  const [ask, setAsk] = useState(BLANK);
  const [run, setRun] = useState(0);
  /** The run that is, or was, live research, as opposed to an opened report. */
  const [working, setWorking] = useState(-1);
  const [notice, setNotice] = useState("");
  const [world] = useState(() => new WorldHandle());

  const keep = (r: Report) => setSaved(storeReports([r, ...loadReports().filter((x) => x.createdAt !== r.createdAt)]));
  const { state, start, open, follow, reset } = useResearch(keep);
  const { phase, createdAt, shared } = state;

  const show = useCallback((r: Report, fromLink = false) => {
    setRun((n) => n + 1);
    scrollPage(0);
    open(r, fromLink);
  }, [open]);

  /** Puts on screen whatever the address says. */
  const route = useCallback(async () => {
    const { hash } = location;
    setNotice("");
    if (hash.startsWith("#r=")) {
      try {
        const { unpack } = await import("@/lib/share");
        show(await unpack(hash.slice(3)), true);
      } catch {
        history.replaceState(null, "", "/");
        reset();
        setNotice("This link is incomplete. Ask for it to be sent again.");
      }
    } else if (hash.startsWith("#report-")) {
      const r = [...loadReports(), ...examples].find((x) => tagOf(x.createdAt) === hash);
      if (r) show(r);
      else { history.replaceState(null, "", "/"); reset(); }
    } else if (!hash) reset();
  }, [examples, reset, show]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage and the address only exist in the browser
    setSaved(loadReports());
    route();
    addEventListener("popstate", route);
    return () => removeEventListener("popstate", route);
  }, [route]);

  // Once a report is finished it gets its own address.
  useEffect(() => {
    if (phase === "done" && !shared && location.hash !== tagOf(createdAt) && !location.hash.startsWith("#study-")) history.replaceState(null, "", tagOf(createdAt));
  }, [phase, createdAt, shared]);

  const begin = (o: AskOptions) => {
    setRun(run + 1);
    setWorking(run + 1);
    setNotice("");
    if (location.hash !== "#research") history.pushState(null, "", "#research");
    scrollPage(0);
    start(o);
  };
  const leave = () => { history.pushState(null, "", "/"); reset(); scrollPage(0); };
  const home = () => {
    if (phase !== "idle") { leave(); setAsk((a) => ({ ...a, question: "" })); } else scrollPage(0, true);
    setTimeout(() => document.getElementById("q1")?.focus({ preventScroll: true }), 50);
  };

  // The scene stays on through the search, then gives way to the report.
  const scene = phase !== "error" && !state.draft;
  const titles = useMemo(() => state.papers.map((p) => p.title), [state.papers]);
  const best = useMemo(() => {
    const at = new Map(state.papers.map((p, i) => [p.id, i]));
    return [...new Set(state.passages.map((p) => at.get(p.paperId) ?? 99))].filter((i) => i < 30);
  }, [state.papers, state.passages]);

  const close = state.papers.filter((p) => p.url && !state.dropped.includes(p.id)).slice(0, 5);

  return (
    <>
      <Nav onHome={home} action={phase === "idle" ? "Get started" : "New question"} />
      {scene && <World handle={world} clear={phase === "idle"} papers={titles} best={best} />}
      {phase !== "idle" && phase !== "error" && run === working && <Agents key={run} r={state} world={world} />}
      {!["idle", "error", "done"].includes(phase) && <Progress key={`p${run}`} r={state} />}
      <div>
        {phase === "idle" ? (
          <>
            {notice && <p className="notice glass" role="alert">{notice}</p>}
            <Story
              value={ask} onChange={setAsk} onStart={begin} world={world} saved={saved} examples={examples}
              onOpen={(r) => { history.pushState(null, "", tagOf(r.createdAt)); show(r); }}
              onDelete={(r) => setSaved(storeReports(saved.filter((x) => x !== r)))}
            />
          </>
        ) : phase === "error" ? (
          <main className="failed" role="alert">
            <h1>{state.error}</h1>
            <button className="btn" onClick={() => begin(ask)}>Try again</button>
            <button className="btn plain" onClick={leave}>Edit question</button>
            {close.length > 0 && (
              <section>
                <h2>Closest studies</h2>
                <ul>{close.map((p) => <li key={p.id}><a href={p.url} target="_blank" rel="noreferrer">{p.title}</a></li>)}</ul>
              </section>
            )}
          </main>
        ) : state.draft ? (
          <Reading key={run} r={state} onFollow={follow} onHome={home} />
        ) : (
          <Working key={run} r={state} world={world} onCancel={leave} />
        )}
      </div>
    </>
  );
}
