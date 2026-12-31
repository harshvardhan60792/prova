"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import Shredder from "@/vendor/react-bits/Shredder";

export interface Slip { id: string; text: string }

/** Feeds each rejected claim into the shredder. */
export default function Shred({ slips, onShred }: { slips: Slip[]; onShred: (id: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const next = slips.at(-1)?.id;
  const giveUp = useEffectEvent((id: string) => onShred(id));
  useEffect(() => {
    if (!next) return;
    // The component shreds a focused row on Delete, so we press that key for it.
    const t = setTimeout(() => {
      root.current?.querySelector(`[data-slip="${next}"]`)?.parentElement
        ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }));
    }, 700);
    // If the browser pauses the animation, move on, so the machine never sits in front of the sources.
    const late = setTimeout(() => giveUp(next), 9000);
    return () => { clearTimeout(t); clearTimeout(late); };
  }, [next]);
  return (
    <div ref={root} className="shred">
      <Shredder
        items={slips} width={340} height={340} inset={14} fallHeight={170} gap={52} feedSpeed={64} stripWidth={10}
        slitColor="#19191c" color="#ffffff" onShred={(s) => onShred(s.id)}
        renderItem={(s) => <div className="slip" data-slip={s.id}>{s.text}</div>}
      />
    </div>
  );
}
