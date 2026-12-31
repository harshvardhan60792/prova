"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { apa, bibtex, csv, ris } from "@/lib/cite";
import { allClaims, numberPapers } from "@/lib/report";
import { toReport, type Research } from "@/lib/useResearch";
import Balance from "./Balance";
import ClaimRow from "./Claims";
import Glass from "./Glass";
import Menu from "./Menu";
import Pages from "./Pages";
import { scrollPage } from "./SmoothScroll";
import Shred from "./Shred";
import Studies from "./Studies";

export default function Reading({ r, onFollow, onHome }: { onHome: () => void; r: Research; onFollow: (q: string) => Promise<boolean> }) {
  const draft = r.draft!;
  const sheet = useRef<HTMLElement>(null);
  const [gone, setGone] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [ask, setAsk] = useState("");
  const [said, setSaid] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const claims = useMemo(() => allClaims(draft), [draft]);
  const checking = r.phase === "check" || r.phase === "fix";

  const cite = useMemo(() => numberPapers({ draft, checks: r.checks, passages: r.passages, followUps: r.followUps }), [draft, r.checks, r.passages, r.followUps]);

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

  // The shredder takes the place of the sources only while it has a claim to destroy.
  const [shredding, setShredding] = useState(false);
  const busy = pending.length > 0;
  useEffect(() => {
    const t = setTimeout(() => setShredding(busy), busy ? 0 : 1100);
    return () => clearTimeout(t);
  }, [busy]);

  // While claims are being verified, the page reads along: it moves through the
  // claims still waiting and opens the source behind each one.
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (!checking) return;
    const t = setInterval(() => setBeat((b) => b + 1), 1500);
    return () => clearInterval(t);
  }, [checking]);
  const waiting = checking ? claims.filter((c) => (r.phase === "fix" ? r.checks[c.id]?.verdict === "weak" : !r.checks[c.id])) : [];
  const verifying = waiting.length ? waiting[beat % waiting.length].id : null;
  const latest = Object.keys(r.checks).at(-1);
  const started = r.phase === "check" && latest !== undefined;
  const focus = checking ? (started ? latest : verifying ?? draft.answer.id) : active;
  const current = claims.find((c) => c.id === focus);
  const firstPaper = r.passages.find((p) => p.id === current?.passageIds[0])?.paperId;
  const openLeaf = Math.max(0, leaves.findIndex((l) => l.paper.id === firstPaper));
  const kept = (ids: { id: string }[]) => ids.some((c) => r.checks[c.id]?.verdict !== "unsupported");

  // Messages clear themselves, so an old one is never mistaken for a new one.
  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(""), 5000);
    return () => clearTimeout(t);
  }, [said]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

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
  const listen = () => {
    speechSynthesis.cancel();
    if (speaking) { setSpeaking(false); return; }
    // Short pieces, because some browsers stop partway through a long one.
    const parts = [draft.title, ...claims.filter((c) => r.checks[c.id]?.verdict !== "unsupported").map((c) => c.text)];
    parts.forEach((t, i) => {
      const u = new SpeechSynthesisUtterance(t);
      if (i === parts.length - 1) u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      speechSynthesis.speak(u);
    });
    setSpeaking(true);
  };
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
    const t = setTimeout(() => setBuilding(false), 3800);
    return () => clearTimeout(t);
  }, [building]);
  const [live] = useState(checking);
  const block = (id: string) => (live ? id : undefined);
  const checked = Object.keys(r.checks).length;

  const row = { passages: r.passages, papers: r.papers, cite };
  return (
    <main className="reading">
      <article className="sheet" ref={sheet} onClick={jump} data-building={building || undefined}>
        {r.shared && <p className="shared">Shared report. It was made in another person's browser, so check the sources or <button onClick={onHome}>research it yourself</button>.</p>}
        <p className="asked">{r.question}</p>
        <h1 data-build={block("title")} data-kind="Title">{draft.title}</h1>
        <ClaimRow {...row} lead build={block("A")} refining={r.phase === "fix" && r.checks[draft.answer.id]?.verdict === "weak"} claim={draft.answer} check={r.checks[draft.answer.id]} before={r.revised[draft.answer.id]} active={active === draft.answer.id} scan={!started && verifying === draft.answer.id} />
        <p className="tally" role="status">
          {r.phase === "check" ? (started ? `${Object.keys(r.checks).length} of ${claims.length} claims checked` : `Comparing ${claims.length} claims with their sources`)
            : r.phase === "fix" ? "Refining partly supported claims"
            : `${good} of ${claims.length} claims verified.${rejected.length ? ` ${rejected.length} removed.` : ""}`}
        </p>
        {!checking && <Balance studies={r.studies} papers={r.papers} mode={r.mode} cite={cite} />}
        {draft.sections.map((s) => kept(s.claims) && (
          <section key={s.subQuestionId + s.heading}>
            <h2 data-build={block(`h${s.subQuestionId}${s.heading}`)} data-kind="Heading">{s.heading}</h2>
            {s.claims.map((c) => <ClaimRow key={c.id} {...row} build={block(c.id)} refining={r.phase === "fix" && r.checks[c.id]?.verdict === "weak"} claim={c} check={r.checks[c.id]} before={r.revised[c.id]} active={active === c.id} scan={!started && verifying === c.id} />)}
          </section>
        ))}

        {r.followUps.map((f, i) => (
          <section key={i} className="follow">
            <h2>{f.question}</h2>
            {f.claims.map((c) => <ClaimRow key={c.id} inline claim={c} check={f.checks.find((k) => k.claimId === c.id)} passages={f.passages} papers={r.papers} cite={cite} />)}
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
            <p className="limits">{r.note} Prova reviews the abstracts of published studies. AI verification can make mistakes, so consult the original study before relying on a result.</p>
          </>
        )}
      </article>

      <aside>
        <div className="side" data-show={shredding ? "shredder" : "pages"}>
          <div className="side-shred" inert={!shredding}>
            <Shred slips={pending.map((c) => ({ id: c.id, text: c.text }))} onShred={(id) => setGone((g) => [...g, id])} />
          </div>
          <div className="side-pages" inert={shredding}>
            <Pages leaves={leaves} active={openLeaf} passages={current ? r.passages.filter((p) => current.passageIds.includes(p.id)) : []} check={current && r.checks[current.id]} />
          </div>
        </div>
      </aside>

      {checking && (
        <Glass className="tools crew-bar">
          <div aria-hidden="true"><i /><i /><i /><i /></div>
          <p aria-hidden="true">{building && !checked ? "Building your report" : !checked ? "Comparing with sources" : r.phase === "fix" ? "Refining claims" : `${checked} of ${claims.length} claims checked`}</p>
          <progress max={claims.length} value={checked} aria-label="Claims checked" />
        </Glass>
      )}
      {!checking && (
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
          {"speechSynthesis" in window && <button onClick={listen}>{speaking ? "Stop" : "Listen"}</button>}
          <span role="status">{said}</span>
        </Glass>
      )}
    </main>
  );
}
