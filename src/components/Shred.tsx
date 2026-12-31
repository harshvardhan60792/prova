"use client";

import { useEffect, useRef } from "react";
import Shredder from "@/vendor/react-bits/Shredder";

export interface Slip { id: string; text: string }

/** Feeds each rejected claim into the shredder. */
export default function Shred({ slips, onShred }: { slips: Slip[]; onShred: (id: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const next = slips.at(-1)?.id;
  useEffect(() => {
    if (!next) return;
    // The component shreds a focused row on Delete, so we press that key for it.
    const t = setTimeout(() => {
      root.current?.querySelector(`[data-slip="${next}"]`)?.parentElement
        ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }));
    }, 700);
    return () => clearTimeout(t);
  }, [next]);
  return (
    <div ref={root} className="shred">
      <Shredder
        items={slips} width={340} height={340} inset={14} fallHeight={170} gap={52} feedSpeed={64} stripWidth={10}
        slitColor="#060b33" color="#ffffff" onShred={(s) => onShred(s.id)}
        renderItem={(s) => <div className="slip" data-slip={s.id}>{s.text}</div>}
      />
    </div>
  );
}
