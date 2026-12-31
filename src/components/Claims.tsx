"use client";

import { useState } from "react";
import type { Check, Claim, Paper, Passage } from "@/lib/types";
import Quoted from "./Quoted";

const LABEL = { supported: "Verified in source", weak: "Partly supported", unsupported: "Removed" } as const;

export default function ClaimRow({ claim, check, passages, papers, cite, before, speaking, voice, lead, inline, build, refining }: {
  claim: Claim; check?: Check; passages: Passage[]; papers: Paper[]; cite: Map<string, number>;
  before?: string; build?: string; refining?: boolean; speaking?: boolean; voice?: string; lead?: boolean; inline?: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (check?.verdict === "unsupported") return null;
  const sources = claim.passageIds.flatMap((id) => passages.find((p) => p.id === id) ?? []);
  const nums = [...new Set(sources.flatMap((p) => cite.get(p.paperId) ?? []))];
  return (
    <div className="claim" data-claim={claim.id} data-voice={voice ?? claim.id} data-verdict={check?.verdict ?? "waiting"} data-build={build} data-kind={build ? (lead ? "Answer" : "Claim") : undefined} data-refining={refining ? "" : undefined} data-speaking={speaking || undefined} data-lead={lead || undefined} data-inline={inline || undefined}>
      <p><span className="claim-text">{claim.text}</span>{nums.length > 0 && <span className="cites">{nums.map((n) => <button key={n} disabled={!check} aria-label={`Show source ${n}`} onClick={() => setOpen(!open)}>{n}</button>)}</span>}</p>
      {check && (
        <>
          <button className="why" aria-expanded={open} onClick={() => setOpen(!open)}>{LABEL[check.verdict]}{before ? ", revised" : ""}</button>
          {open && (
            <div className="evidence">
              <p>{check.reason}</p>
              {before && <p>Original wording: <s>{before}</s></p>}
              {sources.map((s) => {
                const paper = papers.find((p) => p.id === s.paperId);
                return (
                  <blockquote key={s.id}>
                    <Quoted text={s.text} quote={check.quote} />
                    <footer>{paper?.url ? <a href={paper.url} target="_blank" rel="noreferrer">{paper.title}</a> : paper?.title}</footer>
                  </blockquote>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
