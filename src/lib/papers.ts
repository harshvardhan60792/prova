import { XMLParser } from "fast-xml-parser";
import type { Kind, Paper, SubQuestion } from "./types";

const PER_SOURCE = 5;
const PER_EUROPE = 8;
const TIMEOUT = 12_000;

const clean = (s: unknown) =>
  String(s ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    // Block tags separate words; inline ones like <i> and <sub> do not.
    .replace(/<\/?(?:h\d|p|div|br|li|ul|sec|title)\b[^>]*>/gi, " ")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/\s+/g, " ")
    .trim();

const words = (s: string) => (s.match(/[\p{L}\p{N}-]+/gu) ?? []).slice(0, 6);

export function parseArxiv(xml: string): Paper[] {
  const feed = new XMLParser({ ignoreAttributes: false, isArray: (n) => n === "entry" || n === "author" })
    .parse(xml)?.feed;
  return (feed?.entry ?? [])
    .map((e: Record<string, unknown>): Paper => {
      const id = clean(e.id).split("/abs/")[1]?.replace(/v\d+$/, "") ?? "";
      return {
        id: `arxiv:${id}`,
        title: clean(e.title),
        authors: ((e.author as { name: string }[]) ?? []).map((a) => clean(a.name)),
        year: clean(e.published).slice(0, 4),
        url: `https://arxiv.org/abs/${id}`,
        abstract: clean(e.summary),
        source: "arXiv",
        kind: "Preprint",
        doi: clean(e["arxiv:doi"]) || undefined,
        free: `https://arxiv.org/pdf/${id}`,
      };
    })
    .filter((p: Paper) => p.id !== "arxiv:" && p.abstract.length > 200);
}

interface EpmcResult {
  id: string;
  source: string;
  title?: string;
  authorString?: string;
  pubYear?: string;
  abstractText?: string;
  doi?: string;
  citedByCount?: number;
  journalInfo?: { journal?: { title?: string } };
  pubTypeList?: { pubType?: string[] };
  fullTextUrlList?: { fullTextUrl?: { availabilityCode?: string; documentStyle?: string; url?: string }[] };
}

/** The strongest description the database gives. Order matters: a meta-analysis is also a review. */
const KINDS: [RegExp, Kind][] = [
  [/meta-analysis/i, "Meta-analysis"], [/systematic review/i, "Systematic review"], [/guideline/i, "Guideline"],
  [/clinical trial|controlled trial/i, "Clinical trial"], [/review/i, "Review"], [/preprint/i, "Preprint"],
];
const kindOf = (types: string[]) => KINDS.find(([re]) => types.some((t) => re.test(t)))?.[1];
/** Withdrawn work must never count as evidence. */
const withdrawn = (types: string[], title: string) =>
  types.some((t) => /retract|expression of concern|withdrawn/i.test(t)) || /^\W*(retracted|withdrawn)\b/i.test(title);
/** A protocol describes a study that has not reported yet, so it has no findings to cite. */
const unfinished = (title: string) => /\bprotocol\b/i.test(title) && /\b(study|trial|review|protocol for|exercise)\b/i.test(title);

export function parseEuropePmc(json: { resultList?: { result?: EpmcResult[] } }): Paper[] {
  return (json.resultList?.result ?? [])
    .filter((r) => !withdrawn(r.pubTypeList?.pubType ?? [], clean(r.title)) && !unfinished(clean(r.title)))
    .map((r): Paper => ({
      id: `epmc:${r.source}-${r.id}`,
      title: clean(r.title).replace(/\.$/, ""),
      authors: clean(r.authorString).replace(/\.$/, "").split(", ").filter(Boolean),
      year: r.pubYear ?? "",
      url: `https://europepmc.org/article/${r.source}/${r.id}`,
      abstract: clean(r.abstractText),
      source: "Europe PMC",
      journal: clean(r.journalInfo?.journal?.title) || undefined,
      doi: r.doi,
      kind: kindOf([...(r.pubTypeList?.pubType ?? []), r.title?.match(/systematic review|meta-analysis|randomi[sz]ed controlled trial/i)?.[0] ?? ""]),
      citations: r.citedByCount,
      free: r.fullTextUrlList?.fullTextUrl?.filter((u) => (u.availabilityCode === "OA" || u.availabilityCode === "F") && /^https:/.test(u.url ?? ""))
        .sort((a, b) => Number(b.documentStyle === "html") - Number(a.documentStyle === "html"))[0]?.url,
    }))
    .filter((p) => p.abstract.length > 200);
}

