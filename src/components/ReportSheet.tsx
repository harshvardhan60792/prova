"use client";

import { useState } from "react";
import type { Research } from "@/lib/useResearch";
import type { Check, Claim, Passage } from "@/lib/types";

const LABEL = { supported: "Supported", weak: "Weak support", unsupported: "Not supported" } as const;

/** Marks the Checker's quote inside the passage, ignoring case and spacing. */
function Quoted({ text, quote }: { text: string; quote: string }) {
  const words = quote.match(/[\p{L}\p{N}]+/gu);
  if (!words) return <>{text}</>;
  const m = new RegExp(words.join("[^\\p{L}\\p{N}]+"), "iu").exec(text);
  if (!m) return <>{text}</>;
  return <>{text.slice(0, m.index)}<mark>{m[0]}</mark>{text.slice(m.index + m[0].length)}</>;
}

function ClaimRow({ claim, check, sources, nums, before, onLight }: {
  claim: Claim; check?: Check; sources: Passage[]; nums: number[]; before?: string; onLight: (n: number | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const verdict = check?.verdict;
  if (verdict === "unsupported") return null;
  return (
    <div className="claim" data-verdict={verdict ?? "waiting"}>
      <p>
        <span className="claim-text">{claim.text}</span>
        {nums.map((n) => (
          <a key={n} className="cite" href={`#source-${n}`} aria-label={`Paper ${n}`}
            onPointerEnter={() => onLight(n)} onPointerLeave={() => onLight(null)} onFocus={() => onLight(n)} onBlur={() => onLight(null)}>{n}</a>
        ))}
      </p>
      {check && verdict && (
        <>
          <button className="why" aria-expanded={open} onClick={() => setOpen(!open)}>
            {LABEL[verdict]}{before ? " after a fix" : ""}<span className="chev" aria-hidden="true" />
          </button>
          {open && (
            <div className="evidence">
              <p>{check.reason}</p>
              {before && <p><b>First version:</b> {before}</p>}
              {sources.map((s) => <blockquote key={s.id}><Quoted text={s.text} quote={check.quote} /></blockquote>)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function ReportSheet({ r, cite, onLight }: { r: Research; cite: Map<string, number>; onLight: (n: number | null) => void }) {
  if (!r.draft) return null;
  const byId = new Map(r.passages.map((p) => [p.id, p]));
  return (
    <article className="sheet">
      <h1>{r.draft.title}</h1>
      <p className="asked">{r.question}</p>
      {r.draft.sections.map((s) => (
        s.claims.some((c) => r.checks[c.id]?.verdict !== "unsupported") && (
          <section key={s.subQuestionId + s.heading}>
            <h2>{s.heading}</h2>
            {s.claims.map((c) => {
              const sources = c.passageIds.flatMap((id) => byId.get(id) ?? []);
              const nums = [...new Set(sources.flatMap((p) => cite.get(p.paperId) ?? []))];
              return <ClaimRow key={c.id} claim={c} check={r.checks[c.id]} sources={sources} nums={nums} before={r.revised[c.id]} onLight={onLight} />;
            })}
          </section>
        )
      ))}
    </article>
  );
}
