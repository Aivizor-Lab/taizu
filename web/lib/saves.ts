// Saving to the account never holds up an answer. It happens in the background, one step after another, so messages keep their order.
// Every step can be repeated without harm: rows get their ids here, so nothing is saved twice.
let last: Promise<unknown> = Promise.resolve();

// The database understood and said no (wrong value, no right, no room). Asking again wouldn't change that.
const refused = (e: unknown) => /^(?:22|23|42|P0|PGRST[12])/.test(String((e as { code?: unknown } | null)?.code ?? ""));

async function patiently<T>(job: () => Promise<T>): Promise<T> {
  for (const wait of [1000, 3000, 8000]) {
    try { return await job(); } catch (e) { if (refused(e)) throw e; }
    await new Promise((res) => setTimeout(res, wait));
  }
  return job();
}

export function saveNext<T>(job: () => Promise<T>): Promise<T> {
  const done = last.then(() => patiently(job));
  last = done.catch(() => {});
  return done;
}

/** Resolves when everything asked for so far has been saved, or has failed. */
export const savesDone = () => last;
