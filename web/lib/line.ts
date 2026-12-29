// The living line: TAIZU's mark is one closed line shaped like glasses, and this draws it as a real string.
// It can be plucked, carries light while TAIZU thinks, and opens into a sound wave while you talk.
// It sleeps whenever nothing moves, so a resting page costs nothing.
import { LOGO_PATH } from "@/components/Logo";

export type LineMood = "rest" | "think" | "listen" | "paint";
export type LineTone = "chat" | "code" | "image";
/** level: 0 to 1, how loud. bands: low to high frequencies, each 0 to 1. */
export type Sound = { level: number; bands: ArrayLike<number> };

type RGB = [number, number, number];
type Shape = { n: number; x: Float32Array; y: Float32Array; nx: Float32Array; ny: Float32Array; s: Float32Array; side: Int8Array };

// The line itself, and the lights it splits into when it moves: like glass, blue to one side and orange to the other.
type Tone = { line: RGB[]; split: RGB[] };
const TONES: Record<LineTone, { dark: Tone; light: Tone }> = {
  chat: {
    dark: { line: [[255, 59, 82], [255, 120, 96], [255, 59, 82]], split: [[52, 128, 255], [255, 150, 60], [255, 70, 150]] },
    light: { line: [[238, 36, 62], [255, 92, 70], [238, 36, 62]], split: [[40, 112, 255], [255, 140, 40], [236, 60, 150]] },
  },
  code: {
    dark: { line: [[38, 200, 214], [120, 240, 206], [70, 160, 255]], split: [[60, 110, 255], [90, 255, 190], [40, 220, 255]] },
    light: { line: [[8, 146, 168], [20, 176, 146], [30, 110, 220]], split: [[40, 90, 240], [20, 190, 140], [0, 170, 210]] },
  },
  image: {
    dark: { line: [[255, 96, 158], [255, 184, 92], [138, 130, 255]], split: [[110, 110, 255], [255, 170, 70], [255, 80, 190]] },
    light: { line: [[226, 50, 124], [238, 140, 30], [96, 88, 234]], split: [[90, 80, 240], [245, 150, 30], [230, 40, 150]] },
  },
};

const shapes = new Map<number, Shape>();
/** The mark as n points around its centre, in the units of its own drawing (160 wide). */
export function markShape(n: number): Shape {
  const known = shapes.get(n);
  if (known) return known;
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", LOGO_PATH);
  const len = p.getTotalLength();
  const x = new Float32Array(n), y = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n), s = new Float32Array(n), side = new Int8Array(n);
  let left = 0, right = 0;
  for (let i = 0; i < n; i++) {
    const q = p.getPointAtLength((i / n) * len);
    x[i] = q.x - 80;
    y[i] = q.y - 38.6;
    if (x[i] < x[left]) left = i;
    if (x[i] > x[right]) right = i;
  }
  for (let i = 0; i < n; i++) {
    const a = (i + 1) % n, b = (i + n - 1) % n;
    const dx = x[a] - x[b], dy = y[a] - y[b], l = Math.hypot(dx, dy) || 1;
    nx[i] = dy / l;
    ny[i] = -dx / l;
    // Where this point lies when the loop opens: s runs left to right, once along the top and once along the bottom.
    const half = n / 2;
    if (i <= left) { s[i] = 0.5 - 0.5 * (i / left); side[i] = -1; }
    else if (i <= half) { s[i] = 0.5 * ((i - left) / (half - left)); side[i] = 1; }
    else if (i <= right) { s[i] = 0.5 + 0.5 * ((i - half) / (right - half)); side[i] = 1; }
    else { s[i] = 0.5 + 0.5 * ((n - i) / (n - right)); side[i] = -1; }
  }
  const made = { n, x, y, nx, ny, s, side };
  shapes.set(n, made);
  return made;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const css = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export type LineOptions = { markWidth: number; weight: number; interactive: boolean; sound?: () => Sound };

