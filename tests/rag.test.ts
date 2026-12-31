import { describe, expect, it } from "vitest";
import { chunkText, splitSentences } from "../src/lib/chunk";
import { cosine, embed } from "../src/lib/embed";
import { bm25, retrieve, strength } from "../src/lib/retrieve";
import { hideIds, plainText, quoteExists, strayFigures, settleVerdict } from "../src/lib/agents";
import { dedupe, parseArxiv, parseEuropePmc } from "../src/lib/papers";
import { apa, apaName, bibtex, csv, ris } from "../src/lib/cite";
import { pack, unpack } from "../src/lib/share";
import type { Paper, Passage, Report } from "../src/lib/types";

const paper = (id: string, title: string, abstract: string): Paper => ({
  id, title, abstract, authors: ["A"], year: "2020", url: "https://example.org", source: "arXiv",
});
const passage = (id: string, text: string): Passage => ({
  id, text, paperId: "x", subQuestionId: "Q1", similarity: 0.5, keywordRank: 1,
});

describe("chunking", () => {
  it("does not split on abbreviations or decimals", () => {
    expect(splitSentences("Smith et al. Found 3.5 units. It rose by 2.1 points. Done.")).toHaveLength(3);
  });
  it("overlaps by one sentence and loses nothing", () => {
    const chunks = chunkText("One a. Two b. Three c. Four d. Five e.");
    expect(chunks).toEqual(["One a. Two b. Three c.", "Three c. Four d. Five e."]);
  });
  it("handles empty and short text", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText("Only this.")).toEqual(["Only this."]);
  });
});

