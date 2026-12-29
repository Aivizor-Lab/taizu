"use client";

import { useLayoutEffect, useRef, type HTMLAttributes } from "react";

/** A row or list of buttons where one bead of glass slides to the chosen one (aria-pressed or aria-checked). */
export default function Glide({ on, className = "", children, ...rest }: { on: string | boolean } & HTMLAttributes<HTMLDivElement>) {
  const box = useRef<HTMLDivElement>(null);
  const bead = useRef<HTMLElement>(null);
  const size = useRef("");

  useLayoutEffect(() => {
    const b = box.current!, i = bead.current!;
    const place = () => {
      const el = b.querySelector<HTMLElement>(':scope > [aria-pressed="true"], :scope > [aria-checked="true"]');
      i.style.opacity = el ? "1" : "0";
      if (!el) return;
      i.style.width = `${el.offsetWidth}px`;
      i.style.height = `${el.offsetHeight}px`;
      i.style.transform = `translate(${el.offsetLeft}px, ${el.offsetTop}px)`;
    };
    place();
    // A new size (or the first showing) is not a choice: go there without sliding.
    const watch = new ResizeObserver(() => {
      const now = `${b.offsetWidth}x${b.offsetHeight}`;
      if (now === size.current) return;
      size.current = now;
      b.classList.add("placing");
      place();
      requestAnimationFrame(() => requestAnimationFrame(() => b.classList.remove("placing")));
    });
    watch.observe(b);
    return () => watch.disconnect();
  }, [on]);

  return <div ref={box} className={`glide ${className}`} {...rest}><i ref={bead} className="bead" aria-hidden="true" />{children}</div>;
}
