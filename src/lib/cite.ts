import type { Paper, Study } from "./types";

const names = (p: Paper) => (p.authors.length ? p.authors : ["Unknown author"]);

/** "Saper RB" or "Ada B. Lovelace" becomes "Saper, R. B." or "Lovelace, A. B." */
export function apaName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return name;
  const last = parts.at(-1)!;
  // Europe PMC writes the surname first, then bare initials.
  const initialsLast = /^\p{Lu}{1,4}$/u.test(last) && parts[0].length > 1;
  const surname = initialsLast ? parts.slice(0, -1).join(" ") : last;
  const initials = initialsLast ? [...last] : parts.slice(0, -1).map((w) => [...w][0].toUpperCase());
  return /committee|group|consortium|society|college|network|collaborat/i.test(name) ? name : `${surname}, ${initials.map((i) => `${i}.`).join(" ")}`;
}

export function apa(p: Paper): string {
  const all = names(p).map(p.source === "Your PDF" ? (n) => n : apaName);
  const who = all.length > 20 ? `${all.slice(0, 19).join(", ")}, ... ${all.at(-1)}` : all.length > 1 ? `${all.slice(0, -1).join(", ")}, & ${all.at(-1)}` : all[0];
  const where = p.journal ?? (p.source === "Your PDF" ? "PDF" : p.source);
  return `${who}${who.endsWith(".") ? "" : "."} (${p.year || "n.d."}). ${p.title}${/[.?!]$/.test(p.title) ? "" : "."} ${where}.${p.doi ? ` https://doi.org/${p.doi}` : p.url ? ` ${p.url}` : ""}`;
}

export function bibtex(p: Paper): string {
  const surname = names(p)[0].match(/\p{L}{2,}/gu);
  const key = `${((p.source === "arXiv" ? surname?.pop() : surname?.[0]) ?? "paper").toLowerCase()}${p.year}${(p.title.match(/[A-Za-z]{4,}/)?.[0] ?? "").toLowerCase()}`;
  const safe = (s: string) => s.replace(/[{}\\]/g, "").replace(/([&%$#_])/g, "\\$1");
  const person = (n: string) => (p.source === "Your PDF" ? n : apaName(n));
  const fields = [
    ["title", safe(p.title)], ["author", names(p).map((n) => safe(person(n))).join(" and ")], ["year", p.year],
    ["journal", safe(p.journal ?? "")], ["doi", p.doi ?? ""], ["url", p.url],
  ].filter(([, v]) => v);
  return `@${p.journal ? "article" : "misc"}{${key.normalize("NFKD").replace(/[^a-z0-9]/g, "")},\n${fields.map(([k, v]) => `  ${k} = {${v}}`).join(",\n")}\n}`;
}

/** The format Zotero, Mendeley and EndNote import. */
export function ris(p: Paper): string {
  const person = (n: string) => (p.source === "Your PDF" ? n : apaName(n));
  const rows = [["TY", p.journal ? "JOUR" : "GEN"], ["TI", p.title], ...names(p).map((n) => ["AU", person(n)]), ["PY", p.year], ["JO", p.journal], ["DO", p.doi], ["UR", p.url]];
  return [...rows.filter(([, v]) => v).map(([k, v]) => `${k}  - ${v}`), "ER  - "].join("\r\n");
}

/** Quotes a cell and stops spreadsheet programs from running text that looks like a formula. */
const cell = (v: unknown) => `"${String(v ?? "").replace(/^([=+\-@\t])/, "'$1").replace(/"/g, '""')}"`;

export function csv(papers: Paper[], studies: Study[], yesNo: boolean): string {
  const head = ["No.", "Title", "Authors", "Year", "Journal", "Type", "Design", "Studied", "Finding", ...(yesNo ? ["Position"] : []), "Cited by", "DOI", "Link"];
  const rows = papers.map((p, i) => {
    const s = studies.find((x) => x.paperId === p.id);
    return [i + 1, p.title, p.authors.join("; "), p.year, p.journal ?? p.source, p.kind, s?.design, s?.people, s?.finding, ...(yesNo ? [s?.stance] : []), p.citations, p.doi, p.url];
  });
  return "\ufeff" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
