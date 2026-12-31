import * as THREE from "three";
import { type Palette, pageTexture, readPalette, textTexture } from "./textures";

/**
 * One scene, a pure function of `progress`:
 *   0 papers everywhere   1 thirty found   2 the best, useful lines lit
 *   3 lines become a report   4 checked, one claim shredded   5 finished
 * Scrolling drives it on the home page. The agents drive it during real work.
 */
const FOUND = 30;
const BEST = 12;
const SW = 1;
const SH = 1.4;
const RW = 3.5;
const RH = 4.7;

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { const t = clamp(x); return t * t * t * (t * (t * 6 - 15) + 10); };
const span = (p: number, a: number, b: number) => ease((p - a) / (b - a));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Camera path: [progress, height, distance, turn, tilt]. Between keys it glides. */
const SHOTS = [
  [0, 0, 14, 0, 0], [0.9, 0, 13.6, -0.36, 0.02], [1.35, 0, 11.6, -0.12, 0], [1.95, 0, 10, 0.3, 0.02], [2.3, 0, 10.4, 0.05, 0],
  [2.95, 0, 10.4, -0.24, 0.03], [3.42, 0.7, 9.6, -0.1, 0.04], [3.72, -1.7, 8.6, 0.24, 0.2], [4.25, -2.9, 8.8, 0.3, 0.16], [4.9, 0, 10.6, 0, 0], [5, 0, 10.6, 0, 0],
];
function shot(p: number, k: number): number {
  const i = Math.max(0, SHOTS.findIndex((s, n) => n < SHOTS.length - 1 && p <= SHOTS[n + 1][0]));
  const a = SHOTS[i];
  const b = SHOTS[i + 1];
  const t = clamp((p - a[0]) / (b[0] - a[0]));
  return mix(a[k], b[k], t * t * (3 - 2 * t));
}

/** What a cursor can do to a paper: look at it, carry it to the wall, throw it out, or mark its best line. */
export type Deed = "look" | "place" | "toss" | "ink";

interface Pose { x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number }
const pose = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1): Pose => ({ x, y, z, rx, ry, rz, s });
const between = (a: Pose, b: Pose, t: number): Pose => ({
  x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t),
  rx: mix(a.rx, b.rx, t), ry: mix(a.ry, b.ry, t), rz: mix(a.rz, b.rz, t), s: mix(a.s, b.s, t),
});

export interface WorldOptions { titles: string[]; best?: number[]; still?: boolean; small?: boolean; /** Leave room for a headline in the middle of the opening. */ clear?: boolean }

const CLAIMS = [
  "Naps after study were linked to better recall.",
  "The gain was larger for words than for pictures.",
  "Ten hours of sleep doubles every exam score.",
  "Losing sleep made new facts harder to learn.",
];
const BAD = 2;
const claimY = (i: number) => 0.72 - i * 0.82;

export class PaperWorld {
  progress = 0;
  private target = 0;
  private speed = 0;
  private clock = 0;
  private last = 0;
  private raf = 0;
  private visible = true;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private fog!: THREE.Fog;
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  private stage = new THREE.Group();
  private crowd: THREE.InstancedMesh[] = [];
  private sheets: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>[] = [];
  private lines: THREE.Mesh[] = [];
  private report = new THREE.Group();
  private claims: { text: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; mark: THREE.Mesh }[] = [];
  private scan!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private machine = new THREE.Group();
  private strips: THREE.Mesh[] = [];
  private raw: Pose[] = [];
  private cloud: Pose[] = [];
  /** 1 keeps the middle clear for the headline, 0 fills it. Glides between the two. */
  private room = 1;
  private roomTarget = 1;
  /** Papers circle while a search is running. `turn` is how far round they are. */
  private stirring = false;
  private stirSpeed = 0;
  private turn = 0;
  /** The sheet being read, and how far forward each sheet has come. */
  private reading = -1;
  private near: number[] = Array(FOUND).fill(0);
  /** With hands on, papers move because a cursor moved them: where each should be, and how far along it is. */
  private hands = false;
  private want: Record<Deed, number[]> = { look: [], place: [], toss: [], ink: [] };
  private deed: Record<Deed, number[]> = { look: [], place: [], toss: [], ink: [] };
  private queue: (() => void)[] = [];
  private frame = 16;
  private judged = 0;
  private ratio = 1;
  private size = { w: 1, h: 1 };
  private slot: number[] = [];
  private count = FOUND;
  private picked = BEST;
  private pointer = { x: 0, y: 0, cx: 0, cy: 0 };
  private colors: Palette;
  private wide = true;
  private pull = 1;
  private observer: ResizeObserver;
  private watcher: IntersectionObserver;
  private tmp = new THREE.Object3D();
  private corner = new THREE.Vector3();

