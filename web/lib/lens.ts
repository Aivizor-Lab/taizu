// Changing pages: a drop of glass opens where you tapped, with the new page inside it.
// Its edge bends the page and splits the light into blue and orange, like real glass.
// Browsers that can't bend a page (Safari, Firefox) get the same drop with a frosted edge; very old ones just switch.
import { flushSync } from "react-dom";

const TIME = 950;
const EDGE = 0.7; // where the bent edge begins, as a part of the radius

export const still = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const canBend = () => typeof navigator !== "undefined" && "userAgentData" in navigator; // Chrome, Edge, Android

const COLORS: [number, string][] = [[0.76, ".5 0 0"], [0.9, ".5 .25 0"], [1, "0 .5 0"], [1.12, "0 .25 .5"], [1.28, "0 0 .5"]];
const FEWER: [number, string][] = [[0.9, "1 0 0"], [1, "0 1 0"], [1.12, "0 0 1"]];

/**
 * Adds a filter that bends what is behind it. The picture "map" says how far each point moves: red is sideways,
 * green is up and down, blue is where the edge is. Each colour of light bends by a different amount.
 */
export function bendFilter(id: string, w: number, h: number, map: string, blur: number, light = false): SVGSVGElement {
  const colors = light ? FEWER : COLORS, box = `x="0" y="0" width="${w}" height="${h}"`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("style", "position:absolute;width:0;height:0");
  svg.innerHTML = `<filter id="${id}" ${box} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-color="rgb(128,128,0)" result="flat"/><feImage href="${map}" ${box} preserveAspectRatio="none" result="pic"/>
<feMerge result="map"><feMergeNode in="flat"/><feMergeNode in="pic"/></feMerge>
${blur ? `<feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="base"/>` : `<feOffset in="SourceGraphic" result="base"/>`}
${colors.map(([, rgb], i) => {
    const [r, g, b] = rgb.split(" ");
    return `<feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G" scale="0"/>
<feColorMatrix values="${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0" result="p${i}"/>${i ? `<feComposite in="p${i}" in2="s${i - 1}" operator="arithmetic" k2="1" k3="1" result="s${i}"/>` : `<feOffset in="p0" result="s0"/>`}`;
  }).join("")}
<feColorMatrix in="map" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 1 0 0" result="edge"/><feComposite in="s${colors.length - 1}" in2="edge" operator="in" result="rim"/>
<feMerge result="all"><feMergeNode in="base"/><feMergeNode in="rim"/></feMerge>${blur ? `<feColorMatrix in="all" type="saturate" values="1.6"/>` : ""}</filter>`;
  document.body.append(svg);
  return svg;
}
/** How strongly the filter bends, in pixels. */
export function setBend(svg: SVGSVGElement, px: number) {
  const steps = svg.querySelectorAll("feDisplacementMap"), colors = steps.length === FEWER.length ? FEWER : COLORS;
  steps.forEach((s, i) => s.setAttribute("scale", (px * colors[i][0]).toFixed(1)));
}

