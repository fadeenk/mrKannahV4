/** Long work that stops every few milliseconds, so that a picture can be drawn between two pieces. */
export type Pieces<T> = Generator<void, T>;

/** Does all of it now. */
export function atOnce<T>(work: Pieces<T>): T {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

/** Does pieces for about `share` milliseconds. Returns true when nothing is left. */
export function goOn(work: Pieces<void>, share: number): boolean {
  const end = performance.now() + share;
  do {
    if (work.next().done) return true;
  } while (performance.now() < end);
  return false;
}
