import type { Research } from "./useResearch";
import { apa } from "./cite";

/** The report as an editable Word document. */
export async function toWord(r: Research, cite: Map<string, number>): Promise<Blob> {
  const d = await import("docx");
  const draft = r.draft!;
  const line = (text: string, opts: object = {}, para: object = {}) => new d.Paragraph({ spacing: { after: 140 }, ...para, children: [new d.TextRun({ text, ...opts })] });
  const nums = (ids: string[], from: typeof r.passages) => [...new Set(ids.flatMap((id) => cite.get(from.find((p) => p.id === id)?.paperId ?? "") ?? []))].join(", ");
  const claim = (c: { text: string; passageIds: string[] }, weak: boolean, from = r.passages) =>
    new d.Paragraph({ spacing: { after: 140 }, children: [new d.TextRun(c.text), new d.TextRun(` [${nums(c.passageIds, from)}]${weak ? " (partly supported)" : ""}`)] });
  const head = (text: string) => new d.Paragraph({ text, heading: d.HeadingLevel.HEADING_2, spacing: { before: 280, after: 100 } });
  const verdict = (id: string) => r.checks[id]?.verdict;

  const cellOf = (text: string, bold = false) => new d.TableCell({ margins: { top: 60, bottom: 60, left: 90, right: 90 }, children: [new d.Paragraph({ children: [new d.TextRun({ text, bold, size: 18 })] })] });
  const papers = [...cite.keys()].flatMap((id) => r.papers.find((p) => p.id === id) ?? []);
  const table = r.studies.length ? [head("Studies compared"), new d.Table({
    width: { size: 100, type: d.WidthType.PERCENTAGE },
    rows: [
      new d.TableRow({ tableHeader: true, children: ["Study", "Design", "Studied", "Finding"].map((t) => cellOf(t, true)) }),
      ...papers.flatMap((p) => { const s = r.studies.find((x) => x.paperId === p.id); return s ? [new d.TableRow({ children: [`[${cite.get(p.id)}] ${p.title} (${p.year})`, s.design || p.kind || "", s.people, s.finding].map((t) => cellOf(t)) })] : []; }),
    ],
  })] : [];

  const doc = new d.Document({
    creator: "Prova", title: draft.title,
    styles: { default: { document: { run: { font: "Calibri", size: 23 } } } },
    sections: [{ children: [
      new d.Paragraph({ text: draft.title, heading: d.HeadingLevel.TITLE }),
      line(r.question, { italics: true }),
      ...(verdict(draft.answer.id) === "unsupported" ? [] : [new d.Paragraph({ spacing: { after: 200 }, children: [new d.TextRun({ text: draft.answer.text, bold: true }), new d.TextRun(` [${nums(draft.answer.passageIds, r.passages)}]`)] })]),
      ...draft.sections.flatMap((s) => {
        const kept = s.claims.filter((c) => verdict(c.id) !== "unsupported");
        return kept.length ? [head(s.heading), ...kept.map((c) => claim(c, verdict(c.id) === "weak"))] : [];
      }),
      ...r.followUps.flatMap((f) => {
        const kept = f.claims.filter((c) => f.checks.find((k) => k.claimId === c.id)?.verdict !== "unsupported");
        return kept.length ? [head(f.question), ...kept.map((c) => claim(c, f.checks.find((k) => k.claimId === c.id)?.verdict === "weak", f.passages))] : [];
      }),
      ...table,
      head("References"),
      ...papers.map((p, i) => line(`[${i + 1}] ${apa(p)}`)),
      line("Prepared by Prova from published abstracts and verified by AI, which can make mistakes. Consult the original studies before relying on this report.", { italics: true, size: 18 }, { spacing: { before: 280 } }),
    ] }],
  });
  return d.Packer.toBlob(doc);
}
