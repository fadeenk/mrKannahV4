type Job = { need: () => number; run: () => Promise<void> };

/** Does one thing at a time: first what is needed most at that moment, and of equals the one that asked first. */
export class Turns {
  private readonly waiting: Job[] = [];
  private busy = false;

  /** `need` is asked again before each turn, because the visitor flies on meanwhile. */
  take<T>(run: () => Promise<T>, need: () => number = () => 0): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.waiting.push({ need, run: () => run().then(resolve, reject) });
      if (!this.busy) void this.work();
    });
  }

  private async work(): Promise<void> {
    this.busy = true;
    // Who asks in the same moment has a chance to be first.
    await Promise.resolve();
    while (this.waiting.length > 0) {
      const next = this.waiting.reduce((best, job) => (job.need() > best.need() ? job : best));
      this.waiting.splice(this.waiting.indexOf(next), 1);
      await next.run();
    }
    this.busy = false;
  }
}
