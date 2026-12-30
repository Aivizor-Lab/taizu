// Real glass for the few controls that float over the chat: their edge bends what slides under it.
// Only some browsers can do this (see canBend). The others keep the frosted glass from the stylesheet.
import { bendFilter, bendMap, canBend, setBend } from "./lens";

let count = 0;

/** Turns el into glass until the returned function is called. It follows the element's size. */
export function glassEdge(el: HTMLElement, edge = 18, bend = 46, blur = 9): () => void {
  if (!canBend() || matchMedia("(prefers-reduced-transparency: reduce)").matches) return () => {};
  const id = `glass-${++count}`;
  let svg: SVGSVGElement | null = null, was = "", timer = 0;
  const make = () => {
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (!w || !h || was === `${w}x${h}`) return;
    was = `${w}x${h}`;
    const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, h / 2, w / 2);
    const map = bendMap(w, h, (x, y) => {
      // Distance to a rounded box, and the way out of it.
      const px = x - w / 2, py = y - h / 2, qx = Math.abs(px) - w / 2 + r, qy = Math.abs(py) - h / 2 + r;
      const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)), d = out + Math.min(Math.max(qx, qy), 0) - r;
      const t = 1 + d / edge;
      if (t <= 0 || d > 0) return [0, 0, 0];
      let nx = 0, ny = 0;
      if (out > 0) { nx = (Math.max(qx, 0) / out) * Math.sign(px); ny = (Math.max(qy, 0) / out) * Math.sign(py); }
      else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py);
      const m = t * t * t;
      return [nx * m, ny * m, Math.min(1, t * 1.7)];
    });
    svg?.remove();
    svg = bendFilter(id, w, h, map, blur, true);
    setBend(svg, bend);
    el.style.setProperty("backdrop-filter", `url(#${id})`);
  };
  const size = new ResizeObserver(() => {
    // While its size changes it is plain frosted glass: the bend of the old size would show as a line.
    if (was && was !== `${Math.round(el.offsetWidth)}x${Math.round(el.offsetHeight)}`) { was = " "; el.style.removeProperty("backdrop-filter"); }
    clearTimeout(timer);
    timer = window.setTimeout(make, was ? 60 : 0);
  });
  size.observe(el);
  return () => { clearTimeout(timer); size.disconnect(); svg?.remove(); el.style.removeProperty("backdrop-filter"); };
}
