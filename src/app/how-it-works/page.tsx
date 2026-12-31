import type { Metadata } from "next";
import Nav from "@/components/Nav";
import Playground from "@/components/Playground";

export const metadata: Metadata = { title: "How it works. Prova" };

export default function HowItWorks() {
  return (
    <>
      <Nav action="Get started" here />
      <main className="explain">
        <h1>Evidence first. Every time.</h1>
        <p className="intro">Most AI answers from memory. Prova finds the evidence first, then writes only from what it found. The technique is called retrieval-augmented generation, or RAG.</p>

        <h2>Four specialists. One report.</h2>
        <ol className="steps">
          <li><strong>Planner</strong><p>Turns your question into three focused lines of enquiry.</p></li>
          <li><strong>Searcher</strong><p>Queries arXiv and Europe PMC, favours reviews and trials, and leaves out retracted papers. It then divides the best abstracts into short passages. Each becomes 512 numbers that represent its meaning, so relevance goes beyond matching words.</p></li>
          <li><strong>Writer</strong><p>Composes the report from the selected passages alone and cites one for every claim.</p></li>
          <li><strong>Checker</strong><p>A separate AI model tests each claim and must quote its evidence. Code then confirms that the quote, and every number in the claim, exists in the source.</p></li>
        </ol>
        <p>Partly supported claims are revised once and tested again. Unsupported claims are removed.</p>

        <h2>See meaning, measured.</h2>
        <p>Compare any sentences using the same model that powers our search. A higher score means a closer meaning, even when the words are different.</p>
        <Playground />

        <h2>Built for real work.</h2>
        <ul className="features">
          <li><strong>Fact-check</strong><p>Enter a claim and weigh the evidence for and against it.</p></li>
          <li><strong>Your documents</strong><p>Add up to three PDFs and search them alongside published studies.</p></li>
          <li><strong>Follow-ups</strong><p>Go deeper into the same studies. New answers are verified too.</p></li>
          <li><strong>Evidence balance</strong><p>See how many studies say yes, no or mixed, and which are reviews or trials.</p></li>
          <li><strong>Study comparison</strong><p>Design, participants, findings and citations, side by side.</p></li>
          <li><strong>Any language</strong><p>Ask in yours. The report comes back in the same one.</p></li>
          <li><strong>Export and share</strong><p>PDF, Word, spreadsheet, Zotero, Mendeley or BibTeX, or a single link.</p></li>
        </ul>

        <h2>Clear about its limits.</h2>
        <p>Prova reviews the abstracts of published studies, not their full text, and a focused selection rather than everything in print. Verification confirms that a claim matches its source. It does not judge the quality of the study, and it can make mistakes.</p>
      </main>
    </>
  );
}
