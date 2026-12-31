import { describe, expect, it } from "vitest";
import { chunkText, splitSentences } from "../src/lib/chunk";
import { cosine, embed } from "../src/lib/embed";
import { bm25, retrieve } from "../src/lib/retrieve";
import { quoteExists, settleVerdict } from "../src/lib/agents";
import { dedupe, parseArxiv, parseEuropePmc } from "../src/lib/papers";
import type { Paper, Passage } from "../src/lib/types";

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

describe("paper parsing", () => {
  it("reads arXiv XML with one or many authors", () => {
    const abs = "Long abstract. ".repeat(20);
    const xml = `<feed><entry><id>http://arxiv.org/abs/2101.00001v2</id><published>2021-01-01T00:00:00Z</published><title>A &amp; B</title><summary>${abs}</summary><author><name>Ann Lee</name></author></entry></feed>`;
    expect(parseArxiv(xml)[0]).toMatchObject({ id: "arxiv:2101.00001", title: "A & B", authors: ["Ann Lee"], year: "2021" });
    expect(parseArxiv("<feed></feed>")).toEqual([]);
  });
  it("reads Europe PMC JSON and strips markup", () => {
    const r = parseEuropePmc({ resultList: { result: [{ id: "1", source: "MED", title: "<i>T</i>.", authorString: "A B, C D.", pubYear: "2020", abstractText: `<h4>Aim</h4>${"word ".repeat(60)}` }] } });
    expect(r[0]).toMatchObject({ title: "T", authors: ["A B", "C D"] });
    expect(r[0].abstract).not.toContain("<");
    expect(parseEuropePmc({})).toEqual([]);
  });
  it("removes the same paper found twice", () => {
    expect(dedupe([paper("a", "Same Title", ""), paper("b", "same title.", "")])).toHaveLength(1);
  });
});
