import type { Step, Steps } from "./steps.ts";

/** Slower than this on average, seconds, and light goes that hardly shows: 55 frames a second. */
const TIGHT = 1 / 55;
/** Slower than this, and the picture gets smaller: 48 frames a second. */
const SLOW = 1 / 48;
/** Slower than this, and even a soft picture is better: 27 frames a second. */
const FAR_BEHIND = 1 / 27;
/** Slower than this at the smallest picture, and flying makes no sense: 20 frames a second. */
const HOPELESS = 1 / 20;
/** At least this fast, and a better picture may work: just under the 60 frames of most screens. */
const FAST = 1 / 57;
/** The first seconds go to compiling. */
const SETTLE = 3;
/** Seconds in which daylight, plants and objects still arrive: no device is hopeless before that. */
const LOADING = 20;
/** Seconds of fast frames before a better picture gets a chance. */
const CALM = 5;
/** A better picture that lasts this many seconds has passed. */
const PASSED = 12;
/** A smaller picture that is fast this soon after a failed try shows that the better one was too much. Else the device was busy. */
const BLAME = 4;
/** Seconds of frames in one judgement, and the fewest frames for it. */
const WINDOW = 1.5;
const FEWEST = 8;
/** Seconds that the smallest picture must stay hopeless. */
const GIVE_UP = 6;
/** A smaller picture must save at least this share of the time, or the pixels are not what is slow. */
const WORTH = 0.08;
/** Steps closer together than this draw the same picture. */
const SAME = 1.02;
/** Longer than this, seconds, is a pause of the browser and not a frame. */
const PAUSE = 1;

type Actions = {
  /** Draw like this from now on. */
  draw: (step: Step) => void;
  /** What a step costs in the window as it is now, in any unit. */
  cost: (step: Step) => number;
  /** The last step was still too slow. */
  tooSlow: () => void;
};

/**
 * Watches the frame times. A device that falls behind gives up light first and size last; after a busy time the full picture
 * comes back, every time. A picture that was too much for the device waits longer for its next try, and longer each time.
 */
export class Governor {
  private settle = SETTLE;
  private times: number[] = [];
  private filled = 0;
  private step = 0;
  /** The cheapest step that was too much for this device, and the seconds of fast frames that its next try needs. */
  private tooMuch = -1;
  private wait = CALM;
  /** The step that a try of a better picture came from, and the seconds since then; null when none is on trial. */
  private trial: { from: number; lasts: number } | null = null;
  /** The step whose try failed, and the seconds since then; null once it is known why. */
  private failed: { step: number; since: number } | null = null;
  private age = 0;
  private calm = 0;
  /** Frame time before the first step down. */
  private before = 0;
  private hopeless = 0;
  /** Smaller pictures did not help, so it draws the full one and only watches for a hopeless device. */
  private resigned = false;
  private paused = false;
  private done = false;

  private readonly plan: Steps;
  private readonly actions: Actions;

  constructor(plan: Steps, actions: Actions) {
    this.plan = plan;
    this.actions = actions;
  }

  frame(delta: number): void {
    if (this.done) return;
    // A tab that was away, or a computer that slept: what came before says nothing about now.
    if (document.hidden || (delta > PAUSE && !this.paused)) {
      this.paused = true;
      this.restart(1);
      return;
    }
    // Two pauses in a row are how this device draws.
    this.paused = delta > PAUSE;
    this.age += delta;
    if (this.settle > 0) {
      this.settle -= delta;
      return;
    }
    this.times.push(delta);
    this.filled += delta;
    if (this.filled < WINDOW || this.times.length < FEWEST) return;
    const seconds = this.filled;
    const time = usual(this.times);
    this.restart(0);
    this.judge(time, seconds);
  }

