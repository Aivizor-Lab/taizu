// Saving to the account never holds up an answer. It happens in the background, one step after another, so messages keep their order.
let last: Promise<unknown> = Promise.resolve();

export function saveNext<T>(job: () => Promise<T>): Promise<T> {
  const done = last.then(job);
  last = done.catch(() => {});
  return done;
}

/** Resolves when everything asked for so far has been saved, or has failed. */
export const savesDone = () => last;
