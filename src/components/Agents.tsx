"use client";

import { ThinkingOrb } from "thinking-orbs";
import StatusMark, { type StatusMarkStatus } from "@/vendor/react-bits/StatusMark";
import { allClaims, type Phase, type Research } from "@/lib/useResearch";

const ORDER: Phase[] = ["plan", "search", "read", "write", "check", "fix", "done"];
const at = (p: Phase) => ORDER.indexOf(p);

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default function Agents({ r }: { r: Research }) {
  const failed = r.phase === "error" ? (r.failedAt ?? "plan") : null;
  const now = failed ?? r.phase;
  const claims = allClaims(r.draft);
  const verdicts = Object.values(r.checks);

  const rows = [
    {
      name: "Planner", from: "plan", to: "plan", orb: "shaping",
      doing: "Splitting your question into parts",
      done: `Made ${plural(r.plan.length, "smaller question")}`,
    },
    {
      name: "Searcher", from: "search", to: "read", orb: "searching",
      doing: r.phase === "read" ? "Picking the most useful passages" : "Looking through arXiv and Europe PMC",
      done: `Found ${plural(r.papers.length, "paper")}, kept ${plural(r.passages.length, "passage")}`,
    },
    {
      name: "Writer", from: "write", to: "write", orb: "composing",
      doing: "Writing from those passages only",
      done: r.phase === "fix" ? "Fixing weak claims" : `Wrote ${plural(claims.length, "claim")}`,
    },
    {
      name: "Checker", from: "check", to: "fix", orb: "solving",
      doing: `Checked ${verdicts.length} of ${claims.length}`,
      done: `Rejected ${verdicts.filter((c) => c.verdict === "unsupported").length} of ${claims.length}`,
    },
  ] as const;

  return (
    <ol className="agents" aria-label="Agents">
      {rows.map((a) => {
        const active = at(now) >= at(a.from) && at(now) <= at(a.to);
        const status: StatusMarkStatus = active ? (failed ? "failed" : "running") : at(now) > at(a.to) ? "done" : "pending";
        return (
          <li key={a.name} data-status={status}>
            <span className="agent-mark">
              {status === "running"
                ? <ThinkingOrb state={a.orb} size={64} theme="light" className="orb" />
                : <StatusMark status={status} size={26} color="#8791b8" doneColor="#2f4bd8" errorColor="#b3174b" />}
            </span>
            <span>
              <strong>{a.name}</strong>
              <span className="agent-note">
                {status === "running" ? a.doing : status === "done" ? a.done : status === "failed" ? "Stopped here" : "Waiting"}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
