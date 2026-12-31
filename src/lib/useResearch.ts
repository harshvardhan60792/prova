"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { allClaims, citedPapers } from "./report";
import { ENOUGH, shortlisted } from "./screen";
import type { Check, Claim, Draft, FollowUp, Mode, Paper, Passage, Report, Study, SubQuestion } from "./types";

export type Phase = "idle" | "plan" | "search" | "read" | "write" | "check" | "fix" | "done" | "error";

export interface Research {
  phase: Phase;
  question: string;
  mode: Mode;
  createdAt: string;
  followUps: FollowUp[];
  following: boolean;
  followError: string;
  plan: SubQuestion[];
  papers: Paper[];
  passages: Passage[];
  chunkCount: number;
  draft: Draft | null;
  checks: Record<string, Check>;
  revised: Record<string, string>;
  note: string;
  yesNo: boolean;
  studies: Study[];
  /** Study details are still being read. The report itself is ready. */
  studying: boolean;
  next: string[];
  /** Opened from a link, so it was made in someone else's browser. */
  shared: boolean;
  error: string;
  /** On a second, wider search after the first found nothing useful. */
  wider: boolean;
  /** Papers found but set aside as off topic. */
  dropped: string[];
}

const EMPTY: Research = {
  phase: "idle", question: "", mode: "ask", createdAt: "", followUps: [], following: false, followError: "", plan: [], papers: [], passages: [], chunkCount: 0, draft: null,
  checks: {}, revised: {}, note: "", yesNo: false, studies: [], studying: false, next: [], shared: false, error: "", wider: false, dropped: [],
};

