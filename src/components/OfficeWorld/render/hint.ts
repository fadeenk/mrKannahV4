import { Vector2, Vector3, type Object3D } from "three";
import type { Node } from "three/webgpu";
import { clamp, dot, float, Fn, max, normalView, output, positionViewDirection, positionWorld, smoothstep, uniform, vec3, vec4 } from "three/tsl";
import { shareOf, type Lit } from "./body.ts";

type F = Node<"float">;
type V3 = Node<"vec3">;

const GREEN = [0.02, 0.56, 0.2] as const;
const TO_GREEN = [0.11, 0.77, 0.12] as const;
const TO_BLUE = [0.09, 0.18, 0.73] as const;
const STEP = [0.0125, 0.16, 0.44] as const;
const BRIGHT = 4;
const FACE = 0.93;
const SHEEN = 1.5;
const ON_GLASS = 1.1;

const SOFT = 0.002;

export class Hint {
  readonly lit: Lit[] = [];
  readonly at = uniform(new Vector3());
  readonly half = uniform(new Vector3(0.1, 0.1, 0.1));

  readonly shown: Node<"vec4">;
  readonly shownEvenly: Node<"vec4">;
  readonly shownOnGlass: Node<"vec4">;

  constructor(exposure: Node<"float">) {
    const share = uniform(new Vector2()).onObjectUpdate(({ object }, self) => {
      if (object) shareOf(this.lit, object as Object3D, self.value);
    }) as unknown as Node<"vec2">;
    const past = max(positionWorld.sub(this.at).abs().sub(this.half), 0).div(SOFT) as V3;
    const strength = max(share.x, share.y.mul(smoothstep(1, 0, past.length()))) as F;

    const edge = float(1).sub(clamp(dot(normalView, positionViewDirection).abs(), 0, 1));
    const sheen = edge.mul(edge) as F;
    const light = Fn(([shape]: [F]) => {
      const seen = output.rgb.mul(exposure).toVar();
      const green = clamp(dot(seen, vec3(...TO_GREEN)), 0, BRIGHT).toVar();
      const step = green.mul(STEP[2]).add(STEP[1]).mul(green).add(STEP[0]);
      const blue = clamp(dot(seen, vec3(...TO_BLUE)).div(max(green, 1e-4)), 0, 1).toVar();
      return vec3(1, 1, blue.mul(blue)).mul(vec3(...GREEN)).mul(step.div(exposure)).mul(shape).mul(strength);
    });
    this.shown = vec4(output.rgb.add(light(sheen.mul(SHEEN).add(FACE))), output.a);
    this.shownEvenly = vec4(output.rgb.add(light(float(1))), output.a);
    this.shownOnGlass = vec4(output.rgb.add(light(sheen.mul(ON_GLASS))), output.a);
  }
}
