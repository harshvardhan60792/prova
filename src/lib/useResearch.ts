"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Check, Claim, Draft, Paper, Passage, Report, SubQuestion } from "./types";

export type Phase = "idle" | "plan" | "search" | "read" | "write" | "check" | "fix" | "done" | "error";

export interface Research {
  phase: Phase;
  question: string;
  plan: SubQuestion[];
  papers: Paper[];
  passages: Passage[];
  chunkCount: number;
  draft: Draft | null;
  checks: Record<string, Check>;
  revised: Record<string, string>;
  note: string;
  error: string;
  /** Which agent was working when something failed. */
  failedAt: Phase | null;
  saved: boolean;
}

const EMPTY: Research = {
  phase: "idle", question: "", plan: [], papers: [], passages: [], chunkCount: 0, draft: null,
  checks: {}, revised: {}, note: "", error: "", failedAt: null, saved: false,
};

async function call<T>(path: string, body: unknown, signal: AbortSignal): Promise<T> {
  const res = await fetch(`/api/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = await res.json().catch(() => ({ error: "The server did not answer properly. Try again." }));
  if (!res.ok) throw new Error(data.error ?? "Something broke. Try again.");
  return data as T;
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("stopped", "AbortError"));
    }, { once: true });
  });

export const allClaims = (draft: Draft | null): Claim[] => draft?.sections.flatMap((s) => s.claims) ?? [];

export function useResearch() {
  const [state, setState] = useState<Research>(EMPTY);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);

  const begin = useCallback((question: string, saved: boolean) => {
    job.current?.abort();
    const ctrl = new AbortController();
    job.current = ctrl;
    setState({ ...EMPTY, question, saved, phase: "plan" });
    const set = (patch: Partial<Research>) => {
      if (!ctrl.signal.aborted) setState((s) => ({ ...s, ...patch }));
    };
    return { signal: ctrl.signal, set };
  }, []);

  /** Shows verdicts one at a time so a person can follow the Checker's decisions. */
  const reveal = async (list: Check[], set: (p: Partial<Research>) => void, signal: AbortSignal, before: Record<string, Check>) => {
    const shown = { ...before };
    for (const c of list) {
      shown[c.claimId] = c;
      set({ checks: { ...shown } });
      await wait(c.verdict === "unsupported" ? 3400 : 550, signal);
    }
    return shown;
  };

  const start = useCallback(async (question: string) => {
    const { signal, set } = begin(question, false);
    try {
      const { plan } = await call<{ plan: SubQuestion[] }>("plan", { question }, signal);
      if (!plan.length) {
        set({ phase: "error", failedAt: "plan", error: "That is not something research papers can answer. Try a question about how or why something works." });
        return;
      }
      set({ plan, phase: "search" });

      const { papers, problems } = await call<{ papers: Paper[]; problems: string[] }>("search", { plan }, signal);
      if (!papers.length) {
        set({
          phase: "error", failedAt: "search",
          error: problems.length ? `${problems.join(" and ")} did not answer. Try again in a minute.` : "No papers matched. Try more common words.",
        });
        return;
      }
      set({ papers, phase: "read", note: problems.length ? `${problems.join(" and ")} did not answer, so this uses the other source.` : "" });

      const [found] = await Promise.all([
        call<{ passages: Passage[]; chunkCount: number }>("retrieve", { plan, papers }, signal),
        wait(2600, signal), // long enough to read the board
      ]);
      if (!found.passages.length) throw new Error("The papers had no text we could use. Try another question.");
      set({ ...found, phase: "write" });

      const { draft } = await call<{ draft: Draft }>("write", { question, plan, papers, passages: found.passages }, signal);
      if (!allClaims(draft).length) throw new Error("The Writer found nothing to say from these papers. Try another question.");
      set({ draft, phase: "check" });

      const first = await call<{ checks: Check[] }>("check", { claims: allClaims(draft), passages: found.passages }, signal);
      const shown = await reveal(first.checks, set, signal, {});

      const weak = first.checks.filter((c) => c.verdict === "weak");
      if (weak.length) {
        set({ phase: "fix" });
        const byId = new Map(allClaims(draft).map((c) => [c.id, c]));
        const { claims } = await call<{ claims: Claim[] }>("revise", {
          items: weak.map((w) => ({ claim: byId.get(w.claimId), reason: w.reason })),
          passages: found.passages,
        }, signal);
        const second = await call<{ checks: Check[] }>("check", { claims, passages: found.passages }, signal);
        const text = new Map(claims.map((c) => [c.id, c.text]));
        const fixed: Draft = {
          ...draft,
          sections: draft.sections.map((s) => ({ ...s, claims: s.claims.map((c) => ({ ...c, text: text.get(c.id) ?? c.text })) })),
        };
        const revised = Object.fromEntries(
          claims.filter((c) => c.text !== byId.get(c.id)?.text).map((c) => [c.id, byId.get(c.id)!.text]),
        );
        set({ draft: fixed, revised });
        await reveal(second.checks, set, signal, shown);
      }
      set({ phase: "done" });
    } catch (e) {
      if (signal.aborted) return;
      const message = e instanceof TypeError ? "No connection to the server. Check your internet and try again." : (e as Error).message;
      setState((s) => ({ ...s, phase: "error", failedAt: s.phase, error: message }));
    }
  }, [begin]);

  /** Plays back a report that was made earlier. Uses no AI and no internet search. */
  const replay = useCallback(async (r: Report) => {
    const { signal, set } = begin(r.question, true);
    try {
      await wait(900, signal);
      set({ plan: r.plan, phase: "search" });
      await wait(700, signal);
      set({ papers: r.papers, phase: "read" });
      await wait(3200, signal);
      set({ passages: r.passages, phase: "write" });
      await wait(2200, signal);
      set({ draft: r.draft, phase: "check", revised: r.revised });
      await wait(700, signal);
      await reveal(r.checks, set, signal, {});
      set({ phase: "done" });
    } catch {
      /* stopped by the visitor */
    }
  }, [begin]);

  const reset = useCallback(() => {
    job.current?.abort();
    setState(EMPTY);
  }, []);

  return { state, start, replay, reset };
}
