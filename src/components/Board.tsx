"use client";

import { useEffect, useState } from "react";
import SplitFlapText from "@/vendor/react-bits/SplitFlapText";
import type { Paper } from "@/lib/types";

const ROWS = 6;
const tidy = (t: string, n: number) =>
  t.normalize("NFKD").toUpperCase().replace(/[^A-Z0-9 ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

/** Station board: paper titles clack into place as they are found. */
export default function Board({ papers }: { papers: Paper[] }) {
  const [cols, setCols] = useState(30);
  useEffect(() => {
    const fit = () => setCols(innerWidth < 560 ? 18 : innerWidth < 1180 ? 24 : 30);
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, []);
  return (
    <div className="board" role="status" aria-label={papers.length ? `${papers.length} papers found` : "Searching for papers"}>
      <div aria-hidden="true">
        {Array.from({ length: ROWS }, (_, i) => (
          <SplitFlapText
            key={`${i}-${cols}`}
            text={papers[i] ? tidy(papers[i].title, cols) : i === 0 ? "SEARCHING" : " "}
            padTo={cols}
            loop={false}
            intro={false}
            fontSize="var(--flap)"
            gap={2}
            tileRadius={2}
            tileColor="#16235c"
            textColor="#ffffff"
            glare={0}
            depth={0}
            stagger={0.014}
            flipDuration={0.07}
            flipsPerChar={3}
          />
        ))}
      </div>
    </div>
  );
}
