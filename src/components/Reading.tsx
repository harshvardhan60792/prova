"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { bibtex, plainCitation } from "@/lib/cite";
import { savePdf } from "@/lib/pdf";
import { allClaims, type Research } from "@/lib/useResearch";
import ClaimRow from "./Claims";
import Glass from "./Glass";
import Pages from "./Pages";
import Shred from "./Shred";

export default function Reading({ r, onFollow }: { r: Research; onFollow: (q: string) => void }) {
  const draft = r.draft!;
  const sheet = useRef<HTMLElement>(null);
  const [gone, setGone] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [ask, setAsk] = useState("");
  const [copied, setCopied] = useState("");
  const claims = useMemo(() => allClaims(draft), [draft]);
  const checking = r.phase === "check" || r.phase === "fix";

  // Papers are numbered in the order the report first uses them.
  const cite = useMemo(() => {
    const paperOf = new Map([...r.passages, ...r.followUps.flatMap((f) => f.passages)].map((p) => [p.id + p.paperId, p.paperId]));
    const map = new Map<string, number>();
    const add = (ids: string[], passages: typeof r.passages) => ids.forEach((id) => {
      const p = passages.find((x) => x.id === id);
      if (p && paperOf.has(p.id + p.paperId) && !map.has(p.paperId)) map.set(p.paperId, map.size + 1);
    });
    claims.forEach((c) => add(c.passageIds, r.passages));
    r.followUps.forEach((f) => f.claims.forEach((c) => add(c.passageIds, f.passages)));
    return map;
  }, [claims, r.passages, r.followUps]);

  const leaves = useMemo(() => [...cite].flatMap(([id, n]) => { const paper = r.papers.find((p) => p.id === id); return paper ? [{ paper, n }] : []; }), [cite, r.papers]);
  const rejected = claims.filter((c) => r.checks[c.id]?.verdict === "unsupported");
  const good = claims.filter((c) => r.checks[c.id]?.verdict === "supported").length;
  const pending = rejected.filter((c) => !gone.includes(c.id));

  // The claim nearest the reading line decides which page is open.
  useEffect(() => {
    if (checking) return;
    let queued = 0;
    const pick = () => {
      queued = 0;
      const rows = [...(sheet.current?.querySelectorAll<HTMLElement>("[data-claim]:not([data-inline])") ?? [])];
      if (!rows.length) return;
      const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
      const line = innerHeight * 0.36;
      const best = scrollY < 8 ? rows[0] : end && rows.at(-1)!.getBoundingClientRect().bottom < innerHeight * 0.5 ? rows.at(-1)! : rows.reduce((a, b) => {
        const gap = (e: HTMLElement) => { const q = e.getBoundingClientRect(); return Math.abs(q.top + q.height / 2 - line); };
        return gap(b) < gap(a) ? b : a;
      });
      setActive(best.dataset.claim ?? null);
    };
    const on = () => { queued ||= requestAnimationFrame(pick); };
    on();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => { cancelAnimationFrame(queued); removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, [checking, draft]);

  const current = claims.find((c) => c.id === active);
  const firstPaper = r.passages.find((p) => p.id === current?.passageIds[0])?.paperId;
  const openLeaf = Math.max(0, leaves.findIndex((l) => l.paper.id === firstPaper));
  const kept = (ids: { id: string }[]) => ids.some((c) => r.checks[c.id]?.verdict !== "unsupported");

  const copy = async (kind: "Citations" | "BibTeX") => {
    const f = kind === "BibTeX" ? bibtex : plainCitation;
    try {
      await navigator.clipboard.writeText(leaves.map((l) => f(l.paper)).join("\n\n"));
      setCopied(`${kind} copied`);
    } catch {
      setCopied("Copying is blocked by your browser. Save the PDF for the full source list.");
    }
  };

  const row = { passages: r.passages, papers: r.papers, cite };
  return (
    <main className="reading">
      <article className="sheet" ref={sheet}>
        <p className="asked">{r.question}</p>
        <h1>{draft.title}</h1>
        <ClaimRow {...row} lead claim={draft.answer} check={r.checks[draft.answer.id]} before={r.revised[draft.answer.id]} active={active === draft.answer.id} />
        <p className="tally" role="status">
          {r.phase === "check" ? `Verifying claim ${Math.min(claims.length, Object.keys(r.checks).length + 1)} of ${claims.length}`
            : r.phase === "fix" ? "Refining partly supported claims"
            : `${good} of ${claims.length} claims verified.${rejected.length ? ` ${rejected.length} removed.` : ""}`}
        </p>
        {draft.sections.map((s) => kept(s.claims) && (
          <section key={s.subQuestionId + s.heading}>
            <h2>{s.heading}</h2>
            {s.claims.map((c) => <ClaimRow key={c.id} {...row} claim={c} check={r.checks[c.id]} before={r.revised[c.id]} active={active === c.id} />)}
          </section>
        ))}

        {r.followUps.map((f, i) => (
          <section key={i} className="follow">
            <h2>{f.question}</h2>
            {f.claims.map((c) => <ClaimRow key={c.id} inline claim={c} check={f.checks.find((k) => k.claimId === c.id)} passages={f.passages} papers={r.papers} cite={cite} />)}
            {f.checks.every((c) => c.verdict === "unsupported") && <p>These studies do not provide a supported answer.</p>}
          </section>
        ))}

        {!checking && (
          <>
            <form className="more" onSubmit={(e) => { e.preventDefault(); if (ask.trim().length > 7 && !r.following) { onFollow(ask.trim()); setAsk(""); } }}>
              <label htmlFor="more">Ask a follow-up</label>
              <div><input id="more" value={ask} maxLength={300} onChange={(e) => setAsk(e.target.value)} placeholder="How large were these studies?" /><button className="btn" disabled={r.following || ask.trim().length < 8}>{r.following ? "Researching" : "Ask"}</button></div>
              <p role="status">{r.followError}</p>
            </form>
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
            <p className="limits">{r.note} Paper Trail reviews the abstracts of published studies. AI verification can make mistakes, so consult the original study before relying on a result.</p>
          </>
        )}
      </article>

      <aside>
        <div className="side" data-show={checking || pending.length ? "shredder" : "pages"}>
          <div className="side-shred" inert={!checking && !pending.length}>
            <Shred slips={pending.map((c) => ({ id: c.id, text: c.text }))} onShred={(id) => setGone((g) => [...g, id])} />
          </div>
          <div className="side-pages" inert={checking}>
            <Pages leaves={leaves} active={openLeaf} passages={current ? r.passages.filter((p) => current.passageIds.includes(p.id)) : []} check={current && r.checks[current.id]} />
          </div>
        </div>
      </aside>

      {!checking && (
        <Glass className="tools">
          <button className="btn" onClick={() => savePdf(r.question, draft, r.checks, r.papers, r.passages, cite)}>Save PDF</button>
          <button onClick={() => copy("Citations")}>Copy citations</button>
          <button onClick={() => copy("BibTeX")}>BibTeX</button>
          <span role="status">{copied}</span>
        </Glass>
      )}
    </main>
  );
}
