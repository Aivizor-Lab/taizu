import { Fragment, type CSSProperties } from "react";

/** A headline whose words come into focus one after another. */
export default function Words({ text, wait = 0 }: { text: string; wait?: number }) {
  return (
    <span className="words" style={{ "--wait": `${wait}ms` } as CSSProperties}>
      {text.split(" ").map((w, i) => <Fragment key={i}><span style={{ "--n": i } as CSSProperties}>{w}</span> </Fragment>)}
    </span>
  );
}
