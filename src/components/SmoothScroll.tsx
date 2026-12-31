"use client";

import Lenis from "lenis";
import { useEffect } from "react";

let lenis: Lenis | null = null;

/** Goes to a height on the page, in step with the smooth scroller when it is running. */
export function scrollPage(top: number, glide = false) {
  if (lenis) lenis.scrollTo(top, { immediate: !glide, force: true });
  else scrollTo({ top, behavior: glide && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant" });
}

/** Turns the steps of a mouse wheel into one glide. Touch, keyboard and reduced motion keep the browser's own scrolling. */
export default function SmoothScroll() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !matchMedia("(pointer: fine)").matches) return;
    const l = (lenis = new Lenis({ autoRaf: true, lerp: 0.11, allowNestedScroll: true }));
    return () => { l.destroy(); lenis = null; };
  }, []);
  return null;
}
