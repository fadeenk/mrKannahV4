import { MathUtils } from "three";
import type { WorldObject } from "../objects/types";
import type { Levels } from "../render/levels";
import type { Lit } from "../render/body.ts";
import type { Frame } from "../scene/feature";

/** How fast the hint comes and goes, 1/s. */
const COMES = 6;
const GOES = 8;
/** Below this it is gone. */
const GONE = 0.01;

type Shown = Lit & { object: WorldObject };

/**
 * The hint of light on the thing that the visitor means. One thing fades out while the next fades in. There is one
 * box for the things that share their meshes with others, so there the next one waits until the last is out.
 */
export class Glow {
  private readonly levels: Pick<Levels, "hint" | "focusAt">;

  constructor(levels: Pick<Levels, "hint" | "focusAt">) {
    this.levels = levels;
  }

  private get lit(): Shown[] {
    return this.levels.hint.lit as Shown[];
  }

  update({ dt }: Pick<Frame, "dt">, wanted: WorldObject | null): void {
    const { lit } = this;
    // Every frame, because the ball rolls away.
    if (wanted) this.levels.focusAt.value.set(...wanted.at);
    if (wanted && !lit.some(({ object }) => object === wanted)) this.begin(wanted);
    for (let i = lit.length - 1; i >= 0; i--) {
      const it = lit[i];
      const target = it.object === wanted ? 1 : 0;
      it.strength = MathUtils.damp(it.strength, target, target > it.strength ? COMES : GOES, dt);
      if (it.object !== wanted && it.strength < GONE) lit.splice(i, 1);
    }
  }

  private begin(object: WorldObject): void {
    const { body } = object;
    if (body.shared) {
      if (this.lit.some((it) => it.body.shared)) return;
      const { at, half } = this.levels.hint;
      at.value.set(...(body.box ?? object).at);
      half.value.set(...(body.box ?? object).half);
    }
    this.lit.push({ object, body, strength: 0 });
  }

  dispose(): void {
    this.lit.length = 0;
  }
}
