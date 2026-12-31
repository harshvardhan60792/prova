"use client";

import { useEffect, useRef } from "react";
import storyTitles from "@/data/story-titles.json";
import type { Deed, PaperWorld } from "@/scene/PaperWorld";

const STORY = Array.from({ length: 30 }, (_, i) => storyTitles[i % storyTitles.length]);

/** Moves the 3D scene. Safe to call before the scene has loaded: it remembers the last request. */
export class WorldHandle {
  private p = 0;
  private circling = false;
  private sheet = -1;
  private hands = false;
  private scene: PaperWorld | null = null;
  go(p: number, jump = false) {
    this.p = p;
    this.scene?.go(p, jump);
  }
  /** Papers circle while a search is running. */
  stir(on: boolean) {
    this.circling = on;
    this.scene?.stir(on);
  }
  /** Brings a paper forward to be read. -1 puts it back. */
  read(i: number) {
    this.sheet = i;
    this.scene?.read(i);
  }
  /** Lets the cursors move the papers, from a clean start. */
  setHands(on: boolean) {
    this.hands = on;
    this.scene?.setHands(on);
  }
  act(deed: Deed, i: number, to = 1) {
    this.scene?.act(deed, i, to);
  }
  tip(i: number) {
    return this.scene?.tip(i) ?? null;
  }
  /** Where a paper is on screen, for anything drawn on top of it. */
  quad(i: number) {
    return this.scene?.quad(i) ?? null;
  }
  attach(scene: PaperWorld | null) {
    this.scene = scene;
    scene?.setHands(this.hands);
    scene?.go(this.p, true);
    scene?.stir(this.circling);
    scene?.read(this.sheet);
  }
}

/**
 * The one 3D scene behind the home page and the search. It stays alive between
 * the two, so starting a search glides on from wherever the visitor was.
 */
export default function World({ handle, papers, best, clear }: {
  handle: WorldHandle; clear: boolean; papers?: string[]; best?: number[];
}) {
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<PaperWorld | null>(null);
  const latest = useRef({ papers, best, clear });

  useEffect(() => {
    latest.current = { papers, best, clear };
    if (papers?.length) world.current?.setPapers(papers.slice(0, 30), best ?? []);
    else world.current?.setPapers(STORY, []);
  }, [papers, best, clear]);
  useEffect(() => world.current?.setClear(clear), [clear]);

  useEffect(() => {
    let gone = false;
    (async () => {
      const [{ PaperWorld }, { readyFont }] = await Promise.all([import("@/scene/PaperWorld"), import("@/scene/textures")]);
      await readyFont();
      if (gone || !host.current) return;
      try {
        const { papers, best, clear } = latest.current;
        const w = new PaperWorld(host.current, {
          titles: STORY,
          still: matchMedia("(prefers-reduced-motion: reduce)").matches,
          small: innerWidth < 700,
          clear,
        });
        world.current = w;
        if (papers?.length) w.setPapers(papers.slice(0, 30), best ?? []);
        handle.attach(w);
        host.current.dataset.ready = "";
      } catch {
        // No WebGL on this device: the words and the app still work without the picture.
      }
    })();
    return () => {
      gone = true;
      handle.attach(null);
      world.current?.dispose();
      world.current = null;
    };
  }, [handle]);

  return <div ref={host} className="world" aria-hidden="true" />;
}