async function get(url: string): Promise<Response> {
  const res = await fetch(url, {
    headers: { "User-Agent": "prova/1.0" },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res;
}

async function searchArxiv(keywords: string, since?: number): Promise<Paper[]> {
  const query = words(keywords).map((w) => `all:${w}`).join(" AND ")
    + (since ? ` AND submittedDate:[${since}01010000 TO ${new Date().getFullYear()}12312359]` : "");
  const params = new URLSearchParams({ search_query: query, max_results: String(PER_SOURCE), sortBy: "relevance" });
  const ask = () => get(`https://export.arxiv.org/api/query?${params}`);
  // arXiv turns visitors away for a moment when it is busy. Waiting once is usually enough.
  const res = await ask().catch(() => new Promise((r) => setTimeout(r, 3000)).then(ask));
  return parseArxiv(await res.text());
}

const STRONG = ["Meta-Analysis", "Systematic Review", "Randomized Controlled Trial", "Practice Guideline"];

/**
 * A mix of the closest matches, the best-known reviews and trials, and the most
 * cited work, because Europe PMC on its own leans towards papers too new for
 * anyone to have tested.
 */
async function searchEuropePmc(keywords: string, since?: number, strong = false): Promise<Paper[]> {
  const years = since ? ` AND FIRST_PDATE:[${since}-01-01 TO ${new Date().getFullYear()}-12-31]` : "";
  const only = strong ? ` AND (${STRONG.map((t) => `PUB_TYPE:"${t}"`).join(" OR ")})` : "";
  const find = async (query: string, size: number) => {
    const params = new URLSearchParams({ query, format: "json", resultType: "core", pageSize: String(size) });
    return parseEuropePmc(await (await get(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?${params}`)).json());
  };
  const about = `(${words(keywords).map((w) => `TITLE_ABS:${w}`).join(" AND ")} AND HAS_ABSTRACT:Y${years}${only})`;
  const strongest = strong ? "" : `${about.slice(0, -1)} AND (${STRONG.map((t) => `PUB_TYPE:"${t}"`).join(" OR ")}))`;
  const [close, cited, trusted] = await Promise.all([find(about, PER_SOURCE), find(`${about} sort_cited:y`, PER_SOURCE), strongest ? find(`${strongest} sort_cited:y`, 4) : []]);
  const best = dedupe([...close.slice(0, 3), ...trusted.slice(0, 3), ...cited, ...close]).slice(0, PER_EUROPE);
  if (best.length > 2) return best;
  // Too narrow: drop the last word, which matters least, before anything looser.
  const w = words(keywords);
  if (w.length > 2) return dedupe([...best, ...await searchEuropePmc(w.slice(0, -1).join(" "), since, strong)]).slice(0, PER_EUROPE);
  return best.length ? best : find(`${w.join(" AND ")} AND HAS_ABSTRACT:Y${years}${only}`, PER_SOURCE);
}

/** The best-known reviews and trials on the whole topic, so a report never misses the landmark work. */
async function searchLandmarks(topic: string, since?: number): Promise<Paper[]> {
  const w = words(topic);
  if (!w.length) return [];
  const years = since ? ` AND FIRST_PDATE:[${since}-01-01 TO ${new Date().getFullYear()}-12-31]` : "";
  const query = `(${w.map((x) => `TITLE:${x}`).join(" AND ")} AND HAS_ABSTRACT:Y${years} AND (${[...STRONG, "Review"].map((t) => `PUB_TYPE:"${t}"`).join(" OR ")})) sort_cited:y`;
  const params = new URLSearchParams({ query, format: "json", resultType: "core", pageSize: "6" });
  return parseEuropePmc(await (await get(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?${params}`)).json());
}

export function dedupe(papers: Paper[]): Paper[] {
  const seen = new Set<string>();
  return papers.filter((p) => {
    const key = p.title.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function searchPapers(plan: SubQuestion[], since?: number, strong = false, topic = ""): Promise<{ papers: Paper[]; problems: string[] }> {
  const problems = new Set<string>();
  const guard = async (job: () => Promise<Paper[]>, name: string) => {
    try {
      return await job();
    } catch (e) {
      console.error(name, (e as Error).message);
      problems.add(name);
      return [];
    }
  };
  const europe = Promise.all(plan.map((q) => guard(() => searchEuropePmc(q.keywords, since, strong), "Europe PMC")));
  // arXiv asks for one request at a time with a pause between them.
  const arxiv = (async () => {
    const out: Paper[][] = [];
    if (strong) return plan.map(() => []); // arXiv does not record study types
    for (const [i, q] of plan.entries()) {
      if (i) await new Promise((r) => setTimeout(r, 3000));
      out.push(await guard(() => searchArxiv(q.keywords, since), "arXiv"));
    }
    return out;
  })();
  const [a, e, top] = await Promise.all([arxiv, europe, guard(() => searchLandmarks(topic, since), "Europe PMC")]);
  return { papers: dedupe([...top, ...plan.flatMap((_, i) => [...e[i], ...a[i]])]).slice(0, 36), problems: [...problems] };
}
