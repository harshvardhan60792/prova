/**
 * The agents at work, drawn as a crew of cursors. Nothing here is an overlay
 * for show: a paper turns because a cursor picked it up, a line is marked
 * because a cursor drew it, and the report appears where a cursor types it.
 */
export type CrewMode = "gather" | "hunt" | "carry" | "toss" | "best" | "report" | "check" | "leave";

export interface CrewPlan {
  mode: CrewMode;
  /** The agent whose turn it is, shown on the first cursor. */
  name: string;
  /** Papers to work on, as sheet numbers in the 3D scene. */
  sheets: number[];
  labels: Record<number, string>;
}

/** What the crew needs from the 3D scene. */
export interface Papers {
  quad(i: number): number[] | null;
  tip(i: number): [number, number] | null;
  act(deed: "look" | "place" | "toss" | "ink", i: number, to?: number): void;
}

type Quad = number[]; // x, y for four corners: top left, top right, bottom right, bottom left
interface Job {
  key: string; quad: () => Quad | null; label: string; hold: number; onPage: boolean;
  /** Seconds spent drawing the frame. 0 grabs at once. */
  draw?: number;
  /** Called when the cursor takes hold, and when it is finished or called away. */
  start?: () => void;
  done?: () => void;
  /** Where the cursor is while it works, from 0 to 1 through the hold. */
  path?: (u: number) => [number, number] | null;
  frame?: boolean;
}
interface Cursor {
  x: number; y: number; vx: number; vy: number; angle: number; tint: number;
  job: Job | null; stage: "go" | "draw" | "hold" | "fade"; t: number; rest: number; seed: number; alpha: number;
}

/** [on the dark scene, on the white page] */
const TINTS = [["#f6cb6a", "#b87a00"], ["#ff9a8b", "#d8432f"], ["#f5f5f7", "#4a4a52"], ["#8fdcae", "#1b7f52"], ["#ffb27a", "#c05f14"], ["#d9c2f0", "#7d4fa8"]];
const ease = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
const DRAW = 0.5;
/** A beat to reach the starting point before the work begins. */
const LEAD = 0.16;

const boxOf = (e: Element, pad: number): Quad | null => {
  const b = e.getBoundingClientRect();
  if (!b.width || b.bottom < 60 || b.top > innerHeight - 10) return null;
  return [b.left - pad, b.top - pad, b.right + pad, b.top - pad, b.right + pad, b.bottom + pad, b.left - pad, b.bottom + pad];
};

/** The lines of text inside a block, as boxes on screen. */
function linesOf(el: Element): DOMRect[] {
  const range = document.createRange();
  range.selectNodeContents(el);
  const rows: DOMRect[] = [];
  for (const b of range.getClientRects()) {
    if (b.width < 2) continue;
    const last = rows.at(-1);
    if (last && Math.abs(last.top + last.height / 2 - b.top - b.height / 2) < last.height * 0.6) {
      const left = Math.min(last.left, b.left);
      rows[rows.length - 1] = new DOMRect(left, Math.min(last.top, b.top), Math.max(last.right, b.right) - left, Math.max(last.height, b.height));
    } else rows.push(b);
  }
  return rows;
}

/** A point `u` of the way through the text, following its lines. */
function along(rows: DOMRect[], u: number): { x: number; row: DOMRect } | null {
  const total = rows.reduce((n, b) => n + b.width, 0);
  let left = u * total;
  for (const row of rows) {
    if (left <= row.width || row === rows.at(-1)) return { x: row.left + Math.min(left, row.width), row };
    left -= row.width;
  }
  return null;
}

/** Shows only the part of a block that has been typed so far. */
function typeTo(el: HTMLElement, u: number): [number, number] | null {
  const at = along(linesOf(el), u);
  if (!at) return null;
  const box = el.getBoundingClientRect();
  const top = at.row.top - box.top;
  const mask = `linear-gradient(#000 0 0) 0 0 / 100% ${Math.max(0, top)}px no-repeat, linear-gradient(#000 0 0) 0 ${top}px / ${at.x - box.left}px ${at.row.height + 2}px no-repeat`;
  el.style.setProperty("-webkit-mask", mask);
  el.style.mask = mask;
  return [at.x, at.row.top + at.row.height / 2];
}
const shown = (el: HTMLElement) => { el.dataset.built = ""; el.style.mask = ""; el.style.removeProperty("-webkit-mask"); };

