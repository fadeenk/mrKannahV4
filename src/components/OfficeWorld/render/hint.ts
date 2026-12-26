import { Vector2, Vector3, type Object3D } from "three";
import type { Node } from "three/webgpu";
import { clamp, dot, float, Fn, max, normalView, output, positionViewDirection, positionWorld, smoothstep, uniform, vec3, vec4 } from "three/tsl";
import { shareOf, type Lit } from "./body.ts";

type F = Node<"float">;
type V3 = Node<"vec3">;

/** Linear. Greener than the mint of the lamps, so that it is not taken for their light. */
const GREEN = [0.02, 0.56, 0.2] as const;
/** How much of each linear colour ends up in the green and in the blue of the finished picture (render/agx.ts). */
const TO_GREEN = [0.11, 0.77, 0.12] as const;
const TO_BLUE = [0.09, 0.18, 0.73] as const;
/**
 * How much light lifts such a green `v` in the finished picture by about 9 of 255: STEP[0] + STEP[1] v + STEP[2] v².
 * Fitted to render/agx.ts, so black, red and white things change alike.
 */
const STEP = [0.0125, 0.16, 0.44] as const;
/** A lamp that is part of the thing keeps its light: from this green on the hint grows no more. */
const BRIGHT = 4;
/** The hint on a face that looks at the visitor, and what it gains where the surface turns away. */
const FACE = 0.93;
const SHEEN = 1.5;
/** Clear glass shows only its edge: what stands behind it has the hint already. */
const ON_GLASS = 1.1;

/** The box of a thing that shares its meshes ends within this many metres. */
const SOFT = 0.002;

/**
 * The quiet green light on the thing that the visitor means. It lies on the thing's own meshes, so nothing beside
 * them changes. The `use` feature writes `lit` and the box, every material reads them.
 */
export class Hint {
  /** What shows it now, and how strongly. */
  readonly lit: Lit[] = [];
  /** The box of the one thing that shares its meshes with others. */
  readonly at = uniform(new Vector3());
  readonly half = uniform(new Vector3(0.1, 0.1, 0.1));

  /** What a material puts out, with the hint. */
  readonly shown: Node<"vec4">;
  /** The same without the sheen: a needle or a leaf is nearly all edge. */
  readonly shownEvenly: Node<"vec4">;
  readonly shownOnGlass: Node<"vec4">;

  constructor(exposure: Node<"float">) {
    /** Strength on all of the mesh that is drawn now, and on the part of it in the box. */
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
      // A yellow thing has next to no blue, so the blue of the hint would turn it grey.
      const blue = clamp(dot(seen, vec3(...TO_BLUE)).div(max(green, 1e-4)), 0, 1).toVar();
      return vec3(1, 1, blue.mul(blue)).mul(vec3(...GREEN)).mul(step.div(exposure)).mul(shape).mul(strength);
    });
    this.shown = vec4(output.rgb.add(light(sheen.mul(SHEEN).add(FACE))), output.a);
    this.shownEvenly = vec4(output.rgb.add(light(float(1))), output.a);
    this.shownOnGlass = vec4(output.rgb.add(light(sheen.mul(ON_GLASS))), output.a);
  }
}
