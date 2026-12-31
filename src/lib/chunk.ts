/**
 * RAG step 1: chunking.
 * Splits text into short overlapping windows of whole sentences, so each piece
 * holds one idea and no idea is cut in half at a boundary.
 */
export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .trim()
    // Split after . ! or ? when a new sentence starts, but not after common
    // abbreviations ("et al.", "e.g.", "vs.") or single initials.
    .split(/(?<!\b(?:et al|e\.g|i\.e|vs|approx|Fig|Dr|[A-Z])\.)(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .filter(Boolean);
}

export function chunkText(text: string, size = 3, overlap = 1): string[] {
  const sentences = splitSentences(text);
  if (sentences.length <= size) return sentences.length ? [sentences.join(" ")] : [];
  const chunks: string[] = [];
  const step = size - overlap;
  for (let i = 0; i < sentences.length; i += step) {
    chunks.push(sentences.slice(i, i + size).join(" "));
    if (i + size >= sentences.length) break;
  }
  return chunks;
}
