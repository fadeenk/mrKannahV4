/** A line that gives nothing for this long is dead, ms. */
const SILENCE = 20_000;
/** Pauses before the second and the third try, ms. */
const PAUSES = [600, 2000];

/** The server has no such file, so another try would not help. */
class Refused extends Error {}
/** The server says "not now" with these, though they look like a refusal. */
const NOT_NOW = [408, 429];

/** Does `work` again after a pause when it fails, unless `enough` says that another try would not help. */
export async function tryAgain<T>(work: () => Promise<T>, enough: (error: unknown) => boolean, pauses = PAUSES): Promise<T> {
  for (const pause of pauses) {
    try {
      return await work();
    } catch (error) {
      if (enough(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, pause));
    }
  }
  return work();
}

/** Fetches the world's files and counts their bytes, for the loading bar and for the size report. */
export class Downloads {
  /** Bytes received so far, over the network or from the cache. */
  received = 0;
  private expected = 0;
  private readonly leaving: AbortSignal;
  private readonly onProgress: (share: number) => void;
  private readonly patience: { silence: number; pauses: number[] };

  /** `leaving` ends every download, also those that begin later. */
  constructor(
    leaving: AbortSignal,
    onProgress: (share: number) => void = () => undefined,
    patience = { silence: SILENCE, pauses: PAUSES },
  ) {
    this.leaving = leaving;
    this.onProgress = onProgress;
    this.patience = patience;
  }

  /** Tells the loading bar how much is coming, so it does not jump back when another file starts. */
  expect(bytes: number): void {
    this.expected += bytes;
  }

  /** Tries again when the line drops. */
  get(url: string): Promise<ArrayBuffer> {
    const enough = (error: unknown): boolean => this.leaving.aborted || error instanceof Refused;
    return tryAgain(() => this.once(url), enough, this.patience.pauses);
  }

  private async once(url: string): Promise<ArrayBuffer> {
    const { leaving } = this;
    if (leaving.aborted) throw leaving.reason;
    const stop = new AbortController();
    const leave = (): void => stop.abort(leaving.reason);
    leaving.addEventListener("abort", leave);
    let silence: ReturnType<typeof setTimeout> | undefined;
    const listen = (): void => {
      clearTimeout(silence);
      silence = setTimeout(() => stop.abort(new Error(`${url}: the line is silent`)), this.patience.silence);
    };
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      listen();
      const response = await fetch(url, { signal: stop.signal });
      const { status } = response;
      if (status >= 400 && status < 500 && !NOT_NOW.includes(status)) throw new Refused(`${url}: HTTP ${status}`);
      if (!response.ok || !response.body) throw new Error(`${url}: HTTP ${status}`);
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        listen();
        chunks.push(value);
        size += value.byteLength;
        this.received += value.byteLength;
        if (this.expected > 0) this.onProgress(Math.min(1, this.received / this.expected));
      }
    } catch (error) {
      this.received -= size;
      throw error;
    } finally {
      clearTimeout(silence);
      leaving.removeEventListener("abort", leave);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      all.set(c, at);
      at += c.byteLength;
    }
    return all.buffer;
  }
}
