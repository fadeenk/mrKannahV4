import type { Step, Steps } from "./steps.ts";

const TIGHT = 1 / 55;
const SLOW = 1 / 48;
const FAR_BEHIND = 1 / 27;
const HOPELESS = 1 / 20;
const FAST = 1 / 57;
const SETTLE = 3;
const LOADING = 20;
const CALM = 5;
const PASSED = 12;
const BLAME = 4;
const WINDOW = 1.5;
const FEWEST = 8;
const GIVE_UP = 6;
const WORTH = 0.08;
const SAME = 1.02;
const PAUSE = 1;

type Actions = {
  draw: (step: Step) => void;
  cost: (step: Step) => number;
  tooSlow: () => void;
};

export class Governor {
  private settle = SETTLE;
  private times: number[] = [];
  private filled = 0;
  private step = 0;
  private tooMuch = -1;
  private wait = CALM;
  private trial: { from: number; lasts: number } | null = null;
  private failed: { step: number; since: number } | null = null;
  private age = 0;
  private calm = 0;
  private before = 0;
  private hopeless = 0;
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
    if (document.hidden || (delta > PAUSE && !this.paused)) {
      this.paused = true;
      this.restart(1);
      return;
    }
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
    if (this.resigned && time > this.before * 1.25) this.resigned = false;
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
      this.resigned = true;
      this.draw(0);
    }
  }

  private blame(step: number): void {
    this.tooMuch = Math.max(this.tooMuch, step);
    this.wait = Math.min(this.wait * 2, this.plan.patience);
  }

  private forgive(): void {
    this.tooMuch = -1;
    this.wait = CALM;
  }

  private above(): number {
    const { steps } = this.plan;
    const now = this.actions.cost(steps[this.step]);
    let up = this.step - 1;
    while (up > 0 && this.actions.cost(steps[up]) <= now * SAME) up--;
    return up;
  }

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
    return (lower.find(({ share }) => time * share < TIGHT) ?? lower[lower.length - 1]).at;
  }

  private draw(step: number): void {
    this.step = step;
    this.calm = 0;
    this.actions.draw(this.plan.steps[step]);
    this.restart(0.4);
  }

  private restart(settle: number): void {
    this.settle = Math.max(this.settle, settle);
    this.times = [];
    this.filled = 0;
  }
}

function usual(times: readonly number[]): number {
  const kept = [...times].sort((a, b) => a - b).slice(0, Math.max(1, Math.floor(times.length * 0.9)));
  return kept.reduce((sum, t) => sum + t, 0) / kept.length;
}