  constructor(private host: HTMLElement, private opts: WorldOptions) {
    this.colors = readPalette(host);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    this.ratio = Math.min(devicePixelRatio, 1.5);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.shadowMap.enabled = !opts.small;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    host.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(this.colors.ground);
    this.fog = new THREE.Fog(this.colors.ground, 15, 36);
    this.scene.fog = this.fog;
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#d9d9e2", 2.1), this.stage);
    const sun = new THREE.DirectionalLight("#fffaf0", 2.2);
    sun.position.set(-5, 8, 11);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 4;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, near: 1, far: 30 });
    this.scene.add(sun);
    this.camera.position.set(0, 0, 14);

    this.buildPapers();
    this.buildReport();
    this.buildMachine();

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.watcher = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.run(); });
    this.watcher.observe(host);
    document.addEventListener("visibilitychange", this.run);
    if (!opts.still && !opts.small) addEventListener("pointermove", this.onPointer, { passive: true });
    this.room = this.roomTarget = opts.clear ? 1 : 0;
    this.resize();
    this.warm();
    this.run();
  }

  /**
   * Prepares every shader, picture and shape before the first frame is shown.
   * Otherwise each one is prepared the moment it first appears, mid-scroll.
   */
  private warm() {
    const hidden: THREE.Object3D[] = [];
    this.scene.traverse((o) => {
      if (!o.visible) { o.visible = true; hidden.push(o); }
      const map = ((o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined)?.map;
      if (map) this.renderer.initTexture(map);
    });
    const culled: THREE.Object3D[] = [];
    this.scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    this.renderer.render(this.scene, this.camera);
    for (const o of culled) o.frustumCulled = true;
    for (const o of hidden) o.visible = false;
  }

  /** Opens or closes the space around the headline. */
  setClear(clear: boolean) {
    this.roomTarget = clear ? 1 : 0;
    if (this.opts.still) this.room = this.roomTarget;
    this.run();
  }

  /** Sets the papers circling, or lets them come to rest. */
  stir(on: boolean) {
    this.stirring = on && !this.opts.still;
    this.run();
  }

  /** Brings one sheet forward to be read. -1 puts it back. */
  read(i: number) {
    this.reading = this.opts.still ? -1 : i;
    this.run();
  }

  /** Hands the papers over to the cursors, starting afresh. */
  setHands(on: boolean) {
    this.hands = on && !this.opts.still;
    for (const k of ["look", "place", "toss", "ink"] as Deed[]) { this.want[k] = Array(FOUND).fill(0); this.deed[k] = Array(FOUND).fill(0); }
    this.run();
  }

  /** A cursor does something to a paper. The paper glides there by itself. */
  act(deed: Deed, i: number, to = 1) {
    this.want[deed][i] = to;
    if (deed === "ink" && !to) this.deed.ink[i] = 0;
    this.run();
  }

  /** Where the marked line on a sheet ends on screen, for the cursor drawing it. */
  tip(i: number): [number, number] | null {
    const m = this.lines[this.slot[i]];
    if (!m?.visible) return null;
    const v = this.corner.set(0.5, 0, 0).applyMatrix4(m.matrixWorld).project(this.camera);
    return v.z > 1 ? null : [((v.x + 1) / 2) * this.size.w, ((1 - v.y) / 2) * this.size.h];
  }

  /** The four corners of a sheet on screen, clockwise from the top left. Null when it is out of sight. */
  quad(i: number): number[] | null {
    const q = this.corners(i);
    if (!q) return null;
    const x = (q[0] + q[4]) / 2;
    const y = (q[1] + q[5]) / 2;
    for (let k = 0; k < FOUND; k++) {
      if (k === i || this.near[k] < Math.max(0.3, this.near[i])) continue;
      const f = this.corners(k);
      if (f && x > f[0] - 10 && x < f[4] + 10 && y > f[1] - 10 && y < f[5] + 10) return null; // behind the page being read
    }
    return q;
  }

  private corners(i: number): number[] | null {
    const m = this.sheets[i];
    if (!m?.visible) return null;
    const { w, h } = this.size;
    const out: number[] = [];
    for (const [x, y] of [[-0.5, 0.7], [0.5, 0.7], [0.5, -0.7], [-0.5, -0.7]]) {
      const v = this.corner.set(x * SW, y, 0.03).applyMatrix4(m.matrixWorld).project(this.camera);
      if (v.z > 1) return null;
      out.push(((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h);
    }
    return out;
  }

  /** Where the story should be. The scene glides there. */
  go(p: number, jump = false) {
    this.target = p;
    if (jump || this.opts.still) { this.progress = p; this.speed = 0; }
    this.run();
  }

  /** Swaps in the papers a real search found. `best` are the ones that made the cut. */
  setPapers(titles: string[], best: number[]) {
    this.queue = [];
    this.sheets.forEach((m, i) => {
      m.userData.used = i < titles.length;
      if (!titles[i]) { m.visible = false; return; }
      if (m.userData.title === titles[i]) return;
      m.userData.title = titles[i];
      // One page per frame: drawing thirty at once would stall the animation.
      this.queue.push(() => {
        const old = m.material.map;
        m.material.map = pageTexture(titles[i], i + 1);
        this.renderer.initTexture(m.material.map);
        old?.dispose();
      });
    });
    this.rank(best, titles.length);
    this.run();
  }

  private rank(best: number[] | undefined, count = FOUND) {
    const order = [...new Set([...(best ?? []), ...Array.from({ length: FOUND }, (_, i) => (i * 7 + 3) % FOUND)])].filter((i) => i < count).slice(0, Math.min(best?.length || BEST, BEST));
    this.count = count;
    this.picked = Math.min(order.length, BEST);
    this.slot = Array.from({ length: FOUND }, (_, i) => order.indexOf(i));
  }

  private sheetGeometry(bend: number) {
    const g = new THREE.PlaneGeometry(SW, SH, 8, 10);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      p.setZ(i, bend * (x * x * 0.55 + x * y * 0.28) + bend * 0.12 * Math.sin(y * 3));
    }
    g.computeVertexNormals();
    return g;
  }

  private buildPapers() {
    let s = 42;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const { titles, small } = this.opts;
    const scatter = (i: number): Pose => {
      const a = i * 2.39996;
      const r = 1.6 + Math.sqrt(rnd()) * 6.6;
      return pose(Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.72, -9 + rnd() * 11, (rnd() - 0.5) * 1.5, (rnd() - 0.5) * 1.7, (rnd() - 0.5) * 1.6);
    };
    const flat = this.sheetGeometry(0.22);
    for (let i = 0; i < FOUND; i++) {
      const m = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ map: pageTexture(titles[i % titles.length], i + 1), side: THREE.DoubleSide }));
      m.castShadow = m.receiveShadow = true;
      m.userData.title = titles[i % titles.length];
      this.sheets.push(m);
      this.raw.push(scatter(i));
      this.stage.add(m);
    }
    this.rank(this.opts.best);

    // The papers we did not need: four looks, drawn as instances so hundreds cost very little.
    const each = small ? 16 : 42;
    for (let k = 0; k < 4; k++) {
      const mesh = new THREE.InstancedMesh(
        this.sheetGeometry([0.5, -0.45, 0.3, -0.6][k]),
        new THREE.MeshLambertMaterial({ map: pageTexture(titles[(k * 7 + 5) % titles.length], 60 + k), side: THREE.DoubleSide }),
        each,
      );
      mesh.frustumCulled = false;
      mesh.userData.raw = Array.from({ length: each }, (_, i) => {
        const q = scatter(i * 4 + k + 31);
        return { ...q, x: q.x * 1.25, y: q.y * 1.2, z: q.z - 5 };
      });
      this.crowd.push(mesh);
      this.stage.add(mesh);
    }

    const bar = new THREE.PlaneGeometry(1, 1);
    const canary = new THREE.MeshStandardMaterial({ color: this.colors.evidence, emissive: this.colors.evidence, emissiveIntensity: 0.22, roughness: 0.7, side: THREE.DoubleSide });
    for (let i = 0; i < BEST; i++) {
      const m = new THREE.Mesh(bar, canary);
      m.castShadow = true;
      this.lines.push(m);
      this.stage.add(m);
    }
  }

  private buildReport() {
    const paper = new THREE.Mesh(
      new THREE.BoxGeometry(RW, RH, 0.035),
      new THREE.MeshLambertMaterial({ color: "#ffffff" }),
    );
    paper.castShadow = paper.receiveShadow = true;
    const label = (text: string, w: number, h: number, size: number, weight: number) =>
      new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: textTexture(text, w, h, { size, weight }), transparent: true, depthWrite: false, toneMapped: false }),
      );
    const title = label("Does sleep help you remember?", RW - 0.6, 0.86, 0.33, 700);
    title.position.set(0, 1.68, 0.03);
    this.report.add(paper, title);

    CLAIMS.forEach((text, i) => {
      const t = label(text, RW - 0.6, 0.6, 0.195, 500);
      t.position.set(0, claimY(i), 0.034);
      t.renderOrder = 2;
      const geo = new THREE.PlaneGeometry(RW - 0.44, 0.6);
      geo.translate((RW - 0.44) / 2, 0, 0); // grow from the left, like a marker stroke
      const mark = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: this.colors.evidence, toneMapped: false }));
      mark.position.set(-(RW - 0.44) / 2, claimY(i), 0.026);
      this.claims.push({ text: t, mark });
      this.report.add(t, mark);
    });

    this.scan = new THREE.Mesh(
      new THREE.PlaneGeometry(RW + 0.3, 0.05),
      new THREE.MeshBasicMaterial({ color: "#77777f", transparent: true, toneMapped: false }),
    );
    this.scan.position.z = 0.09;
    this.report.add(this.scan);
    this.stage.add(this.report);
  }

  private buildMachine() {
    const body = new THREE.MeshStandardMaterial({ color: this.colors.machine, roughness: 0.45, metalness: 0.1 });
    const front = new THREE.Mesh(new THREE.BoxGeometry(4, 0.56, 0.34), body);
    front.position.z = 0.27;
    const back = new THREE.Mesh(new THREE.BoxGeometry(4, 0.56, 0.34), body);
    back.position.z = -0.27;
    const lip = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.03, 0.05), new THREE.MeshBasicMaterial({ color: this.colors.reject, toneMapped: false }));
    lip.position.set(0, 0.275, 0.12);
    const ends = [-1.94, 1.94].map((x) => {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.9), body);
      e.position.x = x;
      return e;
    });
    for (const m of [front, back, ...ends]) m.castShadow = m.receiveShadow = true;
    this.machine.add(front, back, lip, ...ends);
    this.stage.add(this.machine);

    // The false claim is 18 strips from the start. They only come apart below the blades.
    const n = 18;
    const w = RW - 0.44;
    const map = textTexture(CLAIMS[BAD], w, 0.6, { size: 0.195, weight: 500, fill: this.colors.reject, pad: 0.08 });
    const mat = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
    for (let i = 0; i < n; i++) {
      const g = new THREE.PlaneGeometry(w / n, 0.6, 1, 10);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / n);
      g.userData.flat = (g.attributes.position.array as Float32Array).slice();
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      m.userData = { x: (i + 0.5) * (w / n) - w / 2, a: Math.sin(i * 12.9) , b: Math.cos(i * 7.7) };
      this.strips.push(m);
      this.stage.add(m);
    }
  }

  private onPointer = (e: PointerEvent) => {
    this.pointer.x = (e.clientX / innerWidth) * 2 - 1;
    this.pointer.y = (e.clientY / innerHeight) * 2 - 1;
  };

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.wide = w / h > 1.05;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Words sit on the left on wide screens and on top on tall ones, so the action moves aside.
    this.size = { w, h };
    this.pull = this.wide ? 1 : clamp(1.04 / (w / h), 1, 2.25);
    this.cloud = this.raw.map(this.part);
    for (const mesh of this.crowd) mesh.userData.poses = (mesh.userData.raw as Pose[]).map(this.part);
    this.fog.near = 15 * this.pull;
    this.fog.far = 36 * (0.4 + 0.6 * this.pull);
    this.draw();
  }

  /** Moves opening papers out from behind the headline, whatever the screen's shape. */
  private part = (q: Pose): Pose => {
    const h = Math.tan((16 * Math.PI) / 180) * (SHOTS[0][2] * this.pull - q.z);
    const w = h * this.camera.aspect;
    const [cy, rx, ry] = this.wide ? [0.3, 0.66, 0.5] : [0.42, 1.15, 0.5];
    const dx = q.x / w / rx;
    const dy = (q.y / h - cy) / ry;
    const r = Math.hypot(dx, dy) || 0.01;
    if (r >= 1.25) return q;
    const k = (1.02 + r * 0.28) / r;
    return { ...q, x: dx * k * rx * w, y: (dy * k * ry + cy) * h };
  };

  private open(raw: Pose, parted: Pose): Pose {
    const k = this.room;
    const x = mix(raw.x, parted.x, k);
    const y = mix(raw.y, parted.y, k);
    if (!this.turn) return { ...raw, x, y };
    // Papers nearer the middle go round a little faster, like leaves in a whirl.
    const a = this.turn * (1 + 1.6 / (2 + Math.hypot(raw.x, raw.y)));
    const c = Math.cos(a);
    const s = Math.sin(a);
    return { ...raw, x: x * c - y * s * 1.3, y: (x * s) / 1.3 + y * c };
  }

  private place(o: THREE.Object3D, q: Pose) {
    o.position.set(q.x, q.y, q.z);
    o.rotation.set(q.rx, q.ry, q.rz);
    o.scale.setScalar(q.s);
  }

  private update() {
    const p = this.progress;
    const t = this.clock;
    // Everything hangs in the air a little, except while the slip is lined up with the shredder.
    const hover = (n: number) => Math.sin(t * 0.7 + n * 1.7) * 0.04;
    const drift = 1 - span(p, 0.1, 0.9);

    // Both grids stay centred however many papers there are.
    const cols = Math.min(6, this.count);
    const rows = Math.ceil(this.count / cols);
    const bCols = this.picked > 6 ? 4 : Math.min(3, this.picked);
    const bRows = Math.ceil(this.picked / bCols);

    const front = pose(0, (this.wide ? 0 : 0.7) + hover(3), 2.3, 0.02, -this.stage.rotation.y * 0.8, 0, this.wide ? 2.1 : 1.9);
    this.sheets.forEach((m, i) => {
      const c = this.open(this.raw[i], this.cloud[i]);
      const float = pose(c.x, c.y + Math.sin(t * 0.32 + i) * 0.22, c.z, c.rx + Math.sin(t * 0.22 + i * 2) * 0.14, c.ry + Math.cos(t * 0.19 + i) * 0.18, c.rz);
      const col = i % cols;
      const row = Math.floor(i / cols);
      const bow = col - (cols - 1) / 2;
      const wall = pose(bow * 1.24, ((rows - 1) / 2 - row) * 1.56, -3.4 + bow * bow * 0.16, 0, -bow * 0.13, 0);
      const late = (col + row) * 0.03;
      const { look, place, toss } = this.deed;
      let q = between(float, wall, this.hands ? Math.max(ease(place[i]), span(p, 1.02 + late * 0.4, 1.3 + late * 0.4)) : span(p, 0.08 + late, 0.72 + late));
      // Looked at: it turns to face you and comes a little closer.
      if (this.hands && look[i] > 0.002) q = between(q, pose(q.x * 0.92, q.y * 0.92, Math.max(q.z, 0) + 1, 0, -this.stage.rotation.y, 0, 1.12), look[i]);
      const k = this.slot[i];
      if (k >= 0) {
        const c4 = k % bCols - (bCols - 1) / 2;
        const r3 = (bRows - 1) / 2 - Math.floor(k / bCols);
        q = between(q, pose(c4 * 1.42, r3 * 1.86, 0.2, 0, 0, 0, 1.18), span(p, 1.08 + k * 0.015, 1.6 + k * 0.015));
        q = between(q, pose(c4 * 4.4, r3 * 4.6 + 1, -26, 0.5, c4, 0.3, 1), span(p, 2.2 + k * 0.012, 2.85));
      } else {
        q = between(q, pose(bow * 3, -9 - row, -24, 1.2, bow * 0.5, bow * 0.3), span(p, 1.05 + late * 0.7, 1.7));
      }
      q.y += hover(i) * span(p, 0.6, 1);
      if (this.hands && toss[i] > 0.002) {
        const k2 = toss[i] * toss[i];
        q = { ...q, x: q.x + (bow < 0 ? -1 : 1) * k2 * 11, y: q.y + toss[i] * 1.6 - k2 * 9, z: q.z + toss[i] * 2.4, rx: q.rx + k2 * 1.4, rz: q.rz + (bow < 0 ? 1 : -1) * k2 * 2.6 };
      }
      const n = ease(this.near[i]);
      if (n > 0) q = between(q, front, n);
      this.place(m, q);
      if (m.userData.used !== false) m.visible = p < 2.9 && (k >= 0 || p < 1.72) && !(this.hands && toss[i] > 0.985);
    });

    this.crowd.forEach((mesh, k) => {
      const away = span(p, 0.02, 0.85);
      if (!(mesh.visible = away < 0.995)) return;
      const raw = mesh.userData.raw as Pose[];
      (mesh.userData.poses as Pose[]).forEach((parted, i) => {
        const c = this.open(raw[i], parted);
        const id = i * 4 + k;
        this.place(this.tmp, {
          ...c,
          x: c.x * (1 + away * 0.9), y: c.y + Math.sin(t * 0.26 + id) * 0.28 * drift + away * (c.y > 0 ? 3 : -3), z: c.z - away * 27,
          rx: c.rx + Math.sin(t * 0.18 + id) * 0.16 + away, ry: c.ry + Math.cos(t * 0.16 + id) * 0.2,
        });
        this.tmp.updateMatrix();
        mesh.setMatrixAt(i, this.tmp.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });

    // Report and shredder move as one set, so the slip always meets the slot.
    const rise = span(p, 2.15, 2.8);
    const check = span(p, 3.0, 3.25);
    const end = span(p, 4.35, 4.9);
    const lift = mix(mix(0, 1.0, check), 0, end);
    const size = mix(mix(1.14, 0.9, check), 1.16, end);
    this.report.visible = rise > 0.001;
    const loose = 1 - span(p, 2.98, 3.1) + end;
    this.report.position.set(0, mix(-8, lift, rise) + hover(0) * 1.4 * loose * rise, 0.3);
    this.report.rotation.set(mix(-0.7, 0, rise) + hover(1) * 0.25 * loose, mix(0, -0.2, end) + hover(2) * 0.5 * loose, mix(0.1, 0, rise) + end * 0.025);
    this.report.scale.setScalar(size);

    const spots = CLAIMS.length;
    this.lines.forEach((m, i) => {
      const sheet = this.slot.indexOf(i);
      m.visible = sheet >= 0 && p > 1.55 && p < 2.98;
      if (!m.visible) return;
      const from = this.sheets[sheet];
      const ink = this.hands ? Math.max(0.0001, this.deed.ink[sheet]) : 1;
      const lit = this.hands ? ink : span(p, 1.6 + i * 0.018, 1.86 + i * 0.018);
      const fly = span(p, 2.12 + i * 0.022, 2.62 + i * 0.022);
      const spot = i % spots;
      const third = Math.floor(i / spots);
      const c4 = i % bCols - (bCols - 1) / 2;
      const sx = c4 * 1.42;
      const sy = ((bRows - 1) / 2 - Math.floor(i / bCols)) * 1.86 - 0.18 - (i % 3) * 0.12 + hover(sheet);
      const settle = span(p, 2.74, 2.95);
      const held = lit * (1 - settle);
      const arc = Math.sin(fly * Math.PI);
      m.position.set(
        mix(sx, (third - 1) * 0.98 * size, fly),
        mix(sy, this.report.position.y + claimY(spot) * size, fly) + arc * 0.4,
        mix(fly > 0 ? 0.32 : from.position.z + 0.12, 0.42, fly) + arc * 1.5,
      );
      m.rotation.set(arc * 0.5, arc * c4 * 0.5, arc * 0.35 * c4);
      m.scale.set(mix(0.98, 0.98 * size, fly) * lit, 0.25 * Math.max(0.001, this.hands ? 1 - settle : held), 1);
      const n = 1 - fly;
      if (this.near[sheet] > 0 && n > 0) {
        // The marked line stays on its page as the page comes forward.
        const grow = from.scale.x / 1.18;
        const drop = (0.18 + (i % 3) * 0.12) * grow;
        const turn = from.rotation.y;
        m.position.lerp(this.tmp.position.set(from.position.x + Math.sin(turn) * 0.12, from.position.y - drop, from.position.z + 0.14), n);
        m.rotation.y = mix(m.rotation.y, turn, n);
        m.scale.x *= mix(1, grow, n);
        m.scale.y *= mix(1, grow, n);
      }
      if (ink < 1) {
        // Drawn from the left, like a real marker stroke.
        const back = (m.scale.x / ink) * (1 - ink) * 0.5;
        m.position.x -= Math.cos(m.rotation.y) * back;
        m.position.z += Math.sin(m.rotation.y) * back;
      }
    });

    const scanY = mix(RH / 2, -RH / 2 + 0.3, clamp((p - 3.2) / 0.5));
    this.scan.position.y = scanY;
    this.scan.material.opacity = span(p, 3.14, 3.2) * (1 - span(p, 3.7, 3.76));
    this.scan.visible = this.scan.material.opacity > 0.01;
    const close = span(p, 4.3, 4.7);
    this.claims.forEach(({ text, mark }, i) => {
      const y = claimY(i) + (i > BAD ? close * 0.82 : 0);
      text.position.y = mark.position.y = y;
      text.material.opacity = i === BAD && p > 3.42 ? 0 : span(p, 2.72 + i * 0.04, 2.92 + i * 0.04);
      const passed = 3.2 + ((RH / 2 - claimY(i)) / (RH - 0.3)) * 0.5;
      const stroke = i === BAD ? 0 : span(p, passed, passed + 0.14);
      mark.scale.x = Math.max(0.0001, stroke);
      mark.visible = stroke > 0.001;
    });

    const machineIn = span(p, 3.02, 3.3) * (1 - span(p, 4.4, 4.75));
    const mz = 1.15;
    const my = mix(-8, -2.35, machineIn);
    this.machine.visible = machineIn > 0.001;
    this.machine.position.set(0, my, mz);

    const out = span(p, 3.44, 3.62); // slip leaves the page
    const down = clamp((p - 3.6) / 0.72); // and is fed through at a steady pace
    const startY = this.report.position.y + claimY(BAD) * size;
    const slipS = mix(size, 1, out);
    const y0 = mix(startY, my + 0.75, out);
    const blade = my - 0.05;
    this.strips.forEach((m) => {
      m.visible = p > 3.42 && p < 4.75;
      if (!m.visible) return;
      const { x, a, b } = m.userData as { x: number; a: number; b: number };
      const y = y0 - down * 2.15;
      const free = clamp((blade - y - 0.1) / 1.4);
      const fall = free * free * (0.75 + a * 0.45) + span(p, 4.28, 4.75) * 6;
      const geo = m.geometry as THREE.PlaneGeometry;
      const flat = geo.userData.flat as Float32Array;
      const pos = geo.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const ly = flat[k * 3 + 1];
        const cut = clamp((blade - (y + ly)) / 0.7); // how far this point is past the blades
        pos.setX(k, flat[k * 3] + a * 0.12 * cut * cut);
        pos.setZ(k, (b * 0.42 * cut * cut) + Math.sin(ly * 6 + a * 4) * 0.08 * cut);
      }
      pos.needsUpdate = true;
      m.position.set(x * slipS + a * free * 0.5, y - fall, mix(0.36, mz, out) + b * free * 0.5);
      m.rotation.set(free * b * 1.6, free * a * 1.8, free * a * 0.9);
      m.scale.setScalar(slipS);
    });

    // The opening is centred. After that the action leans away from the caption.
    const aside = span(p, 0.1, 0.85);
    const { w, h } = this.size;
    if (this.wide) this.camera.setViewOffset(w, h, -w * 0.15 * aside, 0, w, h);
    else this.camera.setViewOffset(w, h, 0, h * (0.13 + 0.12 * (1 - this.room)) * aside, w, h);
    this.stage.rotation.y = shot(p, 3) + this.pointer.cx * 0.05;
    this.stage.rotation.x = shot(p, 4) + this.pointer.cy * 0.03;
    this.camera.position.set(0, shot(p, 1) * (this.wide ? 1 : 0.62), shot(p, 2) * this.pull);
  }

  private draw() {
    this.update();
    this.renderer.render(this.scene, this.camera);
  }

  private run = () => {
    if (this.raf || !this.visible || document.hidden) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  };

  private tick = (now: number) => {
    this.raf = 0;
    const real = now - this.last;
    const dt = Math.min(0.05, Math.max(0.001, real / 1000));
    this.last = now;
    if (!this.opts.still) this.clock += dt;
    // A critically damped spring: it speeds up and slows down gently, and never overshoots.
    const w = 9;
    const x = w * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const gap = this.progress - this.target;
    const push = (this.speed + w * gap) * dt;
    this.speed = (this.speed - w * push) * decay;
    this.progress = this.target + (gap + push) * decay;
    if (Math.abs(this.target - this.progress) < 0.0002 && Math.abs(this.speed) < 0.002) { this.progress = this.target; this.speed = 0; }
    this.room += (this.roomTarget - this.room) * (1 - Math.exp(-dt * 3.2));
    if (Math.abs(this.roomTarget - this.room) < 0.001) this.room = this.roomTarget;
    // Search motion winds up and down gently, then the papers finish their round.
    this.stirSpeed += ((this.stirring ? 0.34 : 0) - this.stirSpeed) * (1 - Math.exp(-dt * 1.6));
    this.turn += this.stirSpeed * dt;
    if (!this.stirring && this.turn && (this.progress > 0.9 || this.room > 0.02)) {
      const settle = this.progress > 0.9 ? 0 : this.turn * Math.exp(-dt * 2.4);
      this.turn = settle < 0.0005 ? 0 : settle;
      if (!this.turn) this.stirSpeed = 0;
    }
    for (let i = 0; i < FOUND; i++) {
      const step = dt / 0.95;
      this.near[i] = clamp(this.near[i] + (i === this.reading ? step : -step));
      if (this.hands) {
        const { deed: d, want: w2 } = this;
        d.look[i] += (w2.look[i] - d.look[i]) * (1 - Math.exp(-dt * 7));
        d.place[i] = clamp(d.place[i] + (w2.place[i] ? dt / 0.85 : 0));
        d.toss[i] = clamp(d.toss[i] + (w2.toss[i] ? dt / 0.9 : 0));
        d.ink[i] = clamp(d.ink[i] + (w2.ink[i] ? dt / 0.75 : 0));
      }
    }
    this.pointer.cx += (this.pointer.x - this.pointer.cx) * (1 - Math.exp(-dt * 3));
    this.pointer.cy += (this.pointer.y - this.pointer.cy) * (1 - Math.exp(-dt * 3));
    this.queue.shift()?.();
    this.draw();
    this.judge(real);
    // Reduced motion: rest as soon as the scene has arrived.
    const settled = this.progress === this.target && !this.queue.length && Math.abs(this.pointer.x - this.pointer.cx) + Math.abs(this.pointer.y - this.pointer.cy) < 0.002;
    if (settled && this.opts.still) return;
    if (this.visible && !document.hidden) this.raf = requestAnimationFrame(this.tick);
  };

  /**
   * Keeps the motion smooth on slower devices by giving up detail nobody will
   * miss, one step at a time: blur behind the glass, sharpness, then shadows.
   */
  private judge(ms: number) {
    if (ms > 250 || this.queue.length) return; // a tab switch or page swap, not a slow device
    this.frame += (ms - this.frame) * 0.06;
    if (++this.judged < (this.frame > 38 ? 12 : 45) || this.frame < 21) return;
    this.judged = 0;
    this.frame = 16;
    const root = document.documentElement;
    if (!("calm" in root.dataset)) root.dataset.calm = "";
    else if (this.ratio > 1) this.setRatio(1);
    else if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.enabled = false;
      this.scene.traverse((o) => { if (o instanceof THREE.DirectionalLight) o.castShadow = false; });
    } else if (this.ratio > 0.75) this.setRatio(0.75);
  }

  private setRatio(r: number) {
    this.ratio = r;
    this.renderer.setPixelRatio(r);
    this.resize();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.raf = 1; // stops run() from starting again
    this.observer.disconnect();
    this.watcher.disconnect();
    document.removeEventListener("visibilitychange", this.run);
    removeEventListener("pointermove", this.onPointer);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const mat of [m.material].flat()) {
        (mat as THREE.MeshStandardMaterial | undefined)?.map?.dispose();
        mat?.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