  private judge(time: number, seconds: number): void {
    // Slower than it was when the size did not matter: now it may.
    if (this.resigned && time > this.before * 1.25) this.resigned = false;
    // One slow moment sets a device back a little; it need not start again.
    this.calm = time < FAST ? this.calm + seconds : Math.max(0, this.calm - 2 * seconds);

    if (this.failed !== null) {
      this.failed.since += seconds;
      if (time < FAST) {
        if (this.failed.since < BLAME) this.blame(this.failed.step);
        else this.forgive();
        this.failed = null;
      }
    }

    const next = this.resigned ? null : this.below(time);
    if (next !== null) {
      // Where the try came from it was fast: no need to go lower.
      const to = Math.min(next, this.trial?.from ?? next);
      if (this.trial !== null) this.failed = { step: this.step, since: 0 };
      this.trial = null;
      if (this.step === 0) this.before = time;
      this.draw(to);
      return;
    }

    if (this.trial !== null && (this.trial.lasts += seconds) >= PASSED) {
      this.trial = null;
      if (this.step <= this.tooMuch) this.forgive();
    }
    if (this.step > 0) {
      // Most busy times just end: the first try goes all the way, and only a device that failed goes step by step.
      const next = this.tooMuch < 0 ? 0 : this.above();
      if (this.calm >= (next > this.tooMuch ? CALM : this.wait)) {
        this.trial = { from: this.step, lasts: 0 };
        this.draw(next);
        return;
      }
    }

    this.hopeless = time > HOPELESS && this.age > LOADING ? this.hopeless + seconds : 0;
    if (this.hopeless >= GIVE_UP) {
      this.done = true;
      this.actions.tooSlow();
    } else if (!this.resigned && time <= HOPELESS && time > SLOW && time > this.before * (1 - WORTH)) {
      // A browser that saves power draws 30 frames a second at any size.
      this.resigned = true;
      this.draw(0);
    }
  }

  /** This device cannot draw this step. */
  private blame(step: number): void {
    this.tooMuch = Math.max(this.tooMuch, step);
    this.wait = Math.min(this.wait * 2, this.plan.patience);
  }

  /** It was busy with something else, and may be able to draw everything. */
  private forgive(): void {
    this.tooMuch = -1;
    this.wait = CALM;
  }

  /** The next better picture. In a small window some steps draw the same. */
  private above(): number {
    const { steps } = this.plan;
    const now = this.actions.cost(steps[this.step]);
    let up = this.step - 1;
    while (up > 0 && this.actions.cost(steps[up]) <= now * SAME) up--;
    return up;
  }

  /** The step for a device that needs this long for a frame, or null when it stays where it is. */
  private below(time: number): number | null {
    const { steps } = this.plan;
    const now = steps[this.step];
    const cost = this.actions.cost(now);
    const lower = steps
      .map((step, at) => ({ ...step, at, share: this.actions.cost(step) / cost }))
      .filter(({ at, share, rescue }) => at > this.step && share * SAME < 1 && (!rescue || time > FAR_BEHIND));
    if (lower.length === 0 || time < (lower[0].ease > now.ease ? TIGHT : SLOW)) return null;
    if (time < SLOW) return lower[0].at;
    if (time > HOPELESS * 2) return lower[lower.length - 1].at;
    // A device that is far behind need not try every step on the way.
    return (lower.find(({ share }) => time * share < TIGHT) ?? lower[lower.length - 1]).at;
  }

  private draw(step: number): void {
    this.step = step;
    this.calm = 0;
    this.actions.draw(this.plan.steps[step]);
    // New buffers cost a few frames.
    this.restart(0.4);
  }

  private restart(settle: number): void {
    this.settle = Math.max(this.settle, settle);
    this.times = [];
    this.filled = 0;
  }
}

/** The mean without the longest tenth, so that a single long frame does not count. */
function usual(times: readonly number[]): number {
  const kept = [...times].sort((a, b) => a - b).slice(0, Math.max(1, Math.floor(times.length * 0.9)));
  return kept.reduce((sum, t) => sum + t, 0) / kept.length;
}
