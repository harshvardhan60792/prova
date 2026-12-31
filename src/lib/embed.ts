import { initModel } from "@energetic-ai/embeddings";
import { modelSource } from "@energetic-ai/model-embeddings-en";

/**
 * RAG step 2: embeddings.
 * Turns each text into 512 numbers that describe its meaning. The model
 * (Universal Sentence Encoder) runs inside our own server, so it needs no key.
 */
let model: ReturnType<typeof initModel> | undefined;

export async function embed(texts: string[]): Promise<number[][]> {
  model ??= initModel(modelSource);
  const loaded = await model;
  const vectors: number[][] = [];
  // Small batches keep memory low on free hosting.
  for (let i = 0; i < texts.length; i += 32) {
    vectors.push(...(await loaded.embed(texts.slice(i, i + 32))));
  }
  return vectors;
}

/** 1 means the same direction (same meaning), 0 means unrelated. */
export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}
