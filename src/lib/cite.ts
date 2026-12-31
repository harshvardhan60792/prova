import type { Paper } from "./types";

const names = (p: Paper) => (p.authors.length ? p.authors : ["Unknown author"]);

export function plainCitation(p: Paper): string {
  const a = names(p);
  const who = a.length > 6 ? `${a.slice(0, 6).join(", ")}, et al.` : a.join(", ");
  return `${who}${who.endsWith(".") ? "" : "."} (${p.year || "n.d."}). ${p.title}. ${p.source === "Your PDF" ? "PDF." : `${p.source}. ${p.url}`}`;
}

export function bibtex(p: Paper): string {
  const key = `${(names(p)[0].match(/\p{L}{2,}/gu)?.pop() ?? "paper").toLowerCase()}${p.year}${(p.title.match(/[A-Za-z]{4,}/)?.[0] ?? "").toLowerCase()}`;
  const safe = (s: string) => s.replace(/[{}\\]/g, "").replace(/([&%$#_])/g, "\\$1");
  return `@misc{${key.normalize("NFKD").replace(/[^a-z0-9]/g, "")},
  title = {${safe(p.title)}},
  author = {${names(p).map(safe).join(" and ")}},
  year = {${p.year}}${p.source === "Your PDF" ? "" : `,\n  url = {${p.url}}`}
}`;
}