export class LineEngine {
  private ctx: CanvasRenderingContext2D;
  private shape: Shape;
  private u: Float32Array; // how far each point is off the mark
  private v: Float32Array;
  private px: Float32Array;
  private py: Float32Array;
  private colors: RGB[];
  private w = 0;
  private h = 0;
  private dpr = 1;
  private mood: LineMood = "rest";
  private tone: LineTone = "chat";
  private open = 0; // 0: the glasses, 1: a sound wave
  private openV = 0;
  private light = 0; // how bright the travelling light is
  private head = 0; // where it is on the loop, 0 to 1
  private glintLeft = 0; // a single light passing by now and then while at rest
  private amp = new Float32Array(40);
  private loud = 0;
  private time = 0;
  private last = 0;
  private raf = 0;
  private nap = 0;
  private seen = true;
  private mouse: { x: number; y: number } | null = null;
  private drop: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, private o: LineOptions) {
    this.ctx = canvas.getContext("2d")!;
    this.shape = markShape(o.markWidth < 90 ? 96 : 192);
    const n = this.shape.n;
    this.u = new Float32Array(n);
    this.v = new Float32Array(n);
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.colors = this.wanted().line.map((c) => [...c] as RGB);
    const size = new ResizeObserver(() => { this.fit(); this.wake(); });
    size.observe(canvas);
    const view = new IntersectionObserver((e) => { this.seen = e[e.length - 1].isIntersecting; if (this.seen) this.wake(); else this.sleep(); });
    view.observe(canvas);
    const theme = new MutationObserver(() => this.wake());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const vis = () => { if (document.hidden) this.sleep(); else this.wake(); };
    document.addEventListener("visibilitychange", vis);
    this.drop.push(() => size.disconnect(), () => view.disconnect(), () => theme.disconnect(), () => document.removeEventListener("visibilitychange", vis));
    if (o.interactive) {
      const move = (e: PointerEvent) => this.touch(e);
      window.addEventListener("pointermove", move, { passive: true });
      this.drop.push(() => window.removeEventListener("pointermove", move));
    }
    this.fit();
    this.wake();
  }

  set(mood: LineMood, tone: LineTone) {
    if (mood === "rest" && (this.mood === "think" || this.mood === "paint")) this.ring(1.6); // done: one last shiver
    this.mood = mood;
    this.tone = tone;
    this.wake();
  }

  /** A shiver through the whole line. */
  ring(strength: number) {
    const { n } = this.shape;
    for (let i = 0; i < n; i++) this.v[i] += Math.sin((i / n) * Math.PI * 8) * strength * 34;
    this.wake();
  }

  stop() {
    this.sleep();
    clearTimeout(this.nap);
    this.drop.forEach((f) => f());
  }

  private wanted(): Tone {
    return TONES[this.tone][document.documentElement.dataset.theme === "light" ? "light" : "dark"];
  }

  private fit() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
  }

  // The pointer brushing past pulls the string along.
  private touch(e: PointerEvent) {
    if (!this.seen || this.open > 0.2) return;
    const r = this.canvas.getBoundingClientRect();
    const k = this.o.markWidth / 160;
    const x = (e.clientX - r.left - r.width / 2) / k, y = (e.clientY - r.top - r.height / 2) / k;
    const was = this.mouse;
    this.mouse = { x, y };
    if (!was || Math.abs(x) > 110 || Math.abs(y) > 74) return;
    const mx = Math.max(-26, Math.min(26, x - was.x)), my = Math.max(-26, Math.min(26, y - was.y));
    const { n, x: bx, y: by, nx, ny } = this.shape;
    let hit = false;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(bx[i] - x, by[i] - y);
      if (d > 15) continue;
      const f = 1 - d / 15;
      this.v[i] += (mx * nx[i] + my * ny[i]) * f * f * 26;
      hit = true;
    }
    if (hit) this.wake();
  }

  private sleep() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private wake() {
    clearTimeout(this.nap);
    if (this.raf || !this.seen || document.hidden) return;
    this.last = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    this.time += dt;
    this.move(dt);
    this.draw();
    if (this.busy()) { this.raf = requestAnimationFrame(this.frame); return; }
    this.raf = 0;
    // At rest: sleep, and let one light pass through every few seconds.
    this.nap = window.setTimeout(() => { this.glintLeft = 1; this.wake(); }, 5200 + Math.random() * 3600);
  };

  private busy(): boolean {
    if (this.mood !== "rest" || this.glintLeft > 0 || this.light > 0.01 || this.open > 0.002 || Math.abs(this.openV) > 0.002) return true;
    const want = this.wanted().line;
    if (this.colors.some((c, i) => Math.abs(c[0] - want[i][0]) + Math.abs(c[1] - want[i][1]) + Math.abs(c[2] - want[i][2]) > 2)) return true;
    let e = 0;
    for (let i = 0; i < this.shape.n; i++) e += Math.abs(this.u[i]) + Math.abs(this.v[i]) * 0.02;
    return e / this.shape.n > 0.012;
  }

  private move(dt: number) {
    const { n } = this.shape;
    const { u, v } = this;
    const want = this.wanted().line, ease = 1 - Math.exp(-dt * 5);
    this.colors.forEach((c, i) => { for (let j = 0; j < 3; j++) c[j] = mix(c[j], want[i][j], ease); });

    // Opening and closing is a spring too, so it overshoots a touch.
    const goal = this.mood === "listen" ? 1 : 0;
    this.openV += ((goal - this.open) * 70 - this.openV * 12.5) * dt;
    this.open += this.openV * dt;

    const heard = this.mood === "listen" ? this.o.sound?.() : undefined;
    const lvl = heard ? heard.level : 0;
    this.loud = mix(this.loud, lvl, 1 - Math.exp(-dt * (lvl > this.loud ? 22 : 7)));
    for (let i = 0; i < this.amp.length; i++) {
      const b = heard?.bands.length ? heard.bands[Math.min(heard.bands.length - 1, Math.floor((i / this.amp.length) * heard.bands.length))] : 0;
      this.amp[i] = mix(this.amp[i], b, 1 - Math.exp(-dt * (b > this.amp[i] ? 24 : 8)));
    }

    // Light: runs round the loop while thinking or painting, or passes once as a glint.
    const working = this.mood === "think" || this.mood === "paint";
    this.light = mix(this.light, working || this.glintLeft > 0 ? 1 : 0, 1 - Math.exp(-dt * 6));
    const speed = working ? 0.62 : 0.42;
    this.head = (this.head + speed * dt) % 1;
    if (this.glintLeft > 0 && !working) this.glintLeft = Math.max(0, this.glintLeft - speed * dt);
    if (working) {
      const push = this.mood === "paint" ? 150 : 74;
      for (const lead of [0, 0.5]) {
        const at = Math.floor(((this.head + lead) % 1) * n);
        for (let j = -4; j <= 4; j++) v[(at + j + n) % n] += Math.cos(this.time * 9 + lead * 7) * push * (1 - Math.abs(j) / 5) * dt * 6;
      }
    }

    // A string: every point is pulled by its neighbours, back to the mark, and slowed by the air.
    const steps = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / steps;
    const pull = 8200 * (n / 192) * (n / 192);
    for (let k = 0; k < steps; k++) {
      for (let i = 0; i < n; i++) {
        const near = u[(i + 1) % n] + u[(i + n - 1) % n] - 2 * u[i];
        v[i] += (pull * near - 46 * u[i] - 3.1 * v[i]) * h;
      }
      for (let i = 0; i < n; i++) u[i] = Math.max(-13, Math.min(13, u[i] + v[i] * h));
    }
  }

  // Works out one strand. Strand 0 is the line itself; the others trail it, like a string seen while it swings.
  private strand(k: number) {
    const { n, x, y, nx, ny, s, side } = this.shape;
    const scale = this.o.markWidth / 160;
    const wide = (this.w * 0.94) / scale, tall = (this.h * 0.47) / scale;
    const t = this.time, m = Math.max(0, this.open);
    const swing = k === 0 ? 1 : 1 - k * 0.55;
    for (let i = 0; i < n; i++) {
      let X = x[i] + nx[i] * this.u[i] * swing, Y = y[i] + ny[i] * this.u[i] * swing;
      if (m > 0.001) {
        const q = s[i], far = Math.abs(q - 0.5) * 2;
        const body = Math.pow(Math.sin(Math.PI * q), 1.7);
        const at = far * (this.amp.length - 1), lo = Math.floor(at), band = mix(this.amp[lo], this.amp[Math.min(this.amp.length - 1, lo + 1)], at - lo);
        // Three slow swells of different lengths: they meet and part, so the wave never repeats itself.
        const swell = 0.5 + 0.28 * Math.sin(q * (9 + k * 2.6) - t * (4.6 + k * 1.1) + k * 2.1) + 0.22 * Math.sin(q * (15 - k * 2.2) + t * (3.1 + k * 0.7) + k * 4.3);
        const lift = body * (1.2 + tall * Math.min(1, 0.72 * this.loud + 0.42 * band) * swell * (k ? 1.12 - k * 0.1 : 0.86));
        const wx = (q - 0.5) * wide, wy = side[i] * lift + Math.sin(q * 7 + t * 1.7 + k) * (0.8 + 2.4 * this.loud) * body;
        // The middle opens first, the ends follow.
        const o = Math.max(0, Math.min(1.06, m * 1.45 - far * 0.45 * (1 - Math.min(1, m))));
        X = mix(X, wx, o);
        Y = mix(Y, wy, o);
      }
      this.px[i] = this.w / 2 + X * scale;
      this.py[i] = this.h / 2 + Y * scale;
    }
  }

  private trace() {
    const { ctx, px, py } = this;
    const n = this.shape.n;
    ctx.beginPath();
    ctx.moveTo((px[n - 1] + px[0]) / 2, (py[n - 1] + py[0]) / 2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      ctx.quadraticCurveTo(px[i], py[i], (px[i] + px[j]) / 2, (py[i] + py[j]) / 2);
    }
    ctx.closePath();
  }

  private paintLine(alpha: number, thin: number) {
    const { ctx } = this;
    const half = Math.min(this.w * 0.47, (this.o.markWidth / 2) * mix(1.02, this.w / this.o.markWidth, Math.max(0, Math.min(1, this.open))));
    const slide = this.mood === "paint" ? Math.sin(this.time * 1.1) * half * 0.7 : 0;
    const g = ctx.createLinearGradient(this.w / 2 - half + slide, 0, this.w / 2 + half + slide, this.h * 0.2);
    this.colors.forEach((c, i) => g.addColorStop(i / (this.colors.length - 1), css(c, alpha)));
    ctx.strokeStyle = g;
    ctx.lineWidth = thin;
    ctx.stroke();
  }

  private draw() {
    const { ctx, dpr } = this;
    if (!this.w) return;
    const dark = document.documentElement.dataset.theme !== "light";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
    const k = this.o.markWidth / 160;
    const m = Math.max(0, Math.min(1, this.open));
    const line = Math.max(1.6, this.o.weight * k * mix(1, 0.42, m));
    const small = this.o.markWidth < 90;

    // Trailing strands first, then the line on top.
    let stir = 0;
    for (let i = 0; i < this.shape.n; i += 6) stir = Math.max(stir, Math.abs(this.u[i]));
    const trail = Math.max(m, Math.min(1, stir / 5));
    if (trail > 0.04) {
      const split = this.wanted().split;
      for (let k = 3; k >= 1; k--) {
        const c = split[k - 1];
        this.strand(k);
        this.trace();
        if (m > 0.05) {
          ctx.fillStyle = css(c, (dark ? 0.13 : 0.1) * m * Math.min(1, 0.35 + this.loud * 1.6));
          ctx.fill();
        }
        ctx.strokeStyle = css(c, (dark ? 0.62 : 0.5) * trail);
        ctx.lineWidth = Math.max(1, line * 0.5);
        ctx.stroke();
      }
    }
    this.strand(0);
    this.trace();
    const glow = (dark ? 1 : 0.5) * (1 + this.loud * 0.9 + this.light * 0.25);
    if (!small) {
      this.paintLine(0.045 * glow, line * 8);
      this.paintLine(0.075 * glow, line * 4.4);
    }
    this.paintLine(0.16 * glow, line * 2.2);
    this.paintLine(1, line);

    if (this.light > 0.02) this.drawLight(line, dark);
  }

  // The travelling light: a bright head with a tail that fades out behind it.
  private drawLight(line: number, dark: boolean) {
    const { ctx, px, py } = this;
    const n = this.shape.n, tail = Math.round(n * 0.17);
    const heads = this.mood === "think" || this.mood === "paint" ? [0, 0.5] : [0];
    ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
    for (const lead of heads) {
      const at = Math.floor(((this.head + lead) % 1) * n);
      for (let j = 0; j < tail; j++) {
        const a = (at - j + n) % n, b = (at - j - 1 + n) % n, f = 1 - j / tail;
        ctx.beginPath();
        ctx.moveTo(px[a], py[a]);
        ctx.lineTo(px[b], py[b]);
        ctx.strokeStyle = `rgba(255,255,255,${(dark ? 0.85 : 0.95) * f * f * this.light})`;
        ctx.lineWidth = line * (0.34 + 0.4 * f);
        ctx.stroke();
      }
    }
  }
}
