/** A promise that something else settles. Promise.withResolvers is too new for some browsers we serve. */
export type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

/** `work`, or an error as soon as the visitor leaves: work that stops in the middle never settles by itself. */
export function orLeave<T>(work: Promise<T>, leaving: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const leave = (): void => reject(leaving.reason as Error);
    if (leaving.aborted) leave();
    leaving.addEventListener("abort", leave, { once: true });
    work.then(resolve, reject).finally(() => leaving.removeEventListener("abort", leave));
  });
}

export function deferred<T>(): Deferred<T> {
  const made = {} as Deferred<T>;
  made.promise = new Promise<T>((resolve, reject) => {
    made.resolve = resolve;
    made.reject = reject;
  });
  return made;
}