/** Paints the bending picture. at(x, y) gives the direction and strength, each -1 to 1, and how much edge there is. */
export function bendMap(w: number, h: number, at: (x: number, y: number) => [number, number, number]): string {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!, img = g.createImageData(w, h), d = img.data;
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) {
    const [dx, dy, edge] = at(x + 0.5, y + 0.5);
    d[k] = 128 - dx * 127;
    d[k + 1] = 128 - dy * 127;
    d[k + 2] = edge * 255;
    d[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

let glass: SVGSVGElement | null = null;
// How often a page change ran slowly on this device: then the glass gets simpler, and after that stays plain.
const HEAVY_KEY = "taizu-light-glass";
let heavy = 0;
/** Prepares the glass while the page is idle, so the first tap is instant. */
export function warmLens() {
  try { heavy = Math.max(heavy, Number(localStorage.getItem(HEAVY_KEY)) || 0); } catch {}
  if (glass || still() || !canBend() || !document.startViewTransition || heavy > 1) return;
  const n = 384;
  const map = bendMap(n, n, (x, y) => {
    const u = (x / n) * 2 - 1, v = (y / n) * 2 - 1, r = Math.hypot(u, v);
    if (r >= 1 || r < EDGE) return [0, 0, 0];
    const t = (r - EDGE) / (1 - EDGE), m = t * t * (1.5 - 0.5 * t);
    return [(u / r) * m, (v / r) * m, 1];
  });
  glass = bendFilter("page-lens", innerWidth, innerHeight, map, 0, heavy > 0 || innerWidth < 800);
}

type Point = { x: number; y: number };
const middle = (from?: Element | Point | null): Point => {
  if (!from) return { x: innerWidth / 2, y: innerHeight / 2 };
  if (!(from instanceof Element)) return from;
  const r = from.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

let open = false;
/** Runs change (which must finish showing the new page) and opens the drop from the tapped place. */
export async function lens(change: () => void | Promise<unknown>, from?: Element | Point | null) {
  if (open || !document.startViewTransition || still() || document.hidden) { await change(); return; }
  open = true;
  warmLens();
  const root = document.documentElement, tapped = middle(from), bends = Boolean(glass) && heavy < 2;
  const far = Math.hypot(Math.max(tapped.x, innerWidth - tapped.x), Math.max(tapped.y, innerHeight - tapped.y)) * 1.34; // the bent edge leaves the screen
  const layers = ["lens-bend", "lens-rim"].map((name) => {
    const d = document.createElement("div");
    d.className = name;
    document.body.append(d);
    return d;
  });
  root.classList.add("lensing");
  root.classList.toggle("bends", bends);
  const done = () => { layers.forEach((d) => d.remove()); root.classList.remove("lensing", "bends"); open = false; };
  const move = document.startViewTransition(async () => { await change(); });
  try {
    await move.ready;
    // On phones the pictures of both pages start under the address bar, so the drop has to be moved down by that much.
    const shift = new DOMMatrixReadOnly(getComputedStyle(root, "::view-transition-group(lens-bend)").transform);
    const x = tapped.x + shift.e, y = tapped.y + shift.f;
    const play = (part: string, frames: Keyframe[]) => {
      const a = root.animate(frames, { duration: TIME, fill: "both", pseudoElement: `::view-transition-${part}` });
      a.pause();
      return a;
    };
    const size = (r: number) => `translate(${x - 500}px, ${y - 500}px) scale(${r / 500})`;
    const parts = [
      play("new(root)", [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${far}px at ${x}px ${y}px)` }]),
      play("group(lens-rim)", [{ transform: size(0) }, { transform: size(far) }]),
      play("group(lens-bend)", [{ opacity: 1 }, { opacity: 1 }]),
      play("old(root)", [{ opacity: 1 }, { opacity: 1 }]),
    ];
    const pic = bends ? glass!.querySelector("feImage") : null;
    if (bends) for (const [side, v] of [["width", innerWidth], ["height", innerHeight]] as const) glass!.querySelector("filter")!.setAttribute(side, String(v));
    const start = performance.now();
    let frames = 0, last = start;
    // Every part is moved from here, in the same frame, so the edge, the light and the bending never drift apart.
    await new Promise<void>((end) => {
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / TIME));
        const p = t < 0.5 ? 2 * t * t * (1.25 - 0.5 * t) : 1 - 2 * (1 - t) * (1 - t); // starts soft, sweeps, settles
        const e = Math.max(0.004, p);
        parts.forEach((a) => { a.currentTime = e * (TIME - 1); });
        if (pic) {
          const r = far * e;
          pic.setAttribute("x", String(tapped.x - r));
          pic.setAttribute("y", String(tapped.y - r));
          pic.setAttribute("width", String(r * 2));
          pic.setAttribute("height", String(r * 2));
          setBend(glass!, Math.min(230, r * 0.62));
        }
        frames++;
        last = now;
        if (t < 1) requestAnimationFrame(step); else end();
      };
      requestAnimationFrame(step);
      setTimeout(end, TIME + 700); // a hidden tab draws no frames
    });
    if (bends && frames > 3 && (last - start) / frames > 34) {
      heavy++;
      glass?.remove();
      glass = null;
      try { localStorage.setItem(HEAVY_KEY, String(heavy)); } catch {}
    }
    parts.forEach((a) => a.finish());
    parts.forEach((a) => a.cancel());
    move.skipTransition();
  } catch {} finally { done(); }
}

/** The same for a React state change. */
export const lensState = (change: () => void, from?: Element | Point | null) => lens(() => flushSync(change), from);
