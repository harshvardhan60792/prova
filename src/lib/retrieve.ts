import { chunkText } from "./chunk";
import { cosine } from "./embed";
import type { Paper, Passage, SubQuestion } from "./types";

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
  const chunks = papers.flatMap((p) =>
    chunkText(p.abstract).map((text, i) => ({ id: `${p.id}#${i}`, paperId: p.id, title: p.title, text })),
  );
  if (!chunks.length || !plan.length) return { passages: [], chunkCount: 0 };

  // The title goes in front so a chunk saying "it improved recall" keeps its context.
  const searchable = chunks.map((c) => `${c.title}. ${c.text}`);
  const vectors = await embedFn([...plan.map((q) => q.question), ...searchable]);
  const chunkVectors = vectors.slice(plan.length);

  const passages: Passage[] = [];
  const used = new Set<string>();
  plan.forEach((q, qi) => {
    const meaning = chunkVectors.map((v) => cosine(vectors[qi], v));
    const words = bm25(`${q.question} ${q.keywords}`, searchable);
    const meaningRank = ranks(meaning);
    const wordRank = ranks(words);
    const fused = chunks
      .map((c, i) => ({
        c,
        i,
        score: 1 / (60 + meaningRank.get(i)!) + (words[i] > 0 ? 1 / (60 + wordRank.get(i)!) : 0),
      }))
      .sort((x, y) => y.score - x.score);

    const perPaper = new Map<string, number>();
    let taken = 0;
    for (const { c, i } of fused) {
      if (taken === perQuestion) break;
      const fromPaper = perPaper.get(c.paperId) ?? 0;
      // At most one passage per paper per question, so the report draws on several papers.
      if (used.has(c.id) || fromPaper >= 1) continue;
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
  return { passages, chunkCount: chunks.length };
}
