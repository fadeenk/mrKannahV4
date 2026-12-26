const SILENCE = 20_000;
const PAUSES = [600, 2000];

class Refused extends Error {}
const NOT_NOW = [408, 429];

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

export class Downloads {
  received = 0;
  private expected = 0;
  private readonly leaving: AbortSignal;
  private readonly onProgress: (share: number) => void;
  private readonly patience: { silence: number; pauses: number[] };

  constructor(
    leaving: AbortSignal,
    onProgress: (share: number) => void = () => undefined,
    patience = { silence: SILENCE, pauses: PAUSES },
  ) {
    this.leaving = leaving;
    this.onProgress = onProgress;
    this.patience = patience;
  }

  expect(bytes: number): void {
    this.expected += bytes;
  }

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
