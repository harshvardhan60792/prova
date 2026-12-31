import type { Check, Draft, Paper, Passage } from "./types";

// The PDF's built-in font only has Western letters, so spell out the common extras.
const SWAP: Record<string, string> = {
  "≥": ">=", "≤": "<=", "≈": "~", "−": "-", "–": "-", "—": "-", "‐": "-", "‑": "-", "“": '"', "”": '"', "‘": "'", "’": "'", "…": "...",
  "α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "κ": "kappa", "μ": "mu", "θ": "theta", "σ": "sigma", "\u00a0": " ", "\u2009": " ", "\u202f": " ",
};
export const plain = (s: string) =>
  [...s].map((c) => SWAP[c] ?? c).join("").normalize("NFC").replace(/[^\x20-\xff]/g, "?");

export async function savePdf(
  question: string, draft: Draft, checks: Record<string, Check>, papers: Paper[], passages: Passage[], cite: Map<string, number>,
) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const M = 56;
  const W = doc.internal.pageSize.getWidth() - M * 2;
  const bottom = doc.internal.pageSize.getHeight() - M;
  let y = M;
  const put = (text: string, size: number, opts: { bold?: boolean; gap?: number; color?: string; url?: string } = {}) => {
    doc.setFont("helvetica", opts.bold ? "bold" : "normal").setFontSize(size).setTextColor(opts.color ?? "#1d1d1f");
    for (const line of doc.splitTextToSize(plain(text), W) as string[]) {
      if (y + size > bottom) { doc.addPage(); y = M; }
      y += size * 1.4;
      if (opts.url) doc.textWithLink(line, M, y, { url: opts.url });
      else doc.text(line, M, y);
    }
    y += opts.gap ?? 0;
  };
  const paperOf = new Map(passages.map((p) => [p.id, p.paperId]));
  put(draft.title, 20, { bold: true, gap: 4 });
  put(question, 11, { color: "#62626a", gap: 14 });
  if (checks[draft.answer.id]?.verdict !== "unsupported") put(draft.answer.text, 13, { bold: true, gap: 14 });
  for (const s of draft.sections) {
    const kept = s.claims.filter((c) => checks[c.id]?.verdict !== "unsupported");
    if (!kept.length) continue;
    put(s.heading, 14, { bold: true, gap: 4 });
    for (const c of kept) {
      const nums = [...new Set(c.passageIds.map((id) => cite.get(paperOf.get(id) ?? "")))].filter(Boolean).join(", ");
      put(`${c.text} [${nums}]${checks[c.id]?.verdict === "weak" ? " (weak support)" : ""}`, 11, { gap: 6 });
    }
    y += 8;
  }
  put("Papers", 14, { bold: true, gap: 4 });
  for (const [id, n] of cite) {
    const p = papers.find((x) => x.id === id);
    if (p) put(`${n}. ${p.authors.slice(0, 3).join(", ")}${p.authors.length > 3 ? " and others" : ""} (${p.year || "no date"}). ${p.title}. ${p.url}`, 9.5, { gap: 4, url: p.url || undefined });
  }
  y += 8;
  put("Prepared by Paper Trail from published abstracts and verified by AI, which can make mistakes. Consult the original studies before relying on this report.", 9, { color: "#62626a" });
  doc.save("paper-trail-report.pdf");
}
