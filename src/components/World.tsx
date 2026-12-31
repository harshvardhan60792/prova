"use client";

import { useEffect, useRef } from "react";
import storyTitles from "@/data/story-titles.json";
import type { PaperWorld } from "@/scene/PaperWorld";

export interface WorldHandle { go(p: number, jump?: boolean): void }

/** Loads the 3D scene after the page is usable, and hands back a way to move it. */
export default function World({ papers, best, clear, onReady }: {
  clear?: boolean;
  papers?: string[]; best?: number[]; onReady: (w: WorldHandle | null) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<PaperWorld | null>(null);
  const latest = useRef({ papers, best, onReady });

  useEffect(() => {
    latest.current = { papers, best, onReady };
    if (papers?.length) world.current?.setPapers(papers.slice(0, 30), best ?? []);
  }, [papers, best, onReady]);

  useEffect(() => {
    let gone = false;
    (async () => {
      const [{ PaperWorld }, { readyFont }] = await Promise.all([import("@/scene/PaperWorld"), import("@/scene/textures")]);
      await readyFont();
      if (gone || !host.current) return;
      try {
        const w = new PaperWorld(host.current, {
          titles: storyTitles,
          still: matchMedia("(prefers-reduced-motion: reduce)").matches,
          small: innerWidth < 700,
          clear,
        });
        world.current = w;
        const { papers, best, onReady } = latest.current;
        if (papers?.length) w.setPapers(papers.slice(0, 30), best ?? []);
        onReady(w);
        host.current.dataset.ready = "";
      } catch {
        // No WebGL on this device: the words and the app still work without the picture.
      }
    })();
    return () => {
      gone = true;
      latest.current.onReady(null);
      world.current?.dispose();
      world.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the scene is built once
  }, []);

  return <div ref={host} className="world" aria-hidden="true" />;
}
