"use client";

import { useRef, useState } from "react";
import type { Mode, Paper } from "@/lib/types";
import Glass from "./Glass";

export interface AskOptions { question: string; mode: Mode; pdfs: Paper[]; search: boolean; recent: boolean; strong: boolean }

const HINT: Record<Mode, string> = {
  ask: "Does sleep improve memory?",
  claim: "Coffee stunts your growth",
};

export default function Ask({ id, value, onChange, onStart, children }: {
  children?: React.ReactNode;
  id: string; value: AskOptions; onChange: (v: AskOptions) => void; onStart: (v: AskOptions) => void;
}) {
  const [problem, setProblem] = useState("");
  const [reading, setReading] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const set = (p: Partial<AskOptions>) => { setProblem(""); onChange({ ...value, ...p }); };

  const go = () => {
    if (value.question.trim().length < 8) {
      const what = value.mode === "ask" ? "question" : "claim";
      setProblem(value.question.trim() ? `Add a little more detail to your ${what}.` : `Enter a ${what} to begin.`);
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
      if (pdfs.length === 3) { notes.push("You can add up to three PDFs."); break; }
      try {
        const { paper, cut } = await readPdf(f);
        if (!pdfs.some((p) => p.id === paper.id)) pdfs.push(paper);
        if (cut) notes.push(`${paper.title} is a long document. The opening section will be used.`);
      } catch (e) {
        notes.push((e as Error).message);
      }
    }
    onChange({ ...value, pdfs });
    setProblem(notes.join(" "));
    setReading(false);
  };

  return (
    <Glass className="ask">{children}<form onSubmit={(e) => { e.preventDefault(); go(); }}>
      <div className="modes" role="group" aria-label="What to do" data-mode={value.mode}>
        <button type="button" aria-pressed={value.mode === "ask"} onClick={() => set({ mode: "ask" })}>Ask</button>
        <button type="button" aria-pressed={value.mode === "claim"} onClick={() => set({ mode: "claim" })}>Fact-check</button>
      </div>
      <div className="field">
        <label className="sr" htmlFor={id}>{value.mode === "ask" ? "Your question" : "The claim to fact-check"}</label>
        <textarea
          id={id} ref={box} rows={2} maxLength={300} value={value.question} placeholder={HINT[value.mode]}
          onChange={(e) => set({ question: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } }}
        />
        <button className="btn go">{value.mode === "ask" ? "Research" : "Verify"}</button>
      </div>
      <div className="extras">
        <label className="file">
          <input type="file" accept="application/pdf,.pdf" multiple onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
          {reading ? "Importing" : "Add PDFs"}
        </label>
        <label className="switch"><input type="checkbox" role="switch" checked={value.recent} onChange={(e) => set({ recent: e.target.checked })} />Last five years</label>
        <label className="switch"><input type="checkbox" role="switch" checked={value.strong} onChange={(e) => set({ strong: e.target.checked })} />Reviews and trials only</label>
        {value.pdfs.length > 0 && (
          <label className="switch"><input type="checkbox" role="switch" checked={value.search} onChange={(e) => set({ search: e.target.checked })} />Include published studies</label>
        )}
      </div>
      {value.pdfs.length > 0 && (
        <ul className="pdfs">
          {value.pdfs.map((p) => (
            <li key={p.id}>{p.title}<button type="button" aria-label={`Remove ${p.title}`} onClick={() => set({ pdfs: value.pdfs.filter((x) => x.id !== p.id) })}>Remove</button></li>
          ))}
        </ul>
      )}
      {value.pdfs.length > 0 && <p className="privacy">Text from your PDFs is processed by our server and Groq, our AI provider. Please avoid confidential files.</p>}
      <p className="problem" role="status">{problem}</p>
    </form></Glass>
  );
}
