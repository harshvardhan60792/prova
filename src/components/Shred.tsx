"use client";

import { useEffect, useRef } from "react";
import Shredder from "@/vendor/react-bits/Shredder";

export interface Slip { id: string; text: string }

/** Feeds each rejected claim into the shredder. Visitors can also drag one in. */
export default function Shred({ slips, shredded, onShred }: { slips: Slip[]; shredded: number; onShred: (id: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const next = slips.at(-1)?.id;

  useEffect(() => {
    if (!next) return;
    // The component shreds a focused row on Delete, so we press that key for it.
    const t = setTimeout(() => {
      root.current?.querySelector(`[data-slip="${next}"]`)?.parentElement
        ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }));
    }, 650);
    return () => clearTimeout(t);
  }, [next]);

  return (
    <div ref={root} className="shred">
      <Shredder
        items={slips}
        width={300}
        height={262}
        inset={10}
        fallHeight={130}
        feedSpeed={62}
        stripWidth={9}
        slitColor="#050a24"
        color="#16235c"
        onShred={(s) => onShred(s.id)}
        renderItem={(s) => <div className="slip" data-slip={s.id}>{s.text}</div>}
      />
      <div className="pile" aria-hidden="true">
        {Array.from({ length: Math.min(shredded, 6) * 14 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 61.8) % 97}%`, height: 18 + ((i * 13) % 34) + Math.floor(i / 14) * 5, rotate: `${((i * 53) % 110) - 55}deg` }} />
        ))}
      </div>
    </div>
  );
}
