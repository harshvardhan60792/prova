"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apa, bibtex, csv, ris } from "@/lib/cite";
import { allClaims, numberPapers } from "@/lib/report";
import { sentences, Speaker, type Piece, type SpeechState } from "@/lib/speech";
import { toReport, type Research } from "@/lib/useResearch";
import Balance from "./Balance";
import ClaimRow from "./Claims";
import Glass from "./Glass";
import Menu from "./Menu";
import Player from "./Player";
import { scrollPage } from "./SmoothScroll";
import Shred from "./Shred";
import Studies from "./Studies";

export default function Reading({ r, onFollow, onHome }: { onHome: () => void; r: Research; onFollow: (q: string) => Promise<boolean> }) {
  const draft = r.draft!;
  const sheet = useRef<HTMLElement>(null);
  const [gone, setGone] = useState<string[]>([]);
  const [ask, setAsk] = useState("");
  const [said, setSaid] = useState("");
  const claims = useMemo(() => allClaims(draft), [draft]);
  const checking = r.phase === "check" || r.phase === "fix";

  const cite = useMemo(() => numberPapers({ draft, checks: r.checks, passages: r.passages, followUps: r.followUps }), [draft, r.checks, r.passages, r.followUps]);

  const leaves = useMemo(() => [...cite].flatMap(([id, n]) => { const paper = r.papers.find((p) => p.id === id); return paper ? [{ paper, n }] : []; }), [cite, r.papers]);
  const rejected = claims.filter((c) => r.checks[c.id]?.verdict === "unsupported");
  const good = claims.filter((c) => r.checks[c.id]?.verdict === "supported").length;
  const pending = rejected.filter((c) => !gone.includes(c.id));

  // The shredder rises only while it has a claim to destroy.
  const [shredding, setShredding] = useState(false);
  const busy = pending.length > 0;
  useEffect(() => {
    const t = setTimeout(() => setShredding(busy), busy ? 0 : 1100);
    return () => clearTimeout(t);
  }, [busy]);

  const kept = (ids: { id: string }[]) => ids.some((c) => r.checks[c.id]?.verdict !== "unsupported");

  // Messages clear themselves, so an old one is never mistaken for a new one.
  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(""), 5000);
    return () => clearTimeout(t);
  }, [said]);

  const papers = leaves.map((l) => l.paper);
  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setSaid(done);
    } catch {
      setSaid("Your browser blocked copying.");
    }
  };
  const name = `prova-${r.question.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "report"}`;
  const save = async (make: () => Promise<Blob> | Blob, ending: string) => {
    try {
      const url = URL.createObjectURL(await make());
      Object.assign(document.createElement("a"), { href: url, download: `${name}.${ending}` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setSaid("Saved");
    } catch (e) {
      setSaid((e as Error).message || "The file could not be created.");
    }
  };
  const share = async () => {
    const { pack } = await import("@/lib/share");
    const url = `${location.origin}/#r=${await pack(toReport(r))}`;
    if (matchMedia("(pointer: coarse)").matches && navigator.share) {
      try { await navigator.share({ title: draft.title, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    await copy(url, "Link copied");
  };

  /* Listening */
  const speaker = useRef<Speaker | null>(null);
  const [speech, setSpeech] = useState<SpeechState | null>(null);
  useEffect(() => () => speaker.current?.dispose(), []);
  const read = useCallback((list: { id: string; text: string }[], from?: string) => {
    speaker.current ??= new Speaker(setSpeech);
    const pieces: Piece[] = list.flatMap(({ id, text }) => sentences(text).map((t) => ({ id, text: t })));
    speaker.current.load(pieces, from ? Math.max(0, pieces.findIndex((p) => p.id === from)) : 0);
  }, []);
  const spoken = (list: { id: string; text: string }[]) => list.filter((c) => r.checks[c.id]?.verdict !== "unsupported").map(({ id, text }) => ({ id, text }));
  const part = (s: { heading: string; claims: { id: string; text: string }[] }) => [{ id: `h-${s.heading}`, text: s.heading }, ...spoken(s.claims)];
  const sections = draft.sections.filter((s) => kept(s.claims));
  const answers = r.followUps.map((f, i) => ({ heading: f.question, list: [{ id: `f${i}`, text: f.question }, ...f.claims.filter((c) => f.checks.find((k) => k.claimId === c.id)?.verdict !== "unsupported").map((c) => ({ id: `f${i}-${c.id}`, text: c.text }))] }));
  const whole = [{ id: "title", text: draft.title }, ...spoken([draft.answer]), ...sections.flatMap(part), ...answers.flatMap((a) => a.list)];
  const parts = [
    { label: "Whole report", play: () => read(whole) },
    { label: "Short answer", play: () => read(spoken([draft.answer])) },
    ...sections.map((s) => ({ label: s.heading, play: () => read(part(s)) })),
    ...answers.map((a) => ({ label: a.heading, play: () => read(a.list) })),
  ];
  const listening = speech !== null && speech.count > 0;
  const at = listening ? speech.at : null;

  // The page keeps up with the voice, unless you have scrolled somewhere yourself.
  const moved = useRef(0);
  useEffect(() => {
    const on = () => { moved.current = Date.now(); };
    addEventListener("wheel", on, { passive: true });
    addEventListener("touchmove", on, { passive: true });
    return () => { removeEventListener("wheel", on); removeEventListener("touchmove", on); };
  }, []);
  useEffect(() => {
    const el = at && sheet.current?.querySelector(`[data-voice="${CSS.escape(at)}"]`);
    if (!el || Date.now() - moved.current < 4000) return;
    const b = el.getBoundingClientRect();
    if (b.top < 90 || b.bottom > innerHeight - 130) scrollPage(b.top + scrollY - innerHeight * 0.3, true);
  }, [at]);

  // Select any words in the report to hear just those.
  const [picked, setPicked] = useState<{ text: string; x: number; y: number } | null>(null);
  useEffect(() => {
    if (checking || !("speechSynthesis" in window)) return;
    const look = () => {
      const sel = getSelection();
      const text = sel?.toString().replace(/\s+/g, " ").trim() ?? "";
      if (!sel?.rangeCount || text.length < 3 || !sheet.current?.contains(sel.anchorNode)) { setPicked(null); return; }
      const b = sel.getRangeAt(0).getBoundingClientRect();
      if (b.bottom < 70 || b.top > innerHeight - 90) { setPicked(null); return; } // out of view
      setPicked({ text: text.slice(0, 4000), x: Math.min(Math.max(b.left + b.width / 2, 80), innerWidth - 80), y: b.top > 130 ? b.top - 52 : b.bottom + 12 });
    };
    let t = 0;
    const soon = () => { clearTimeout(t); t = window.setTimeout(look, 180); };
    document.addEventListener("selectionchange", soon);
    addEventListener("scroll", soon, { passive: true });
    return () => { clearTimeout(t); document.removeEventListener("selectionchange", soon); removeEventListener("scroll", soon); };
  }, [checking]);

  const submit = async (q: string) => {
    if (q.trim().length < 8 || r.following) return;
    setAsk(q);
    if (await onFollow(q.trim())) setAsk("");
  };
  const silent = r.plan.filter((q) => !draft.sections.some((x) => x.subQuestionId === q.id && kept(x.claims)));

  /** Citation numbers lead to the study, without filling the back button with stops. */
  const jump = (e: React.MouseEvent) => {
    const link = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="#study-"]');
    const row = link && document.getElementById(link.hash.slice(1));
    if (!row) return;
    e.preventDefault();
    scrollPage(row.getBoundingClientRect().top + scrollY - innerHeight * 0.3, true);
    row.animate([{ backgroundColor: "var(--evidence)" }, { backgroundColor: "transparent" }], { duration: 2200, easing: "ease-in" });
    row.querySelector("a")?.focus({ preventScroll: true });
  };

  // Live research builds the page block by block. An opened report is simply there.
  const [building, setBuilding] = useState(() => checking && !matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (!building) return;
    // Ends when the cursors have typed everything, or after nine seconds whatever happens.
    const began = Date.now();
    const t = setInterval(() => {
      const left = sheet.current?.querySelectorAll<HTMLElement>("[data-build]:not([data-built])") ?? [];
      if (left.length && Date.now() - began < 9000) return;
      for (const el of left) { el.dataset.built = ""; el.style.mask = ""; }
      setBuilding(false);
    }, 250);
    return () => clearInterval(t);
  }, [building]);
  /** With the player open, clicking a claim plays from there. */
  const hear = (e: React.MouseEvent) => {
    if (!listening || (e.target as Element).closest("a, button, input, summary, .evidence") || getSelection()?.toString()) return;
    const id = (e.target as Element).closest<HTMLElement>("[data-voice]")?.dataset.voice;
    if (id && whole.some((p) => p.id === id)) read(whole, id);
  };
  const [live] = useState(checking);
  const block = (id: string) => (live ? id : undefined);
  const checked = Object.keys(r.checks).length;

  const row = { passages: r.passages, papers: r.papers, cite };
  return (
    <main className="reading">
      <article className="sheet" ref={sheet} onClick={(e) => { jump(e); hear(e); }} data-listening={listening || undefined} data-building={building || undefined}>
        {r.shared && <p className="shared">Shared report. It was made in another person's browser, so check the sources or <button onClick={onHome}>research it yourself</button>.</p>}
        <p className="asked">{r.question}</p>
        <h1 data-voice="title" data-speaking={at === "title" || undefined} data-build={block("title")} data-kind="Title">{draft.title}</h1>
        <ClaimRow {...row} lead build={block("A")} refining={r.phase === "fix" && r.checks[draft.answer.id]?.verdict === "weak"} claim={draft.answer} check={r.checks[draft.answer.id]} before={r.revised[draft.answer.id]} speaking={at === draft.answer.id} />
        <p className="tally" role="status">
          {r.phase === "check" ? (checked ? `${Object.keys(r.checks).length} of ${claims.length} claims checked` : `Comparing ${claims.length} claims with their sources`)
            : r.phase === "fix" ? "Refining partly supported claims"
            : `${good} of ${claims.length} claims verified.${rejected.length ? ` ${rejected.length} removed.` : ""}`}
        </p>
        {!checking && <Balance studies={r.studies} papers={r.papers} mode={r.mode} cite={cite} />}
        {draft.sections.map((s) => kept(s.claims) && (
          <section key={s.subQuestionId + s.heading}>
            <h2 data-voice={`h-${s.heading}`} data-speaking={at === `h-${s.heading}` || undefined} data-build={block(`h${s.subQuestionId}${s.heading}`)} data-kind="Heading">{s.heading}</h2>
            {s.claims.map((c) => <ClaimRow key={c.id} {...row} build={block(c.id)} refining={r.phase === "fix" && r.checks[c.id]?.verdict === "weak"} claim={c} check={r.checks[c.id]} before={r.revised[c.id]} speaking={at === c.id} />)}
          </section>
        ))}

        {r.followUps.map((f, i) => (
          <section key={i} className="follow">
            <h2>{f.question}</h2>
            {f.claims.map((c) => <ClaimRow key={c.id} inline voice={`f${i}-${c.id}`} speaking={at === `f${i}-${c.id}`} claim={c} check={f.checks.find((k) => k.claimId === c.id)} passages={f.passages} papers={r.papers} cite={cite} />)}
            {f.checks.every((c) => c.verdict === "unsupported") && <p>These studies do not provide a supported answer.</p>}
          </section>
        ))}

        {!checking && silent.length > 0 && (
          <section className="silent">
            <h2>Not answered by these studies</h2>
            <ul>{silent.map((q) => <li key={q.id}>{q.question}</li>)}</ul>
          </section>
        )}

        {!checking && (
          <>
            {!r.shared && <form className="more" onSubmit={(e) => { e.preventDefault(); submit(ask); }}>
              <label htmlFor="more">Ask a follow-up</label>
              <div><input id="more" value={ask} maxLength={300} onChange={(e) => setAsk(e.target.value)} placeholder="How large were these studies?" /><button className="btn" disabled={r.following || ask.trim().length < 8}>{r.following ? "Researching" : "Ask"}</button></div>
              <p role="status">{r.followError}</p>
              {r.next.length > 0 && <ul className="next">{r.next.filter((q) => !r.followUps.some((f) => f.question === q)).map((q) => <li key={q}><button type="button" disabled={r.following} onClick={() => submit(q)}>{q}</button></li>)}</ul>}
            </form>}
            <Studies leaves={leaves} studies={r.studies} mode={r.mode} loading={r.studying} />
            {rejected.length > 0 && (
              <details><summary>Removed claims</summary>
                <ul>{rejected.map((c) => <li key={c.id}><s>{c.text}</s><br />{r.checks[c.id].reason}</li>)}</ul>
              </details>
            )}
            <details><summary>How evidence was selected</summary>
              <p>Meaning scores how closely a passage relates to the question, from 0 to 1. Keyword rank is its position when passages are ordered by matching terms.</p>
              {r.plan.map((q) => (
                <div key={q.id} className="scores"><h3>{q.question}</h3>
                  <table><thead><tr><th>Source</th><th>Meaning</th><th>Keyword rank</th></tr></thead><tbody>
                    {r.passages.filter((p) => p.subQuestionId === q.id).map((p) => <tr key={p.id}><td>{r.papers.find((x) => x.id === p.paperId)?.title}</td><td>{p.similarity.toFixed(2)}</td><td>{p.keywordRank ?? "None"}</td></tr>)}
                  </tbody></table>
                </div>
              ))}
            </details>
            <p className="limits">{r.note} Prova reviews the abstracts of published studies. AI verification can make mistakes, so consult the original study before relying on a result. Nothing here is medical advice.</p>
          </>
        )}
      </article>

      <div className="side-shred" data-on={shredding || undefined} inert={!shredding}>
        <Shred slips={pending.map((c) => ({ id: c.id, text: c.text }))} onShred={(id) => setGone((g) => [...g, id])} />
      </div>

      {picked && <button className="hear" style={{ left: picked.x, top: picked.y }} onPointerDown={(e) => e.preventDefault()} onClick={() => { read([{ id: "picked", text: picked.text }]); getSelection()?.removeAllRanges(); setPicked(null); }}>Listen to selection</button>}
      {listening && <Player s={speech} speaker={speaker.current!} parts={parts} onClose={() => speaker.current?.stop()} />}
      {!checking && !listening && (
        <Glass className="tools">
          <Menu label="Export" items={[
            { label: "PDF", run: () => save(async () => (await import("@/lib/pdf")).toPdf(r, cite), "pdf") },
            { label: "Word", run: () => save(async () => (await import("@/lib/word")).toWord(r, cite), "docx") },
            { label: "Study table", note: "Excel, Sheets", run: () => save(() => new Blob([csv(papers, r.studies, r.yesNo)], { type: "text/csv" }), "csv") },
            { label: "References file", note: "Zotero, Mendeley", run: () => save(() => new Blob([papers.map(ris).join("\r\n\r\n")], { type: "application/x-research-info-systems" }), "ris") },
            { label: "Copy references", note: "APA", run: () => copy(papers.map(apa).join("\n\n"), "References copied") },
            { label: "Copy BibTeX", note: "LaTeX", run: () => copy(papers.map(bibtex).join("\n\n"), "BibTeX copied") },
          ]} />
          <button onClick={share}>Share</button>
          {"speechSynthesis" in window && <button onClick={() => read(whole)}>Listen</button>}
          <span role="status">{said}</span>
        </Glass>
      )}
    </main>
  );
}
