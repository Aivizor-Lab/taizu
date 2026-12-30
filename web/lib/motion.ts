// Movement started from code. The springs are the same as --spring and --soft-spring in globals.css.
export { still } from "./lens";

const can = typeof CSS !== "undefined" && CSS.supports("transition-timing-function", "linear(0, 0.5, 1)");
export const SOFT = can
  ? "linear(0, 0.041, 0.138, 0.262, 0.395, 0.522, 0.637, 0.735, 0.815, 0.879, 0.927, 0.962, 0.987, 1.003, 1.013, 1.018, 1.02, 1.019, 1.018, 1.015, 1.013, 1.01, 1.008, 1.006, 1.004, 1.003, 1.002, 1.001, 1)"
  : "cubic-bezier(0.25, 0.9, 0.3, 1.04)";

export const SPRING = can
  ? "linear(0, 0.067, 0.228, 0.428, 0.628, 0.803, 0.94, 1.035, 1.092, 1.117, 1.118, 1.104, 1.082, 1.057, 1.035, 1.016, 1.001, 0.992, 0.987, 0.986, 0.986, 0.989, 0.992, 0.994, 0.997, 0.999, 1)"
  : "cubic-bezier(0.3, 1.5, 0.5, 1)";

/** Where an element stands in the layout, whatever it is doing right now. (A moving element reports its moving place.) */
export function standing(el: HTMLElement): DOMRect {
  let x = 0, y = 0;
  for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
  return new DOMRect(x, y, el.offsetWidth, el.offsetHeight);
}

/** The pill that was pressed stretches into the wide bar. */
export function stretch(from: DOMRect, bar: HTMLElement) {
  const to = standing(bar);
  const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const x = Math.max(0, (to.width - from.width) / 2), y = Math.max(0, (to.height - from.height) / 2);
  bar.animate(
    [
      { transform: `translate(${dx}px, ${dy}px)`, clipPath: `inset(${y}px ${x}px ${y}px ${x}px round 32px)`, opacity: 0 },
      { opacity: 1, offset: 0.12 },
      { transform: "none", clipPath: "inset(-70px -70px -70px -70px round 90px)", opacity: 1 },
    ],
    { duration: 1100, delay: 160, easing: SOFT, fill: "backwards" },
  );
}

/** A sent message leaves the bar and lands in the chat; what was above it makes room. */
export function fly(from: DOMRect, bubble: HTMLElement, moved: number) {
  const to = bubble.getBoundingClientRect();
  if (!to.width) return;
  bubble.animate(
    [
      { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`, borderRadius: "32px", opacity: 0.4 },
      { opacity: 1, offset: 0.3 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 720, easing: SOFT },
  );
  if (Math.abs(moved) < 2) return;
  for (let el = bubble.previousElementSibling; el; el = el.previousElementSibling) {
    if (el.getBoundingClientRect().bottom < -400) break;
    el.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], { duration: 620, easing: SOFT });
  }
}

let pen: CanvasRenderingContext2D | null = null;
/** How wide a line of text is in an element's own letters. */
export function textWidth(el: HTMLElement, text: string): number {
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) return 0;
  const f = getComputedStyle(el);
  pen.font = `${f.fontWeight} ${f.fontSize} ${f.fontFamily}`;
  return pen.measureText(text).width;
}
