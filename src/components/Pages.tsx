"use client";

import type { Check, Paper, Passage } from "@/lib/types";
import Quoted from "./Quoted";

export interface Leaf { paper: Paper; n: number }

/**
 * The papers as a bound stack. As you read down the report, it turns to the
 * paper behind the claim you are on and marks the words that back it.
 */
export default function Pages({ leaves, active, passages, check }: {
  leaves: Leaf[]; active: number; passages: Passage[]; check?: Check;
}) {
  return (
    <div className="pages">
      {leaves.map(({ paper, n }, i) => {
        const d = i - active;
        const cited = passages.filter((p) => p.paperId === paper.id);
        return (
          <article
            key={paper.id} className="leaf" aria-hidden={d !== 0} inert={d !== 0}
            data-side={d < 0 ? "turned" : d === 0 ? "open" : "under"}
            style={{ "--d": Math.min(Math.max(d, 0), 4), zIndex: d < 0 ? 100 + i : 60 - i } as React.CSSProperties}
          >
            <p className="leaf-n">Source {n} of {leaves.length}</p>
            <h3>{paper.title}</h3>
            <p className="leaf-by">{paper.authors.slice(0, 3).join(", ")}{paper.authors.length > 3 ? " and others" : ""}{paper.year && `, ${paper.year}`}. {paper.source}</p>
            <div className="leaf-text">
              {(cited.length ? cited : passages.slice(0, 0)).map((p) => <p key={p.id}><Quoted text={p.text} quote={check?.quote ?? ""} /></p>)}
            </div>
            {paper.url && <a href={paper.url} target="_blank" rel="noreferrer">View original study</a>}
          </article>
        );
      })}
    </div>
  );
}
