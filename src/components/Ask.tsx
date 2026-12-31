"use client";

import { useRef, useState } from "react";
import type { Mode, Paper } from "@/lib/types";

export interface AskOptions { question: string; mode: Mode; pdfs: Paper[]; search: boolean; recent: boolean }

const HINT: Record<Mode, string> = {
  ask: "Does sleep help people remember what they study?",
  claim: "Someone told me coffee stunts your growth",
};

export default function Ask({ id, value, onChange, onStart }: {
  id: string; value: AskOptions; onChange: (v: AskOptions) => void; onStart: (v: AskOptions) => void;
}) {
  const [problem, setProblem] = useState("");
  const [reading, setReading] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const set = (p: Partial<AskOptions>) => { setProblem(""); onChange({ ...value, ...p }); };

  const go = () => {
    if (value.question.trim().length < 8) {
      setProblem(value.mode === "ask" ? "Write your question first." : "Write the claim first.");
      box.current?.focus();
      return;
    }
    if (!reading) onStart({ ...value, question: value.question.trim() });
  };

  const add = async (files: File[]) => {
    if (!files.length) return;
    setReading(true);
    setProblem("");
    const { readPdf } = await import("@/lib/readPdf");
    const pdfs = [...value.pdfs];
    const notes: string[] = [];
    for (const f of files) {
      if (pdfs.length === 3) { notes.push("You can add up to 3 PDFs."); break; }
      try {
        const { paper, cut } = await readPdf(f);
        if (!pdfs.some((p) => p.id === paper.id)) pdfs.push(paper);
        if (cut) notes.push(`${paper.title} is long, so only the first part is used.`);
      } catch (e) {
        notes.push((e as Error).message);
      }
    }
    onChange({ ...value, pdfs });
    setProblem(notes.join(" "));
    setReading(false);
  };

  return (
    <form className="ask" onSubmit={(e) => { e.preventDefault(); go(); }}>
      <div className="modes" role="group" aria-label="What to do">
        <button type="button" aria-pressed={value.mode === "ask"} onClick={() => set({ mode: "ask" })}>Ask a question</button>
        <button type="button" aria-pressed={value.mode === "claim"} onClick={() => set({ mode: "claim" })}>Check a claim</button>
      </div>
      <div className="field">
        <label className="sr" htmlFor={id}>{value.mode === "ask" ? "Your question" : "The claim to check"}</label>
        <textarea
          id={id} ref={box} rows={2} maxLength={300} value={value.question} placeholder={HINT[value.mode]}
          onChange={(e) => set({ question: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } }}
        />
        <button className="btn go">{value.mode === "ask" ? "Research it" : "Check it"}</button>
      </div>
      <div className="extras">
        <label className="file">
          <input type="file" accept="application/pdf,.pdf" multiple onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
          {reading ? "Reading your PDF" : "Add your own PDFs"}
        </label>
        <label><input type="checkbox" checked={value.recent} onChange={(e) => set({ recent: e.target.checked })} /> Last 5 years only</label>
        {value.pdfs.length > 0 && (
          <label><input type="checkbox" checked={value.search} onChange={(e) => set({ search: e.target.checked })} /> Search published papers too</label>
        )}
      </div>
      {value.pdfs.length > 0 && (
        <ul className="pdfs">
          {value.pdfs.map((p) => (
            <li key={p.id}>{p.title}<button type="button" aria-label={`Remove ${p.title}`} onClick={() => set({ pdfs: value.pdfs.filter((x) => x.id !== p.id) })}>Remove</button></li>
          ))}
        </ul>
      )}
      {value.pdfs.length > 0 && <p className="privacy">The text of your PDF is sent to the server and to Groq to answer this question. Do not add private files.</p>}
      <p className="problem" role="status">{problem}</p>
    </form>
  );
}
