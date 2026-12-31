import type { Metadata } from "next";
import Link from "next/link";
import Playground from "@/components/Playground";

export const metadata: Metadata = { title: "How Paper Trail works" };

export default function HowItWorks() {
  return (
    <>
      <header className="bar"><Link className="mark" href="/">Paper Trail</Link><Link href="/">Ask a question</Link></header>
      <main className="explain">
        <h1>How it works</h1>
        <p>An AI model on its own answers from what it remembers, and it can make things up. Paper Trail makes it take an open-book exam instead: find the right pages first, then answer only from them. This is called retrieval-augmented generation, or RAG.</p>

        <h2>What happens to your question</h2>
        <ol className="steps">
          <li><strong>The Planner</strong> splits it into three smaller questions.</li>
          <li><strong>The Searcher</strong> finds papers on arXiv and Europe PMC, shortlists the best ones, and cuts their abstracts into short passages. It turns every passage into 512 numbers that stand for its meaning, then keeps the passages closest to your question. Keyword matches count too.</li>
          <li><strong>The Writer</strong> sees only those passages. Every claim must name the ones it used.</li>
          <li><strong>The Checker</strong>, a different AI model, compares each claim with its passages and must copy out a quote as proof. Ordinary code then confirms the quote is really there.</li>
        </ol>
        <p>Weak claims go back to the Writer once to be fixed and checked again. Claims with no support are shredded.</p>

        <h2>More you can do</h2>
        <ul>
          <li><strong>Check a claim.</strong> Paste something you heard. It looks for evidence for it and against it.</li>
          <li><strong>Add your own PDFs.</strong> Their text is read in your browser, then searched along with the published papers.</li>
          <li><strong>Ask a follow-up.</strong> It searches the same papers again and checks the new answer too.</li>
          <li><strong>Copy citations</strong> as plain text or BibTeX, or save the report as a PDF.</li>
        </ul>

        <h2>Try the meaning search</h2>
        <p>This is the same model the Searcher uses. A higher number means closer in meaning, even when the words differ.</p>
        <Playground />

        <h2>What it cannot do</h2>
        <ul>
          <li>It reads abstracts of published papers, not the full text, so it can miss details and limits.</li>
          <li>The Checker confirms that a claim matches its passage. It cannot tell whether the study itself was good.</li>
          <li>It reads a small set of papers for each question, not everything published.</li>
        </ul>
      </main>
    </>
  );
}
