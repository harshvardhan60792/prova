"use client";

import { useEffect, useRef, useState } from "react";

export interface Item { label: string; note?: string; run: () => void }

/** A button that opens a short list of actions above it. */
export default function Menu({ label, items, quiet }: { label: string; items: Item[]; quiet?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("pointerdown", away);
    return () => removeEventListener("pointerdown", away);
  }, [open]);
  const keys = (e: React.KeyboardEvent) => {
    if (!open) return;
    const all = [...(root.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
      if (e.key === "Escape") root.current?.querySelector("button")?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      all[(at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
    }
  };
  return (
    <div className="menu" ref={root} onKeyDown={keys}>
      <button className={quiet ? undefined : "btn"} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && (
        <div role="menu" aria-label={label} className="menu-list">
          {items.map((i) => (
            <button key={i.label} role="menuitem" onClick={() => { setOpen(false); i.run(); }}>{i.label}{i.note && <span>{i.note}</span>}</button>
          ))}
        </div>
      )}
    </div>
  );
}
