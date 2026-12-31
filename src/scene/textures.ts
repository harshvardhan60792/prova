import * as THREE from "three";

export const INK = "#1d1d1f";

/** The scene uses the page's own colour tokens (see globals.css). */
export function readPalette(el: HTMLElement) {
  const css = getComputedStyle(el);
  const get = (name: string) => css.getPropertyValue(name).trim();
  return { ground: get("--ground"), evidence: get("--evidence"), reject: get("--reject"), machine: get("--machine") };
}
export type Palette = ReturnType<typeof readPalette>;

let FONT = "system-ui, sans-serif";

/** Canvas text needs the site's font to be loaded first. */
export async function readyFont() {
  FONT = getComputedStyle(document.body).fontFamily || FONT;
  await Promise.all([500, 700].map((w) => document.fonts.load(`${w} 20px ${FONT}`))).catch(() => {});
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}

export function toTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function wrap(g: CanvasRenderingContext2D, text: string, width: number, max = 99): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length > max) {
    lines.length = max;
    lines[max - 1] = `${lines[max - 1].replace(/\s\S*$/, "")}...`;
  }
  return lines;
}

/** One printed page: a real title, then two columns of set text drawn as fine lines. */
export function pageTexture(title: string, seed: number): THREE.CanvasTexture {
  const { c, g } = canvas(400, 560);
  let s = seed * 9301 + 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 400, 560);
  g.fillStyle = INK;
  g.font = `700 29px ${FONT}`;
  let y = 62;
  for (const line of wrap(g, title, 330, 4)) {
    g.fillText(line, 34, y);
    y += 33;
  }
  g.fillStyle = "#a5a5ad";
  g.fillRect(34, y - 8, 120 + rnd() * 90, 7);
  y += 22;
  const figure = rnd() > 0.55 ? 1 + Math.floor(rnd() * 2) : 0;
  for (const col of [0, 1]) {
    const x = 34 + col * 174;
    for (let yy = y; yy < 520; yy += 12.5) {
      if (figure === col + 1 && yy > 330 && yy < 440) {
        if (yy < 343) {
          g.fillStyle = "#ececf0";
          g.fillRect(x, 334, 158, 100);
          g.strokeStyle = "#77777f";
          g.lineWidth = 3;
          g.beginPath();
          for (let k = 0; k <= 8; k++) g.lineTo(x + 10 + k * 17, 418 - k * 7 * rnd() - rnd() * 22);
          g.stroke();
        }
        continue;
      }
      g.fillStyle = "#cfcfd6";
      g.fillRect(x, yy, rnd() > 0.88 ? 60 + rnd() * 60 : 150 + rnd() * 8, 5);
    }
  }
  return toTexture(c);
}

/** A strip of text on a clear or coloured ground, sized in world units. */
export function textTexture(text: string, w: number, h: number, opts: { size: number; weight?: number; color?: string; fill?: string; pad?: number }) {
  const k = 256;
  const { c, g } = canvas(Math.round(w * k), Math.round(h * k));
  if (opts.fill) {
    g.fillStyle = opts.fill;
    g.fillRect(0, 0, c.width, c.height);
  }
  const px = opts.size * k;
  const pad = (opts.pad ?? 0) * k;
  g.font = `${opts.weight ?? 500} ${px}px ${FONT}`;
  g.fillStyle = opts.color ?? INK;
  g.textBaseline = "middle";
  const lines = wrap(g, text, c.width - pad * 2);
  const lh = px * 1.22;
  lines.forEach((l, i) => g.fillText(l, pad, c.height / 2 + (i - (lines.length - 1) / 2) * lh));
  return toTexture(c);
}
