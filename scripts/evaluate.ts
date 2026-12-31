/**
 * Runs real questions through the real agents and records what happened.
 *   npx tsx scripts/evaluate.ts            all questions not done yet
 *   npx tsx scripts/evaluate.ts 5          at most 5 more
 * Every finished report is stored in evaluation/reports.json, so a run that
 * stops at the free limit carries on from there next time.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { runChecker, runPlanner, runReader, runReviser, runWriter } from "../src/lib/agents";
import { embed } from "../src/lib/embed";
import { AppError, MODELS } from "../src/lib/llm";
import { searchPapers } from "../src/lib/papers";
import { retrieve } from "../src/lib/retrieve";
import type { Check, Report } from "../src/lib/types";

const QUESTIONS = [
  "Does sleep help people remember what they study?",
  "How do large language models make up false facts, and can it be reduced?",
  "Does caffeine improve exam performance?",
  "Can plants warn each other about insects?",
  "How do microplastics affect human health?",
  "Does listening to music help people concentrate?",
  "Why do satellites need error-correcting codes?",
  "Can machine learning detect cancer earlier than doctors?",
  "Does meditation change the brain?",
  "How does air pollution affect children's learning?",
  "What makes some batteries lose capacity over time?",
  "Do video games improve reaction time?",
  "How can cities reduce traffic jams with smart signals?",
  "Does intermittent fasting help with weight loss?",
  "How do bees find their way home?",
  "Can yoga reduce back pain?",
  "Why is it hard to detect deepfake videos?",
  "Does social media use harm teenagers' sleep?",
  "How do solar panels lose efficiency in heat?",
  "Can wearable sensors predict falls in older people?",
];

type Timed = Report & { seconds: number; firstChecks: Check[] };
const DIR = "evaluation";
const FILE = `${DIR}/reports.json`;
mkdirSync(DIR, { recursive: true });
const done: Timed[] = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : [];

async function research(question: string): Promise<Timed> {
  const t0 = Date.now();
  const { plan, yesNo, topic } = await runPlanner(question);
  if (!plan.length) throw new Error("planner refused");
  const { papers, problems } = await searchPapers(plan, undefined, false, topic);
  if (!papers.length) throw new Error(`no papers (${problems.join(", ") || "none matched"})`);
  const { passages } = await retrieve(plan, papers, embed);
  const written = await runWriter(question, plan, papers, passages);
  let draft = written.draft;
  const claims = [draft.answer, ...draft.sections.flatMap((s) => s.claims)];
  const firstChecks = await runChecker(claims, passages);
  let checks = firstChecks;
  const revised: Record<string, string> = {};
  const weak = firstChecks.filter((c) => c.verdict === "weak");
  if (weak.length) {
    const byId = new Map(claims.map((c) => [c.id, c]));
    const fixed = await runReviser(weak.map((w) => ({ claim: byId.get(w.claimId)!, reason: w.reason })), passages);
    const again = new Map((await runChecker(fixed, passages)).map((c) => [c.claimId, c]));
    const text = new Map(fixed.map((c) => [c.id, c.text]));
    for (const c of fixed) if (c.text !== byId.get(c.id)!.text) revised[c.id] = byId.get(c.id)!.text;
    draft = { ...draft, answer: fixed.find((c) => c.id === draft.answer.id) ?? draft.answer, sections: draft.sections.map((s) => ({ ...s, claims: s.claims.map((c) => ({ ...c, text: text.get(c.id) ?? c.text })) })) };
    checks = firstChecks.map((c) => again.get(c.claimId) ?? c);
  }
  const seconds = Math.round((Date.now() - t0) / 1000);
  const kept = new Set([draft.answer, ...draft.sections.flatMap((s) => s.claims)].filter((c) => checks.find((k) => k.claimId === c.id)?.verdict !== "unsupported").flatMap((c) => c.passageIds));
  const cited = new Set(passages.filter((p) => kept.has(p.id)).map((p) => p.paperId));
  const studies = await runReader(question, papers.filter((p) => cited.has(p.id)), yesNo);
  const used = new Set(passages.map((p) => p.paperId));
  return {
    yesNo, studies, next: written.next,
    mode: "ask", followUps: [], question, createdAt: new Date().toISOString(), plan, passages, draft, checks, revised, firstChecks,
    papers: papers.filter((p) => used.has(p.id)),
    seconds,
  };
}

function summary(): string {
  const count = (pick: (r: Timed) => Check[], v: string) => done.flatMap(pick).filter((c) => c.verdict === v).length;
  const total = done.flatMap((r) => r.checks).length || 1;
  const row = (name: string, pick: (r: Timed) => Check[]) =>
    `| ${name} | ${["supported", "weak", "unsupported"].map((v) => `${count(pick, v)} (${Math.round((count(pick, v) / total) * 100)}%)`).join(" | ")} |`;
  return `# Test results

${done.length} questions, ${total} claims. Writer: \`${MODELS.writer[0]}\`. Checker: \`${MODELS.checker[0]}\`.

| | Supported | Weak | Not supported |
|---|---|---|---|
${row("First draft", (r) => r.firstChecks)}
${row("After weak claims were fixed", (r) => r.checks)}

These verdicts come from the app's own Checker (an AI plus a quote check in code), not from a person reading every paper.

| Question | Claims | Supported at the end | Shredded | Seconds |
|---|---|---|---|---|
${done.map((r) => `| ${r.question} | ${r.checks.length} | ${r.checks.filter((c) => c.verdict === "supported").length} | ${r.checks.filter((c) => c.verdict === "unsupported").length} | ${r.seconds} |`).join("\n")}
`;
}

async function main() {
  const limit = Number(process.argv[2]) || QUESTIONS.length;
  const only = process.argv[3]?.toLowerCase();
  const todo = QUESTIONS.filter((q) => !only || q.toLowerCase().includes(only)).filter((q) => !done.some((r) => r.question === q)).slice(0, limit);
  for (const q of todo) {
    try {
      const r = await research(q);
      done.push(r);
      writeFileSync(FILE, JSON.stringify(done, null, 1));
      writeFileSync(`${DIR}/RESULTS.md`, summary());
      const n = (v: string) => r.checks.filter((c) => c.verdict === v).length;
      console.log(`${r.seconds}s  ${q}  supported ${n("supported")} weak ${n("weak")} shredded ${n("unsupported")}`);
    } catch (e) {
      console.log(`FAILED  ${q}  ${(e as Error).message}`);
      if (e instanceof AppError && e.status === 429) break;
    }
  }
}
main();
