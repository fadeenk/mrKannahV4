export type Pieces<T> = Generator<void, T>;

export function atOnce<T>(work: Pieces<T>): T {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

export function goOn(work: Pieces<void>, share: number): boolean {
  const end = performance.now() + share;
  do {
    if (work.next().done) return true;
  } while (performance.now() < end);
  return false;
}
