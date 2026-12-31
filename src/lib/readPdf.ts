import type { Paper } from "./types";

const MAX_TEXT = 55_000;

/** Reads the text of a PDF inside the browser. Only its text is sent on, not the file. */
export async function readPdf(file: File): Promise<{ paper: Paper; cut: boolean }> {
  if (file.size > 25 * 1024 * 1024) throw new Error("That PDF is over 25 MB. Try a smaller one.");
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerPort ??= new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  } catch {
    throw new Error("Could not open that file. Is it a PDF without a password?");
  }
  let text = "";
  for (let i = 1; i <= doc.numPages && text.length < MAX_TEXT; i++) {
    const page = await (await doc.getPage(i)).getTextContent();
    text += page.items.map((t) => ("str" in t ? t.str + (t.hasEOL ? "\n" : "") : "")).join("") + "\n";
  }
  // Join words split across lines, then lines into sentences.
  text = text.replace(/(\p{Ll})-\n(\p{Ll})/gu, "$1$2").replace(/\s+/g, " ").trim();
  if (text.length < 200) throw new Error("That PDF has no readable text. It may be a scan.");
  const title = file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").slice(0, 200) || "Your PDF";
  return {
    cut: text.length > MAX_TEXT,
    paper: {
      id: `pdf:${file.name.slice(0, 50)}:${file.size}`, title, authors: ["Your file"], year: "", url: "",
      abstract: text.slice(0, MAX_TEXT), source: "Your PDF",
    },
  };
}
