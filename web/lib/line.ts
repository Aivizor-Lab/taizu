// The living line: TAIZU's mark is one closed line shaped like glasses, and this moves it like a string.
// Light runs through it while TAIZU thinks or paints, and it opens into a sound wave while you talk.
import { LOGO_PATH } from "@/components/Logo";

export type LineMood = "think" | "listen" | "paint";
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
    const a = (i + 1) % n, b = (i + n - 1) % n, dx = x[a] - x[b], dy = y[a] - y[b], l = Math.hypot(dx, dy) || 1;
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

const BANDS = 32;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const css = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export type LineOptions = { mark: number; weight: number; mood: LineMood; tone: LineTone; sound: () => Sound };

/**
 * Runs the line on a canvas until the returned function is called. It rests while it can't be seen.
 * mark: how wide the glasses are, in pixels. weight: how thick the line is, in the units of the mark.
 * A new mood in `o` takes over from wherever the line is: the wave of a voice closes into the glasses again.
 */
export function runLine(canvas: HTMLCanvasElement, o: LineOptions): () => void {
  const ctx = canvas.getContext("2d")!;
  const shape = markShape(o.mark < 90 ? 96 : 192), { n } = shape, k = o.mark / 160, small = o.mark < 90;
  const off = new Float32Array(n), speed = new Float32Array(n), px = new Float32Array(n), py = new Float32Array(n), amp = new Float32Array(BANDS);
  let w = 0, h = 0, dpr = 1, open = 0, openV = 0, light = 0, head = 0, loud = 0, time = Math.random() * 9, last = 0, raf = 0, seen = true;

  const fit = () => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  };

  const move = (dt: number) => {
    time += dt;
    // Opening is a spring too, so it goes a touch too far and comes back.
    openV += (((o.mood === "listen" ? 1 : 0) - open) * 70 - openV * 12.5) * dt;
    open += openV * dt;
    if (o.mood === "listen") {
      const heard = o.sound();
      loud = mix(loud, heard.level, 1 - Math.exp(-dt * (heard.level > loud ? 22 : 7)));
      for (let i = 0; i < BANDS; i++) {
        const b = heard.bands[i] ?? 0;
        amp[i] = mix(amp[i], b, 1 - Math.exp(-dt * (b > amp[i] ? 24 : 8)));
      }
    } else {
      loud = mix(loud, 0, 1 - Math.exp(-dt * 7));
      light = mix(light, 1, 1 - Math.exp(-dt * 6));
      head = (head + 0.62 * dt) % 1;
      const push = o.mood === "paint" ? 150 : 74;
      for (const lead of [0, 0.5]) {
        const at = Math.floor(((head + lead) % 1) * n);
        for (let j = -4; j <= 4; j++) speed[(at + j + n) % n] += Math.cos(time * 9 + lead * 7) * push * (1 - Math.abs(j) / 5) * dt * 6;
      }
    }
    // A string: every point is pulled by its neighbours and back to the mark, and slowed by the air.
    const steps = Math.max(1, Math.ceil(dt * 120)), d = dt / steps, pull = 8200 * (n / 192) * (n / 192);
    for (let q = 0; q < steps; q++) {
      for (let i = 0; i < n; i++) speed[i] += (pull * (off[(i + 1) % n] + off[(i + n - 1) % n] - 2 * off[i]) - 46 * off[i] - 3.1 * speed[i]) * d;
      for (let i = 0; i < n; i++) off[i] = Math.max(-13, Math.min(13, off[i] + speed[i] * d));
    }
  };

  // Strand 0 is the line itself; the others trail it, like a string seen while it swings.
  const trace = (c: number) => {
    const { x, y, nx, ny, s, side } = shape;
    const wide = (w * 0.94) / k, tall = (h * 0.47) / k, m = Math.max(0, open), swing = c ? 1 - c * 0.55 : 1;
    for (let i = 0; i < n; i++) {
      let X = x[i] + nx[i] * off[i] * swing, Y = y[i] + ny[i] * off[i] * swing;
      if (m > 0.001) {
        const q = s[i], far = Math.abs(q - 0.5) * 2, body = Math.pow(Math.sin(Math.PI * q), 1.7);
        const at = far * (BANDS - 1), lo = Math.floor(at), band = mix(amp[lo], amp[Math.min(BANDS - 1, lo + 1)], at - lo);
        // Slow swells of different lengths: they meet and part, so the wave never repeats itself.
        const swell = 0.5 + 0.28 * Math.sin(q * (9 + c * 2.6) - time * (4.6 + c * 1.1) + c * 2.1) + 0.22 * Math.sin(q * (15 - c * 2.2) + time * (3.1 + c * 0.7) + c * 4.3);
        const lift = body * (1.2 + tall * Math.min(1, 0.72 * loud + 0.42 * band) * swell * (c ? 1.12 - c * 0.1 : 0.86));
        const wy = side[i] * lift + Math.sin(q * 7 + time * 1.7 + c) * (0.8 + 2.4 * loud) * body;
        const go = Math.max(0, Math.min(1.06, m * 1.45 - far * 0.45 * (1 - Math.min(1, m)))); // the middle opens first
        X = mix(X, (q - 0.5) * wide, go);
        Y = mix(Y, wy, go);
      }
      px[i] = w / 2 + X * k;
      py[i] = h / 2 + Y * k;
    }
    ctx.beginPath();
    ctx.moveTo((px[n - 1] + px[0]) / 2, (py[n - 1] + py[0]) / 2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      ctx.quadraticCurveTo(px[i], py[i], (px[i] + px[j]) / 2, (py[i] + py[j]) / 2);
    }
    ctx.closePath();
  };

  const draw = () => {
    const dark = document.documentElement.dataset.theme !== "light", tone = TONES[o.tone][dark ? "dark" : "light"];
    const m = Math.max(0, Math.min(1, open)), line = Math.max(1.6, o.weight * k * mix(1, 0.42, m));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.globalCompositeOperation = dark ? "lighter" : "source-over";

    let stir = 0;
    for (let i = 0; i < n; i += 6) stir = Math.max(stir, Math.abs(off[i]));
    const trail = Math.max(m, Math.min(1, stir / 5));
    if (trail > 0.04) for (let c = 3; c >= 1; c--) {
      trace(c);
      if (m > 0.05) { ctx.fillStyle = css(tone.split[c - 1], (dark ? 0.13 : 0.1) * m * Math.min(1, 0.35 + loud * 1.6)); ctx.fill(); }
      ctx.strokeStyle = css(tone.split[c - 1], (dark ? 0.62 : 0.5) * trail);
      ctx.lineWidth = Math.max(1, line * 0.5);
      ctx.stroke();
    }

    trace(0);
    const half = mix(o.mark / 2, w * 0.47, m), slide = o.mood === "paint" ? Math.sin(time * 1.1) * half * 0.7 : 0;
    const glow = (dark ? 1 : 0.5) * (1.1 + loud * 0.9);
    const stroke = (alpha: number, thick: number) => {
      const g = ctx.createLinearGradient(w / 2 - half + slide, 0, w / 2 + half + slide, h * 0.2);
      tone.line.forEach((c, i) => g.addColorStop(i / 2, css(c, alpha)));
      ctx.strokeStyle = g;
      ctx.lineWidth = thick;
      ctx.stroke();
    };
    if (!small) { stroke(0.045 * glow, line * 8); stroke(0.075 * glow, line * 4.4); }
    stroke(0.16 * glow, line * 2.2);
    stroke(1, line);

    // The travelling light: a bright head with a tail that fades out behind it.
    if (o.mood === "listen") return;
    const tail = Math.round(n * 0.17);
    for (const lead of [0, 0.5]) {
      const at = Math.floor(((head + lead) % 1) * n);
      for (let j = 0; j < tail; j++) {
        const a = (at - j + n) % n, b = (at - j - 1 + n) % n, f = 1 - j / tail;
        ctx.beginPath();
        ctx.moveTo(px[a], py[a]);
        ctx.lineTo(px[b], py[b]);
        ctx.strokeStyle = `rgba(255,255,255,${(dark ? 0.85 : 0.95) * f * f * light})`;
        ctx.lineWidth = line * (0.34 + 0.4 * f);
        ctx.stroke();
      }
    }
  };

  const frame = (now: number) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    if (w) { move(dt); draw(); }
    raf = requestAnimationFrame(frame);
  };
  const go = () => {
    cancelAnimationFrame(raf);
    last = 0;
    if (seen && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const size = new ResizeObserver(fit);
  const view = new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; go(); });
  size.observe(canvas);
  view.observe(canvas);
  document.addEventListener("visibilitychange", go);
  fit();
  go();
  return () => { cancelAnimationFrame(raf); size.disconnect(); view.disconnect(); document.removeEventListener("visibilitychange", go); };
}
