import { XMLParser } from "fast-xml-parser";
import type { Paper, SubQuestion } from "./types";

const PER_SOURCE = 5;
const TIMEOUT = 12_000;

const clean = (s: unknown) =>
  String(s ?? "")
    // Block tags separate words; inline ones like <i> and <sub> do not.
    .replace(/<\/?(?:h\d|p|div|br|li|ul|sec|title)\b[^>]*>/gi, " ")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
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
}

export function parseEuropePmc(json: { resultList?: { result?: EpmcResult[] } }): Paper[] {
  return (json.resultList?.result ?? [])
    .map((r): Paper => ({
      id: `epmc:${r.source}-${r.id}`,
      title: clean(r.title).replace(/\.$/, ""),
      authors: clean(r.authorString).replace(/\.$/, "").split(", ").filter(Boolean),
      year: r.pubYear ?? "",
      url: `https://europepmc.org/article/${r.source}/${r.id}`,
      abstract: clean(r.abstractText),
      source: "Europe PMC",
    }))
    .filter((p) => p.abstract.length > 200);
}

async function get(url: string): Promise<Response> {
  const res = await fetch(url, {
    headers: { "User-Agent": "paper-trail/1.0" },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res;
}

async function searchArxiv(keywords: string): Promise<Paper[]> {
  const query = words(keywords).map((w) => `all:${w}`).join(" AND ");
  const params = new URLSearchParams({ search_query: query, max_results: String(PER_SOURCE), sortBy: "relevance" });
  return parseArxiv(await (await get(`https://export.arxiv.org/api/query?${params}`)).text());
}

async function searchEuropePmc(keywords: string): Promise<Paper[]> {
  const params = new URLSearchParams({
    query: `${words(keywords).join(" AND ")} AND HAS_ABSTRACT:Y`,
    format: "json",
    resultType: "core",
    pageSize: String(PER_SOURCE),
  });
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

export async function searchPapers(plan: SubQuestion[]): Promise<{ papers: Paper[]; problems: string[] }> {
  const problems = new Set<string>();
  const guard = async (job: () => Promise<Paper[]>, name: string) => {
    try {
      return await job();
    } catch {
      problems.add(name);
      return [];
    }
  };
  const europe = Promise.all(plan.map((q) => guard(() => searchEuropePmc(q.keywords), "Europe PMC")));
  // arXiv asks for one request at a time with a pause between them.
  const arxiv = (async () => {
    const out: Paper[][] = [];
    for (const [i, q] of plan.entries()) {
      if (i) await new Promise((r) => setTimeout(r, 3000));
      out.push(await guard(() => searchArxiv(q.keywords), "arXiv"));
    }
    return out;
  })();
  const [a, e] = await Promise.all([arxiv, europe]);
  return { papers: dedupe(plan.flatMap((_, i) => [...e[i], ...a[i]])), problems: [...problems] };
}