describe("retrieval", () => {
  it("cosine is 1 for the same direction and 0 for unrelated", () => {
    expect(cosine([1, 2], [2, 4])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });
  it("bm25 prefers the text with the rare word", () => {
    const s = bm25("caffeine effect", ["the effect of tea", "caffeine effect on mood", "effect sizes"]);
    expect(s[1]).toBeGreaterThan(s[0]);
  });
  it("finds the right paper with the real embedding model", async () => {
    const papers = [
      paper("gnn", "Molecule graphs", "Graph neural networks predict molecular properties. They scale well. Results beat baselines."),
      paper("sleep", "Overnight rest and recall", "Slow-wave rest strengthens new memories. Adults who rested recalled more words. The gain lasted a week."),
      paper("coffee", "Coffee prices", "Coffee prices rose in Brazil. Exports fell. Farmers changed crops."),
    ];
    const { passages } = await retrieve(
      [{ id: "Q1", question: "Does sleep help people remember?", keywords: "sleep memory" }], papers, embed, 1,
    );
    expect(passages[0].paperId).toBe("sleep");
  });
  it("returns nothing for no papers", async () => {
    expect((await retrieve([{ id: "Q1", question: "x", keywords: "x" }], [], embed)).passages).toEqual([]);
  });
});

describe("checker rules", () => {
  const src = [passage("P1", "Sleep was associated with better recall in 40 adults.")];
  const claim = { id: "C1", text: "Sleep helps recall.", passageIds: ["P1"] };
  it("accepts real quotes despite case and punctuation, rejects invented ones", () => {
    expect(quoteExists("sleep was Associated with better recall", src)).toBe(true);
    expect(quoteExists("sleep doubles recall in adults", src)).toBe(false);
    expect(quoteExists("", src)).toBe(false);
    expect(quoteExists("leep was associated with", src)).toBe(false);
  });
  it("downgrades 'supported' when the quote is made up", () => {
    const v = settleVerdict(claim, { verdict: "supported", reason: "ok", quote: "sleep doubles recall in adults" }, src);
    expect(v.verdict).toBe("weak");
  });
  it("rejects a claim with no real source", () => {
    expect(settleVerdict(claim, undefined, []).verdict).toBe("unsupported");
  });
});

describe("own PDFs", () => {
  it("always reads the PDF, takes several passages from it, and copes with a long one", async () => {
    const long = Array.from({ length: 300 }, (_, i) => `Filler sentence number ${i} about gardens.`).join(" ") + " Turbine blades crack after icing. Icing adds weight to turbine blades. Heated blades shed ice.";
    const pdf: Paper = { ...paper("pdf:x", "notes", long), source: "Your PDF" };
    const fake = async (t: string[]) => t.map((x) => [x.includes("blade") ? 1 : 0, 1]);
    const { passages, chunkCount } = await retrieve([{ id: "Q1", question: "Why do turbine blades crack?", keywords: "turbine blades icing" }], [pdf], fake, 4);
    expect(chunkCount).toBeGreaterThan(100);
    expect(passages.length).toBe(4);
    expect(passages[0].text).toContain("blades");
  });
});

describe("own PDF next to published papers", () => {
  it("keeps a passage from the PDF for every question, even when papers score higher", async () => {
    const pdf: Paper = { ...paper("pdf:y", "notes", "Gardens need water. Roses bloom in June. Tulips bloom in April. Lilies bloom in July. Soil matters."), source: "Your PDF" };
    const others = Array.from({ length: 6 }, (_, i) => paper(`o${i}`, `blade ${i}`, `Turbine blade number ${i} has ice.`));
    const fake = async (t: string[]) => t.map((x) => [/blade/i.test(x) ? 1 : 0, 0.1]);
    const { passages } = await retrieve([{ id: "Q1", question: "Do blades ice?", keywords: "blade ice" }], [...others, pdf], fake, 4);
    expect(passages.some((p) => p.paperId === "pdf:y")).toBe(true);
    expect(passages.length).toBe(4);
  });
});

describe("citations", () => {
  it("makes usable BibTeX and plain text", () => {
    const p = { ...paper("a", "Sleep & memory: 50% better", ""), authors: ["Shin JD", "Jadhav SP"] };
    expect(bibtex(p)).toContain("Sleep \\& memory: 50\\% better");
    expect(bibtex(p)).toMatch(/^@misc\{[a-z]+2020sleep,/);
    expect(apa(p)).toContain("Shin, J. D., & Jadhav, S. P. (2020). Sleep & memory: 50% better.");
  });
});

describe("paper parsing", () => {
  it("reads arXiv XML with one or many authors", () => {
    const abs = "Long abstract. ".repeat(20);
    const xml = `<feed><entry><id>http://arxiv.org/abs/2101.00001v2</id><published>2021-01-01T00:00:00Z</published><title>A &amp; B</title><summary>${abs}</summary><author><name>Ann Lee</name></author></entry></feed>`;
    expect(parseArxiv(xml)[0]).toMatchObject({ id: "arxiv:2101.00001", title: "A & B", authors: ["Ann Lee"], year: "2021" });
    expect(parseArxiv("<feed></feed>")).toEqual([]);
  });
  it("reads Europe PMC JSON and strips markup", () => {
    const r = parseEuropePmc({ resultList: { result: [{ id: "1", source: "MED", title: "&lt;i&gt;T&lt;/i&gt;.", authorString: "A B, C D.", pubYear: "2020", abstractText: `<h4>Aim</h4>${"word ".repeat(60)}` }] } });
    expect(r[0]).toMatchObject({ title: "T", authors: ["A B", "C D"] });
    expect(r[0].abstract).not.toContain("<");
    expect(parseEuropePmc({})).toEqual([]);
  });
  it("removes the same paper found twice", () => {
    expect(dedupe([paper("a", "Same Title", ""), paper("b", "same title.", "")])).toHaveLength(1);
  });
});

describe("quotes and reasons", () => {
  const p = { id: "P1", paperId: "a", subQuestionId: "Q1", text: "Sleep after study improved recall of words. The gain was smaller for pictures than for words.", score: 1 } as unknown as Passage;
  it("accepts a shortened quote only when every piece is real and in order", () => {
    expect(quoteExists("Sleep after study improved recall ... smaller for pictures than", [p])).toBe(true);
    expect(quoteExists("smaller for pictures than ... Sleep after study improved", [p])).toBe(false);
    expect(quoteExists("Sleep after study improved recall ... doubled every exam score", [p])).toBe(false);
    expect(quoteExists("Sleep after ... for words", [p])).toBe(false);
    expect(quoteExists("...", [p])).toBe(false);
  });
  it("hides internal ids from readers but keeps real terms", () => {
    expect(hideIds("P1 and P3 describe this.", ["P1", "P3"])).toBe("The source describe this.");
    expect(hideIds("Passage P1 states it.", ["P1"])).toBe("The source states it.");
    expect(hideIds("It covers the P300 wave.", ["P3"])).toBe("It covers the P300 wave.");
  });
});

describe("reference names", () => {
  it("handles both databases and group authors", () => {
    expect(apaName("Saper RB")).toBe("Saper, R. B.");
    expect(apaName("Ada B. Lovelace")).toBe("Lovelace, A. B.");
    expect(apaName("van der Berg J")).toBe("van der Berg, J.");
    expect(apaName("Cochrane Back Group")).toBe("Cochrane Back Group");
  });
  it("writes RIS and a spreadsheet that cannot run formulas", () => {
    const p = { ...paper("a", "=HYPERLINK(1)", ""), authors: ["Shin JD"] };
    expect(ris(p)).toMatch(/^TY {2}- GEN\r\nTI/);
    expect(ris(p).endsWith("ER  - ")).toBe(true);
    expect(csv([p], [], true)).toContain(`"'=HYPERLINK(1)"`);
  });
});

describe("invented figures", () => {
  const src = [{ id: "P1", paperId: "a", subQuestionId: "Q1", similarity: 1, keywordRank: 1, text: "Two trials with 1,200 adults found a 94.3% rate." }];
  it("spots numbers the source never gives", () => {
    expect(strayFigures("In 1200 adults over 2 trials the rate was 94.3%.", src)).toEqual([]);
    expect(strayFigures("The rate was 85% in 3 trials.", src)).toEqual([85, 3]);
  });
  it("lowers a verdict that rests on one", () => {
    const c = { id: "C1", text: "The rate was 99% in adults.", passageIds: ["P1"] };
    expect(settleVerdict(c, { verdict: "supported", reason: "Stated.", quote: "1,200 adults found a 94.3% rate" }, src).verdict).toBe("weak");
  });
});

describe("study quality", () => {
  const abs = "Long abstract. ".repeat(20);
  it("drops retracted papers and labels the rest", () => {
    const r = parseEuropePmc({ resultList: { result: [
      { id: "1", source: "MED", title: "Bad", abstractText: abs, pubTypeList: { pubType: ["Retracted Publication"] } },
      { id: "2", source: "MED", title: "RETRACTED: Worse", abstractText: abs },
      { id: "3", source: "MED", title: "Good", abstractText: abs, citedByCount: 9, pubTypeList: { pubType: ["Review", "Meta-Analysis"] } },
    ] } });
    expect(r.map((p) => [p.title, p.kind, p.citations])).toEqual([["Good", "Meta-analysis", 9]]);
    expect(strength(r[0])).toBeGreaterThan(strength({ ...r[0], kind: undefined }));
  });
});

describe("share links", () => {
  const passage = { id: "P1", paperId: "a", subQuestionId: "Q1", similarity: 1, keywordRank: 1, text: "Sleep improved recall." };
  const report: Report = {
    mode: "ask", question: "Does sleep help?", createdAt: "2026-12-31T00:00:00.000Z", followUps: [], revised: {}, plan: [{ id: "Q1", question: "Q", keywords: "k" }],
    papers: [{ ...paper("a", "Kept", "long"), url: "https://example.org" }, paper("b", "Not cited", "x")], passages: [passage],
    draft: { title: "T", answer: { id: "A", text: "Yes, it helps.", passageIds: ["P1"] }, sections: [] },
    checks: [{ claimId: "A", verdict: "supported", reason: "Stated.", quote: "" }],
  };
  it("survives the round trip with only the cited papers", async () => {
    const back = await unpack(await pack(report));
    expect(back.draft).toEqual(report.draft);
    expect(back.papers.map((p) => p.id)).toEqual(["a"]);
  });
  it("refuses harmful addresses and broken links", async () => {
    const bad = { ...report, papers: [{ ...report.papers[0], url: "javascript:alert(1)" }] };
    await expect(pack(bad).then(unpack)).rejects.toThrow();
    await expect(unpack("abc")).rejects.toThrow();
  });
});

import { sentences, score } from "../src/lib/speech";
import { shortlisted } from "../src/lib/screen";

describe("listening", () => {
  it("splits long text into short pieces without losing words", () => {
    const text = `Short one. ${"many words here, ".repeat(30)}end.`;
    const parts = sentences(text);
    expect(parts.every((p) => p.length <= 190)).toBe(true);
    expect(parts.join(" ").replace(/\s+/g, " ")).toBe(text.replace(/\s+/g, " "));
  });
  it("prefers lifelike voices", () => {
    expect(score({ name: "Microsoft Ava Online (Natural)", localService: false })).toBeGreaterThan(score({ name: "Microsoft David", localService: true }));
  });
});

describe("screening", () => {
  const p = (id: string, source = "arXiv") => ({ id, title: id, authors: [], year: "2020", url: "", abstract: "", source }) as never;
  const all = [p("a"), p("b"), p("c"), p("d"), p("mine", "Your PDF")];
  it("drops off-topic papers but never your own PDF", () => {
    expect(shortlisted(all, ["a", "c"], ["b"]).map((x) => x.id)).toEqual(["a", "c", "mine"]);
  });
  it("fills in with neighbouring papers when little is on topic", () => {
    expect(shortlisted(all.slice(0, 4), ["a"], ["d"]).map((x) => x.id)).toEqual(["a", "d"]);
  });
});

it("removes internal passage ids from the Writer's sentences", () => {
  expect(plainText("Peels help some people. [P2, P4]")).toBe("Peels help some people.");
  expect(plainText("Vitamin C (P3 and P5) lightens skin.")).toBe("Vitamin C lightens skin.");
  expect(plainText("Protein P53 (2019) matters.")).toBe("Protein P53 (2019) matters.");
});
