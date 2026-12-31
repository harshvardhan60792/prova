"use client";

import { useEffect, useId, useRef, useState, type HTMLAttributes } from "react";

/** How far in from the edge the glass bends light, and how strongly, in pixels. */
const BEVEL = 26;
const BEND = 46;

/**
 * A floating glass panel. Every browser gets the frosted pane and lit rim.
 * Desktop Chromium also bends what is behind the edges, using a displacement
 * map drawn for the panel's exact size.
 */
export default function Glass({ className = "", children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const id = `lens-${useId().replace(/[^a-z0-9]/gi, "")}`;
  const [lens, setLens] = useState<{ w: number; h: number; url: string } | null>(null);

  useEffect(() => {
    const el = ref.current;
    const brands = (navigator as { userAgentData?: { brands: { brand: string }[]; mobile: boolean } }).userAgentData;
    if (!el || !brands || brands.mobile || !brands.brands.some((b) => b.brand === "Chromium")) return;
    if (matchMedia("(prefers-reduced-transparency: reduce)").matches) return;
    let timer = 0;
    const draw = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w || !h) return;
      const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d")!;
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          // Distance and direction to the nearest edge of a rounded rectangle.
          const px = x + 0.5 - w / 2;
          const py = y + 0.5 - h / 2;
          const qx = Math.abs(px) - (w / 2 - r);
          const qy = Math.abs(py) - (h / 2 - r);
          const corner = qx > 0 && qy > 0;
          const len = corner ? Math.hypot(qx, qy) || 1 : 1;
          const depth = r - (corner ? len : Math.max(qx, qy));
          const nx = corner ? (qx / len) * Math.sign(px) : qx > qy ? Math.sign(px) : 0;
          const ny = corner ? (qy / len) * Math.sign(py) : qx > qy ? 0 : Math.sign(py);
          const t = Math.max(0, 1 - Math.max(0, depth) / BEVEL);
          const k = t * t;
          const i = (y * w + x) * 4;
          img.data[i] = 128 - nx * k * 127;
          img.data[i + 1] = 128 - ny * k * 127;
          img.data[i + 2] = 128;
          img.data[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      setLens({ w, h, url: c.toDataURL() });
    };
    const watch = new ResizeObserver(() => { clearTimeout(timer); timer = window.setTimeout(draw, 120); });
    watch.observe(el);
    return () => { clearTimeout(timer); watch.disconnect(); };
  }, []);

  return (
    <div
      ref={ref} className={`glass ${className}`} {...rest}
      style={lens ? { backdropFilter: `url(#${id}) blur(9px) saturate(170%) brightness(var(--pane-light))` } : undefined}
    >
      {lens && (
        <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
          <filter id={id} filterUnits="userSpaceOnUse" x="0" y="0" width={lens.w} height={lens.h} colorInterpolationFilters="sRGB">
            <feImage href={lens.url} x="0" y="0" width={lens.w} height={lens.h} result="map" />
            <feDisplacementMap in="SourceGraphic" in2="map" scale={BEND * 2} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      )}
      {children}
    </div>
  );
}
