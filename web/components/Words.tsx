import { Fragment, type CSSProperties } from "react";

/** A headline whose words come into focus one after another. wait: milliseconds before the first one. */
export default function Words({ text, wait }: { text: string; wait?: number }) {
  return (
    <span className="words" style={wait === undefined ? undefined : ({ "--wait": `${wait}ms` } as CSSProperties)}>
      {text.split(" ").map((w, i) => <Fragment key={i}><span style={{ "--n": i } as CSSProperties}>{w}</span> </Fragment>)}
    </span>
  );
}
