"use client";

import { useRef } from "react";
import type { Paper } from "@/lib/types";

/** A paper card that tilts toward the cursor with a moving glare. */
export default function SourceCard({ paper, n, lit }: { paper: Paper; n: number; lit: boolean }) {
  const el = useRef<HTMLAnchorElement>(null);
  return (
    <a
      ref={el}
      id={`source-${n}`}
      className="source"
      data-lit={lit || undefined}
      href={paper.url}
      target="_blank"
      rel="noreferrer"
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" || !el.current) return;
        const b = el.current.getBoundingClientRect();
        const x = (e.clientX - b.left) / b.width;
        const y = (e.clientY - b.top) / b.height;
        el.current.style.cssText = `--rx:${(0.5 - y) * 12}deg;--ry:${(x - 0.5) * 14}deg;--gx:${x * 100}%;--gy:${y * 100}%;--g:1`;
      }}
      onPointerLeave={() => { if (el.current) el.current.style.cssText = ""; }}
    >
      <span className="source-n">{n}</span>
      <span>
        <strong>{paper.title}</strong>
        <span className="source-meta">
          {paper.authors[0] ?? "Unknown author"}{paper.authors.length > 1 ? " and others" : ""}, {paper.year}. {paper.source}
        </span>
      </span>
    </a>
  );
}