export class Crew {
  private ctx: CanvasRenderingContext2D;
  private crew: Cursor[] = [];
  private plan: CrewPlan = { mode: "gather", name: "", sheets: [], labels: {} };
  private raf = 0;
  private last = 0;
  private clock = 0;
  private turn = 0;
  /** Papers already carried, thrown out or marked in this step. */
  private did = new Set<string>();
  private small = innerWidth < 700;
  private ratio = 1;

  constructor(private canvas: HTMLCanvasElement, private papers: Papers, private font: string) {
    this.ctx = canvas.getContext("2d")!;
    const n = this.small ? 7 : 15;
    // They arrive in rows from both sides, like the start of a shift.
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0;
      this.crew.push({
        x: left ? -40 - i * 26 : innerWidth + 40 + i * 26, y: innerHeight * (0.2 + ((i * 0.37) % 0.6)), vx: 0, vy: 0,
        angle: left ? 0 : Math.PI, tint: i % TINTS.length, job: null, stage: "go", t: 0, rest: 0.9 + (i % 5) * 0.22, seed: i * 2.399, alpha: 0,
      });
    }
    this.resize();
    addEventListener("resize", this.resize);
    document.addEventListener("visibilitychange", this.wake);
    this.wake();
  }

  set(plan: CrewPlan) {
    if (plan.mode !== this.plan.mode) {
      this.turn = 0;
      this.did.clear();
      // Let go of what belongs to the last step, without everyone moving at once.
      this.crew.forEach((c, i) => { this.drop(c); c.rest = plan.mode === "report" ? 0.05 + i * 0.12 : (i % 6) * 0.07; });
    }
    this.plan = plan;
    this.wake();
  }

  private resize = () => {
    this.ratio = Math.min(devicePixelRatio, 2);
    this.canvas.width = Math.round(innerWidth * this.ratio);
    this.canvas.height = Math.round(innerHeight * this.ratio);
  };

  private wake = () => {
    if (this.raf || document.hidden) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  };

  private drop(c: Cursor) {
    c.job?.done?.();
    c.job = null;
    c.stage = "go";
  }

  /** The next real thing to work on, or nothing. */
  private next(i: number): Job | null {
    const { mode, sheets, labels } = this.plan;
    const taken = new Set(this.crew.flatMap((c) => c.job?.key ?? []));
    const small = this.small;
    const pick = (limit: number, once: string): number => {
      if (taken.size >= limit) return -1;
      for (let k = 0; k < sheets.length; k++) {
        const s = sheets[(this.turn + k) % sheets.length];
        if (taken.has(`s${s}`) || (once && this.did.has(once + s))) continue;
        const q = this.papers.quad(s);
        if (!q || !this.fits(q)) continue;
        this.turn = (this.turn + k + 1) % sheets.length;
        if (once) this.did.add(once + s);
        return s;
      }
      return -1;
    };
    const { act } = this.papers;
    const centre = (s: number) => (): [number, number] | null => { const q = this.papers.quad(s); return q && [(q[0] + q[4]) / 2, (q[1] + q[5]) / 2]; };
    const base = (s: number) => ({ key: `s${s}`, quad: () => this.papers.quad(s), label: labels[s] ?? "", onPage: false });

    if (mode === "hunt") {
      // Pull a paper out of the storm, turn it round, look, let go.
      const s = pick(small ? 3 : 6, "");
      if (s >= 0) return { ...base(s), draw: 0.25, hold: 0.9, start: () => act("look", s), done: () => act("look", s, 0), path: centre(s) };
    }
    if (mode === "carry") {
      // Every paper on the wall was put there by a cursor.
      const s = pick(99, "p");
      if (s >= 0) return { ...base(s), draw: 0, hold: 0.95, start: () => act("place", s), done: () => act("place", s), path: centre(s) };
    }
    if (mode === "toss") {
      const s = pick(small ? 5 : 9, "t");
      if (s >= 0) return { ...base(s), label: "Off topic", draw: 0.28, hold: 0.5, start: () => act("toss", s), done: () => act("toss", s), path: centre(s) };
    }
    if (mode === "best") {
      // Mark the line that matters. Once every page is marked, go over them again.
      if (sheets.length && sheets.every((s) => this.did.has(`i${s}`)) && !taken.size) this.did.clear();
      const s = pick(small ? 2 : 4, "i");
      if (s >= 0) return { ...base(s), draw: 0.3, hold: 1.5, start: () => { act("ink", s, 0); act("ink", s); }, path: () => this.papers.tip(s) };
    }
    if (mode === "report") {
      const blocks = [...document.querySelectorAll<HTMLElement>(".sheet [data-build]:not([data-built])")];
      for (const el of blocks) {
        const key = `b${el.dataset.build}`;
        if (taken.has(key)) continue;
        if (!boxOf(el, 6)) { shown(el); continue; }
        // Outline the space, then type the words into it.
        const seconds = Math.min(1.5, 0.45 + (el.textContent?.length ?? 0) / 110);
        return { key, quad: () => boxOf(el, 6), label: "", draw: 0.3, hold: seconds, onPage: true, start: () => { typeTo(el, 0); el.dataset.typing = ""; }, path: (u) => typeTo(el, u), done: () => shown(el) };
      }
    }
    if (mode === "check") {
      // A rejected claim is dragged into the shredder.
      const slip = document.querySelector<HTMLElement>(".slip");
      if (slip && !taken.has("slip")) return { key: "slip", quad: () => boxOf(slip, 3), label: "Not supported", draw: 0.15, hold: 6, onPage: false, path: () => { const b = slip.isConnected && slip.getBoundingClientRect(); return b && b.width ? [b.right - 12, b.top + 10] : null; } };
      // A verified claim is highlighted by hand, straight after its verdict.
      for (const el of document.querySelectorAll<HTMLElement>('.sheet [data-claim][data-verdict="supported"]:not([data-inked])')) {
        const text = el.querySelector<HTMLElement>(".claim-text");
        if (!text || !boxOf(text, 4)) { el.dataset.inked = ""; continue; }
        const key = `v${el.dataset.claim}`;
        if (taken.has(key)) continue;
        return {
          key, quad: () => boxOf(text, 4), label: "", draw: 0, hold: 0.8, onPage: true, frame: false,
          start: () => { el.dataset.inked = ""; }, done: () => { el.dataset.inked = ""; },
          path: (u) => { const b = text.getBoundingClientRect(); return [b.left + b.width * u, b.bottom - 8]; },
        };
      }
    }
    if (mode === "check" && i < 5 && [...taken].filter((k) => k.startsWith("c")).length < 2) {
      const waiting = [...document.querySelectorAll<HTMLElement>('.sheet [data-claim][data-verdict="waiting"], .sheet [data-refining]')].filter((e) => !taken.has(`c${e.dataset.claim}`) && boxOf(e, 4));
      const el = waiting[this.turn++ % (waiting.length || 1)];
      if (el) {
        const id = el.dataset.claim;
        const text = () => document.querySelector(`.sheet [data-claim="${id}"][data-verdict="waiting"] .claim-text, .sheet [data-claim="${id}"][data-refining] .claim-text`);
        return { key: `c${id}`, quad: () => { const e = text(); return e && boxOf(e, 6); }, label: el.dataset.refining !== undefined ? "Rewriting" : "Checking", hold: 1.8, onPage: true, path: (u) => { const e = text(); const at = e && along(linesOf(e), u); return at ? [at.x, at.row.bottom - 4] : null; } };
      }
    }
    return null;
  }

  private fits(q: Quad) {
    const w = Math.hypot(q[2] - q[0], q[3] - q[1]);
    const h = Math.hypot(q[6] - q[0], q[7] - q[1]);
    const x = (q[0] + q[4]) / 2;
    const y = (q[1] + q[5]) / 2;
    return w > 26 && h > 36 && x > 20 && x < innerWidth - 20 && y > 70 && y < innerHeight - 20;
  }

  /** Where a cursor waits when it has nothing in hand: circling in loose formation. */
  private roam(c: Cursor, i: number): [number, number] {
    const w = innerWidth;
    const h = innerHeight;
    if (this.plan.mode === "leave" || (this.plan.mode === "check" && i > 4)) return [i % 2 ? w + 160 : -160, h * (0.25 + ((i * 0.31) % 0.5))];
    const page = this.plan.mode === "report" || this.plan.mode === "check";
    if (page) return [w * (this.small ? 0.86 : 0.66) + Math.sin(this.clock * 0.7 + c.seed) * 40, h * (0.3 + ((i * 0.29) % 0.45)) + Math.cos(this.clock * 0.6 + c.seed) * 24];
    const flock = Math.floor(i / 3);
    const a = this.clock * 0.55 + flock * 2.1;
    const cx = this.small ? 0.5 : 0.64;
    return [
      w * cx + Math.cos(a) * w * (this.small ? 0.4 : 0.27) - (i % 3) * 30 * -Math.sin(a),
      h * (this.small ? 0.28 : 0.5) + Math.sin(a * 1.3) * h * (this.small ? 0.16 : 0.32) + (i % 3) * 24 * Math.cos(a),
    ];
  }

  private tick = (now: number) => {
    this.raf = 0;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.clock += dt;
    const { ctx } = this;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let around = false;
    this.crew.forEach((c, i) => this.step(c, i, dt));
    for (const c of this.crew) if (c.x > -60 && c.x < innerWidth + 60) around = true;
    this.crew.forEach((c, i) => this.cursor(c, i));
    if (this.plan.mode === "leave" && !around) return;
    if (!document.hidden) this.raf = requestAnimationFrame(this.tick);
  };

  private step(c: Cursor, i: number, dt: number) {
    c.rest -= dt;
    if (!c.job && c.rest <= 0) { c.job = this.next(i); c.stage = "go"; c.t = 0; if (!c.job) c.rest = 0.18; }
    const q = c.job?.quad() ?? null;
    if (c.job && !q) { this.drop(c); c.rest = 0.1; }

    let [tx, ty] = this.roam(c, i);
    let stiff = 3.4;
    if (c.job && q) {
      const { job } = c;
      const draw = job.draw ?? DRAW;
      c.t += dt;
      if (c.stage === "go") {
        const spot = draw ? [q[0], q[1]] : job.path?.(0) ?? [q[0], q[1]];
        [tx, ty] = spot;
        stiff = 11;
        if (Math.hypot(tx - c.x, ty - c.y) < 12 || c.t > 1.1) { c.stage = draw ? "draw" : "hold"; c.t = 0; if (!draw) job.start?.(); }
      }
      if (c.stage !== "go") {
        const u = c.stage === "draw" ? ease(c.t / draw) : 1;
        const at = c.stage === "draw" ? null : job.path?.(c.stage === "hold" ? Math.min(1, Math.max(0, c.t - LEAD) / job.hold) : 1);
        [tx, ty] = at ?? [q[0] + (q[4] - q[0]) * u, q[1] + (q[5] - q[1]) * u];
        stiff = c.stage === "draw" ? 26 : 34;
        if (job.frame !== false) this.frame(c, q, u, c.stage === "fade" ? 1 - c.t / 0.25 : 1);
        if (c.stage === "draw" && c.t > draw) { c.stage = "hold"; c.t = 0; job.start?.(); }
        else if (c.stage === "hold" && c.t > job.hold + LEAD) { c.stage = "fade"; c.t = 0; job.done?.(); }
        else if (c.stage === "fade" && c.t > 0.25) { this.drop(c); c.rest = 0.06 + (i % 4) * 0.05; }
      }
    }
    // A cursor with nothing to do fades away. Only the first few hunt between papers.
    const seen = c.job || this.plan.mode === "gather" || (this.plan.mode === "hunt" && i < 6) ? 1 : 0;
    c.alpha += (seen - c.alpha) * (1 - Math.exp(-dt * (seen ? 12 : 5)));

    // Critically damped: quick to set off, gentle to arrive, never wobbling.
    const w = stiff;
    const d = Math.exp(-w * dt);
    const ox = c.x - tx;
    const oy = c.y - ty;
    const kx = c.vx + w * ox;
    const ky = c.vy + w * oy;
    c.x = tx + (ox + kx * dt) * d;
    c.y = ty + (oy + ky * dt) * d;
    c.vx = (c.vx - w * kx * dt) * d;
    c.vy = (c.vy - w * ky * dt) * d;

    // In flight it points where it is going. At work it is an ordinary pointer.
    const speed = Math.hypot(c.vx, c.vy);
    const flying = (!c.job || c.stage === "go") && speed > 60;
    const want = flying ? Math.atan2(c.vy, c.vx) : -Math.PI * 0.66;
    const turn = Math.atan2(Math.sin(want - c.angle), Math.cos(want - c.angle));
    c.angle += turn * (1 - Math.exp(-dt * 9));
  }

  private frame(c: Cursor, q: Quad, u: number, alpha: number) {
    const { ctx } = this;
    const color = TINTS[c.tint][c.job!.onPage ? 1 : 0];
    const p = (a: number, b: number): [number, number] => {
      const lx = q[0] + (q[6] - q[0]) * b;
      const ly = q[1] + (q[7] - q[1]) * b;
      const rx = q[2] + (q[4] - q[2]) * b;
      const ry = q[3] + (q[5] - q[3]) * b;
      return [lx + (rx - lx) * a, ly + (ry - ly) * a];
    };
    const corners = [p(0, 0), p(u, 0), p(u, u), p(0, u)];
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.beginPath();
    corners.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.globalAlpha = Math.max(0, alpha) * 0.1;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = "#ffffff";
    for (const [x, y] of corners) { ctx.beginPath(); ctx.rect(x - 2.5, y - 2.5, 5, 5); ctx.fill(); ctx.stroke(); }
    const { label } = c.job!;
    if (label && u > 0.96) {
      const [ax, ay] = corners[3];
      const [bx, by] = corners[2];
      this.tag(label, (ax + bx) / 2, Math.max(ay, by) + 15, color, c.job!.onPage ? "#ffffff" : "#1b1b1e");
    }
    ctx.globalAlpha = 1;
  }

  private tag(text: string, x: number, y: number, fill: string, ink: string) {
    const { ctx } = this;
    ctx.font = `600 12px ${this.font}`;
    const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 10, w, 20, 5);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 0.5);
  }

  private cursor(c: Cursor, i: number) {
    const { ctx } = this;
    if (c.alpha < 0.02) return;
    ctx.save();
    ctx.globalAlpha = c.alpha;
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    const s = this.small ? 0.85 : 1;
    ctx.scale(s, s);
    if (c.job?.key[0] === "b" && c.stage === "hold") {
      // A text caret while it types.
      ctx.rotate(-c.angle);
      ctx.fillStyle = TINTS[c.tint][1];
      ctx.fillRect(-1, -11, 2, 22);
      ctx.translate(5, 12);
      ctx.rotate(c.angle);
    }
    ctx.beginPath(); // the tip is at 0, 0
    ctx.moveTo(0, 0);
    ctx.lineTo(-18, 8);
    ctx.lineTo(-13.5, 0);
    ctx.lineTo(-18, -8);
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#1b1b1e";
    ctx.stroke();
    ctx.fillStyle = TINTS[c.tint][0];
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = c.alpha;
    if (i === 0 && this.plan.name) this.tag(this.plan.name, c.x + 34, c.y + 26, TINTS[c.tint][0], "#1b1b1e");
    ctx.globalAlpha = 1;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.raf = 1;
    removeEventListener("resize", this.resize);
    document.removeEventListener("visibilitychange", this.wake);
    for (const c of this.crew) this.drop(c);
  }
}
