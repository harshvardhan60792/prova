import { chunkText } from "./chunk";
import { cosine } from "./embed";
import type { Paper, Passage, SubQuestion } from "./types";

/** Most chunks we turn into embeddings for one question. */
const MAX_EMBEDDED = 60;

const STOP = new Set(
  "a an and are as at be been but by can did do does for from had has have how in into is it its more most of on or our such than that the their them then there these they this to was we were what when which while who why will with would".split(" "),
);

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
}

/** BM25: classic keyword scoring. Rare words count more, long texts count less. */
export function bm25(query: string, docs: string[]): number[] {
  const tokens = docs.map(tokenize);
  const avg = tokens.reduce((n, t) => n + t.length, 0) / (docs.length || 1) || 1;
  const terms = [...new Set(tokenize(query))];
  const k1 = 1.4;
  const b = 0.75;
  const scores = docs.map(() => 0);
  for (const term of terms) {
    const df = tokens.filter((t) => t.includes(term)).length;
    if (!df) continue;
    const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
    tokens.forEach((t, i) => {
      const tf = t.filter((w) => w === term).length;
      scores[i] += (idf * tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * t.length) / avg));
    });
  }
  return scores;
}

function ranks(scores: number[]): Map<number, number> {
  const order = scores.map((s, i) => ({ s, i })).sort((x, y) => y.s - x.s);
  return new Map(order.map(({ i }, r) => [i, r + 1]));
}

/** Reciprocal Rank Fusion: adds 1 / (60 + rank) from the meaning list and the keyword list. */
function fuse(meaning: number[], words: number[]): { i: number; score: number }[] {
  const byMeaning = ranks(meaning);
  const byWords = ranks(words);
  return meaning
    .map((_, i) => ({ i, score: 1 / (60 + byMeaning.get(i)!) + (words[i] > 0 ? 1 / (60 + byWords.get(i)!) : 0) }))
    .sort((x, y) => y.score - x.score);
}

/** Reviews and trials outrank single studies, and well-used work outranks unread work. */
export function strength(p: Paper): number {
  const kind = { "Meta-analysis": 3, "Systematic review": 3, Guideline: 2.5, "Clinical trial": 2, Review: 1.5, Preprint: 0 }[p.kind ?? "Preprint"];
  return kind + Math.log10(1 + (p.citations ?? 0)) / 2;
}

/**
 * Shortlist: compares each question with paper titles (meaning) and full
 * abstracts (keywords) and keeps the best few papers. Titles are short, so this
 * is quick, and it saves embedding every abstract we found.
 */
function shortlist(plan: SubQuestion[], questions: number[][], papers: Paper[], titles: number[][], perQuestion: number): Paper[] {
  const texts = papers.map((p) => `${p.title}. ${p.abstract}`);
  const byStrength = ranks(papers.map(strength));
  const keep = new Set<number>();
  plan.forEach((q, qi) => {
    const order = fuse(titles.map((t) => cosine(questions[qi], t)), bm25(`${q.question} ${q.keywords}`, texts));
    // A third vote for the strength of the evidence, next to meaning and keywords.
    for (const o of order) o.score += 1 / (60 + byStrength.get(o.i)!);
    order.sort((x, y) => y.score - x.score).slice(0, perQuestion).forEach(({ i }) => keep.add(i));
  });
  // A PDF the visitor added is always read.
  return papers.filter((p, i) => keep.has(i) || p.source === "Your PDF");
}

/**
 * RAG step 3: retrieval.
 * Scores every chunk two ways (meaning and keywords), then merges the two
 * rankings with Reciprocal Rank Fusion: a chunk near the top of either list
 * scores well, and one near the top of both scores best.
 */
export async function retrieve(
  plan: SubQuestion[],
  papers: Paper[],
  embedFn: (texts: string[]) => Promise<number[][]>,
  perQuestion = 4,
): Promise<{ passages: Passage[]; chunkCount: number }> {
  if (!papers.length || !plan.length) return { passages: [], chunkCount: 0 };
  const first = await embedFn([...plan.map((q) => q.question), ...papers.map((p) => p.title)]);
  const questions = first.slice(0, plan.length);
  const best = shortlist(plan, questions, papers, first.slice(plan.length), perQuestion);

  let chunks = best.flatMap((p) =>
    chunkText(p.abstract).map((text, i) => ({ id: `${p.id}#${i}`, paperId: p.id, title: p.title, text })),
  );
  if (!chunks.length) return { passages: [], chunkCount: 0 };
  const chunkCount = chunks.length;
  // A long PDF can hold hundreds of chunks. Keep the best keyword matches so embedding stays quick.
  if (chunks.length > MAX_EMBEDDED) {
    const words = bm25(plan.map((q) => `${q.question} ${q.keywords}`).join(" "), chunks.map((c) => c.text));
    const keep = new Set(words.map((s, i) => ({ s, i })).sort((a, b) => b.s - a.s).slice(0, MAX_EMBEDDED).map((x) => x.i));
    chunks = chunks.filter((_, i) => keep.has(i));
  }
  const ownPdf = new Set(best.filter((p) => p.source === "Your PDF").map((p) => p.id));

  // The title goes in front so a chunk saying "it improved recall" keeps its context.
  const searchable = chunks.map((c) => `${c.title}. ${c.text}`);
  const chunkVectors = await embedFn(searchable);

  const paperRank = ranks(best.map(strength));
  const at = new Map(best.map((p, i) => [p.id, paperRank.get(i)!]));
  const solid = chunks.map((c) => at.get(c.paperId)!);

  const passages: Passage[] = [];
  const used = new Set<string>();
  plan.forEach((q, qi) => {
    const meaning = chunkVectors.map((v) => cosine(questions[qi], v));
    const words = bm25(`${q.question} ${q.keywords}`, searchable);
    const wordRank = ranks(words);
    const fused = fuse(meaning, words);
    // Half a vote here: among passages that fit equally well, the stronger study goes first.
    for (const f of fused) f.score += 0.5 / (60 + solid[f.i]);
    fused.sort((x, y) => y.score - x.score);

    const perPaper = new Map<string, number>();
    let taken = 0;
    // If you added a PDF, its best passage goes first so it always gets a say.
    const own = fused.find(({ i }) => ownPdf.has(chunks[i].paperId) && !used.has(chunks[i].id));
    const order = own ? [own, ...fused.filter((f) => f !== own)] : fused;
    for (const { i } of order) {
      const c = chunks[i];
      if (taken === perQuestion) break;
      const fromPaper = perPaper.get(c.paperId) ?? 0;
      // At most one passage per paper per question, so the report draws on several papers.
      // Your own PDFs are exempt, since you asked for them.
      if (used.has(c.id) || fromPaper >= (ownPdf.has(c.paperId) ? perQuestion : 1)) continue;
      used.add(c.id);
      perPaper.set(c.paperId, fromPaper + 1);
      taken++;
      passages.push({
        id: `P${passages.length + 1}`,
        paperId: c.paperId,
        text: c.text,
        subQuestionId: q.id,
        similarity: Math.round(meaning[i] * 1000) / 1000,
        keywordRank: words[i] > 0 ? wordRank.get(i)! : null,
      });
    }
  });
  return { passages, chunkCount };
}
