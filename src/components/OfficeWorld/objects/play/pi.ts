import { MathUtils, Vector3, type Mesh } from "three";
import { exp, mix, smoothstep, step, uniform, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";
import type { Frame, WorldContext } from "../../scene/feature";
import { lampMesh, type Lamp } from "./lamps";
import { free, type Thing } from "./nodes";
import { CardLight } from "./pi-beat.ts";

const POWER_AT = new Vector3(1.1605, 0.6091, -0.2228);
const ACTIVITY_AT = new Vector3(1.1618, 0.6119, -0.2213);
const FACE = new Vector3(0.4755, 0.309, -0.825).normalize();
const LENS = 0.0024;
const SPILL = 0.02;
const APART = 0.0045;
const FOLLOW = 45;
const BY_DAY = 1.9;

function lampsOfBoard(): Lamp[] {
  const across = new Vector3(0, 1, 0).cross(FACE).normalize();
  const along = FACE.clone().cross(across);
  const away = POWER_AT.clone().sub(ACTIVITY_AT).normalize();
  return [POWER_AT, ACTIVITY_AT].flatMap((at, i): Lamp[] => {
    const patch = (size: number, above: number, aside: number, spill: number): Lamp => ({
      at: at.clone().addScaledVector(FACE, above).addScaledVector(away, i === 0 ? aside : -aside),
      across: across.clone().multiplyScalar(size),
      along: along.clone().multiplyScalar(size),
      means: [i, spill, 0, 0],
    });
    return [patch(SPILL, 0.0009, APART, 1), patch(LENS, 0.0012, 0.0005, 0)];
  });
}

export class Pi implements Thing {
  private readonly lights: Mesh;
  private readonly activity = uniform(0);
  private readonly day = uniform(0);
  private readonly card = new CardLight();

  constructor(world: WorldContext) {
    const isSpill = (means: Node<"vec4">): Node<"float"> => step(0.5, means.y);
    const level = (means: Node<"vec4">): Node<"float"> => mix(1, this.activity, means.x);
    const lens = (at: Node<"vec2">): Node<"float"> => smoothstep(1, 0.62, at.length());
    const spill = (at: Node<"vec2">): Node<"float"> => {
      const r = at.length();
      return exp(r.mul(-5.2)).mul(smoothstep(1, 0.6, r));
    };
    this.lights = lampMesh(
      "PiLights",
      lampsOfBoard(),
      (at, means) => {
        const heart = smoothstep(0.55, 0, at.length()).mul(0.16);
        const colour = mix(vec3(1, 0.035, 0.015), vec3(0.06, 1, 0.09), means.x).add(heart.mul(isSpill(means).oneMinus()));
        const light = mix(lens(at).mul(4.6), spill(at).mul(2.2), isSpill(means));
        return colour.mul(light).mul(level(means)).mul(mix(1, BY_DAY, this.day)) as Node<"vec3">;
      },
      (at, means) => mix(lens(at).mul(0.9), spill(at).mul(0.8), isSpill(means)).mul(level(means)) as Node<"float">,
    );
    world.room.add(this.lights);
  }

  use(): void {
    this.card.use();
  }

  update({ dt, calm, night }: Frame): void {
    this.day.value = 1 - night;
    const works = this.card.step(dt);
    this.activity.value = calm ? 1 : MathUtils.damp(this.activity.value, works ? 1 : 0, FOLLOW, dt);
  }

  dispose(): void {
    free(this.lights);
  }
}