async function call<T>(path: string, body: unknown, signal: AbortSignal): Promise<T> {
  const send = () => fetch(`/api/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  // One dropped connection or server hiccup should not throw away a report that is nearly done.
  let res = await send().catch((e) => { if (signal.aborted) throw e; return null; });
  if (!res || [500, 502, 504].includes(res.status)) {
    await wait(1500, signal);
    res = await send();
  }
  const data = await res.json().catch(() => ({ error: "The service is temporarily unavailable. Please try again." }));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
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

/** What a visitor asked for on the home page. */
export interface Request { question: string; mode: Mode; pdfs: Paper[]; search: boolean; recent: boolean; strong: boolean }

const strip = (papers: Paper[]) => papers.map((p) => ({ ...p, abstract: "" }));

export const toReport = (s: Research): Report => ({
  question: s.question, mode: s.mode, createdAt: s.createdAt, plan: s.plan, papers: s.papers, passages: s.passages,
  draft: s.draft!, checks: Object.values(s.checks), revised: s.revised, followUps: s.followUps, yesNo: s.yesNo, studies: s.studies, next: s.next,
});

export function useResearch(onSave: (r: Report) => void) {
  const [state, setState] = useState<Research>(EMPTY);
  const save = useRef(onSave);
  useEffect(() => { save.current = onSave; }, [onSave]);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);

  // Save when a report finishes and after each follow-up.
  const { phase, followUps, studies } = state;
  const kept = useRef<unknown[]>([]);
  useEffect(() => {
    // Opening an old report changes nothing, so it is not saved again or moved to the top.
    if (phase !== "done" || (kept.current[0] === followUps && kept.current[1] === studies)) return;
    kept.current = [followUps, studies];
    save.current(toReport(state));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, followUps, studies]);

  const begin = useCallback((req: Request) => {
    job.current?.abort();
    const ctrl = new AbortController();
    job.current = ctrl;
    setState({ ...EMPTY, question: req.question, mode: req.mode, createdAt: new Date().toISOString(), phase: "plan" });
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
      await wait(c.verdict === "unsupported" ? 3200 : 520, signal);
    }
    return shown;
  };

  const start = useCallback(async (req: Request) => {
    const { signal, set } = begin(req);
    const { question, mode, pdfs, recent, strong } = req;
    const searching = req.search || !pdfs.length;
    /** One full pass, up to a written draft. Returns null when the studies found do not answer the question. */
    const attempt = async (tried: string[], before: Paper[] = []) => {
      const { plan, yesNo, topic } = await call<{ plan: SubQuestion[]; yesNo: boolean; topic: string }>("plan", { question, mode, tried }, signal);
      if (!plan.length) {
        throw new Error("This one is outside published research. Try a question about how or why something works.");
      }
      set({ plan, yesNo, phase: searching ? "search" : "read", papers: searching ? [] : pdfs });

      const { papers: foundPapers, problems } = searching
        ? await call<{ papers: Paper[]; problems: string[] }>("search", { plan, topic, recent, strong }, signal)
        : { papers: [], problems: [] };
      // A second search adds to what was useful the first time.
      const had = new Set(foundPapers.map((p) => p.id));
      const papers = [...pdfs, ...before.filter((p) => !had.has(p.id)), ...foundPapers];
      if (!papers.length) {
        if (!tried.length && !problems.length) return { plan };
        throw new Error(problems.length ? `${problems.join(" and ")} is not responding. Please try again in a minute.` : `No matching studies. Try broader terms${recent || strong ? ", or turn off the search filters" : ""}.`);
      }
      set({ papers, phase: "read", note: problems.length ? `${problems.join(" and ")} was unavailable, so this report uses the remaining source.` : "" });

      const [screened] = await Promise.all([
        // Screening improves the report but is not essential, so a failure here keeps every paper.
        searching
          ? call<{ useful: string[]; close: string[] }>("screen", { question, papers: strip(papers.filter((p) => p.source !== "Your PDF")) }, signal)
            .catch((e) => { if (signal.aborted) throw e; return { useful: papers.map((p) => p.id), close: [] }; })
          : { useful: papers.map((p) => p.id), close: [] },
        wait(2600, signal), // long enough for the papers to line up
      ]);
      const good = papers.filter((p) => screened.useful.includes(p.id));
      if (!tried.length && !pdfs.length && good.length < ENOUGH) return { plan, good };
      const chosen = shortlisted(papers, screened.useful, screened.close);
      const keep = new Set(chosen.map((p) => p.id));
      set({ dropped: papers.filter((p) => !keep.has(p.id)).map((p) => p.id) });
      if (!chosen.length) return { plan };
      const [found] = await Promise.all([
        call<{ passages: Passage[]; chunkCount: number }>("retrieve", { plan, papers: chosen }, signal),
        wait(keep.size < papers.length ? 2200 : 600, signal), // time to see the off-topic papers go
      ]);
      if (!found.passages.length) return { plan };
      set({ ...found, phase: "write" });

      const [{ draft, next }] = await Promise.all([
        call<{ draft: Draft; next: string[] }>("write", { question, mode, plan, papers: strip(chosen), passages: found.passages }, signal),
        wait(2600, signal),
      ]);
      if (!draft.sections.length) return { plan };
      return { plan, yesNo, papers: chosen, found, draft, next };
    };
    try {
      let got = await attempt([]);
      if (!got.draft) {
        // The first words were wrong for this topic. Search once more with different ones.
        set({ phase: "plan", wider: true, plan: [], papers: searching ? [] : pdfs, passages: [], dropped: [] });
        got = await attempt(got.plan.map((q) => q.keywords), got.good);
      }
      if (!got.draft) throw new Error("No study we found answers this directly.");
      const { yesNo, papers, found, draft, next } = got;
      set({ draft, next, papers, phase: "check" }); // off-topic papers are left behind here

      const [first] = await Promise.all([
        call<{ checks: Check[] }>("check", { claims: allClaims(draft), passages: found.passages }, signal),
        wait(3400, signal), // the report is typed out before any verdict appears on it
      ]);
      const shown = await reveal(first.checks, set, signal, {});

      let last: [Draft, Record<string, Check>] | null = null;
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
          answer: { ...draft.answer, text: text.get(draft.answer.id) ?? draft.answer.text },
          sections: draft.sections.map((s) => ({ ...s, claims: s.claims.map((c) => ({ ...c, text: text.get(c.id) ?? c.text })) })),
        };
        const revised = Object.fromEntries(
          claims.filter((c) => c.text !== byId.get(c.id)?.text).map((c) => [c.id, byId.get(c.id)!.text]),
        );
        set({ draft: fixed, revised });
        last = [fixed, await reveal(second.checks, set, signal, shown)];
      }
      let final = draft;
      let verdicts = shown;
      if (last) [final, verdicts] = last;
      set({ phase: "done", studying: true });
      // The report is already usable. Study details arrive a moment later, and it is fine if they do not.
      const cited = citedPapers({ draft: final, checks: verdicts, passages: found.passages, followUps: [], papers }).slice(0, 12);
      const extra = cited.length
        ? await call<{ studies: Study[] }>("studies", { question, mode, yesNo, papers: cited.map((p) => ({ ...p, abstract: p.abstract.slice(0, 3000) })) }, signal).catch(() => null)
        : null;
      set({ studying: false, ...(extra ? { studies: extra.studies } : {}) });
    } catch (e) {
      if (signal.aborted) return;
      const message = e instanceof TypeError ? "You appear to be offline. Check your connection and try again." : (e as Error).message;
      set({ phase: "error", error: message });
    }
  }, [begin]);

  /** Opens a report that was saved earlier. */
  const open = useCallback((r: Report, shared = false) => {
    job.current?.abort();
    const studies = r.studies ?? [];
    kept.current = [r.followUps, studies];
    setState({ ...EMPTY, ...r, yesNo: r.yesNo ?? false, studies, next: r.next ?? [], shared, checks: Object.fromEntries(r.checks.map((c) => [c.claimId, c])), phase: "done" });
  }, []);

  /** Resolves to true when the answer arrived, so the box can be cleared. */
  const follow = useCallback(async (question: string): Promise<boolean> => {
    const ctrl = new AbortController();
    job.current = ctrl;
    setState((s) => ({ ...s, following: true, followError: "" }));
    try {
      const answer = await call<FollowUp>("follow", { topic: state.question, question, papers: state.papers }, ctrl.signal);
      if (ctrl.signal.aborted) return false;
      setState((s) => ({ ...s, following: false, followUps: [...s.followUps, answer] }));
      return true;
    } catch (e) {
      if (!ctrl.signal.aborted) setState((s) => ({ ...s, following: false, followError: e instanceof TypeError ? "You appear to be offline. Check your connection and try again." : (e as Error).message }));
      return false;
    }
  }, [state.question, state.papers]);

  const reset = useCallback(() => {
    job.current?.abort();
    setState(EMPTY);
  }, []);

  return { state, start, open, follow, reset };
}
