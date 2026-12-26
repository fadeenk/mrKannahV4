import { DoubleSide, type Texture } from "three";
import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  attribute,
  cameraPosition,
  clamp,
  dot,
  float,
  Fn,
  max,
  min,
  mix,
  positionGeometry,
  positionWorld,
  smoothstep,
  step,
  uniform,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Levels } from "../render/levels";
import { pixelAt } from "../render/pixel-size";
import { LACE, TOWER_HIGH } from "./lattice-tower.ts";
import { standOf, STREET_Y } from "./layout.ts";
import { covered, hash2 } from "./rooms";
import { seenFar } from "./strip-material";
import { weatherOf } from "./weather";
import { rimColor, rolled, turned } from "./wheel";
import { axle } from "./wheel-plan.ts";

type F = Node<"float">;
type V3 = Node<"vec3">;

/** The glitter of the iron tower: seconds from one burst to the next, how long it lasts, and one light's own rhythm. */
const GLITTER = { every: 47, lasts: 10, from: 21, beat: 1.9 } as const;
/** Half the width of a cable, metres. No screen can show it from the rail, so it gets wider and clearer there. */
const CABLE_HALF = 0.05;

/** What is mostly air: the bars, galleries and lamps of the iron tower, and the cables of the wheel. */
export function laceMaterial(levels: Levels, clouds: Texture): MeshBasicNodeMaterial {
  const weather = weatherOf(levels);
  const { clock } = weather;
  const m = new MeshBasicNodeMaterial();
  m.name = "Row lattice";
  m.side = DoubleSide;
  m.transparent = true;
  m.depthWrite = false;

  const tone = attribute<"vec4">("tone", "vec4");
  const glowing = attribute<"vec4">("glow", "vec4");
  const cell = attribute<"vec4">("cell", "vec4");
  const arm = attribute<"vec3">("arm", "vec3");
  const normal = attribute<"vec4">("normal", "vec4").xyz;
  const isCable = step(LACE.cable - 0.5, glowing.w);

  // A cable turns with the wheel, faces the viewer and is never narrower than a pixel.
  const hub = vec3(...axle());
  const angle = turned(levels);
  const along = vec3(rolled(normal.xy, angle), normal.z);
  const middle = vec3(rolled(positionGeometry.xy.sub(hub.xy), angle).add(hub.xy), positionGeometry.z);
  const half = max(float(CABLE_HALF), pixelAt(middle.sub(cameraPosition).length()).mul(0.8));
  const share = float(CABLE_HALF).div(half).toVarying();
  const beside = along.cross(cameraPosition.sub(middle)).normalize();
  m.positionNode = mix(positionGeometry, middle.add(beside.mul(cell.x).mul(half)), isCable);

  const glitters = uniform(1).onFrameUpdate(() => (weather.calm ? 0 : 1));
  const beat = clock.sub(GLITTER.from).div(GLITTER.every).fract().mul(GLITTER.every);
  const burst = smoothstep(0, 1.6, beat).mul(smoothstep(GLITTER.lasts, GLITTER.lasts - 1.8, beat)).mul(glitters);

  m.fragmentNode = Fn(() => {
    const kind = glowing.w.toVar();
    const is = (what: number): F => step(what - 0.5, kind).mul(step(kind, what + 0.5));
    const p = cell.xy.toVar();
    const size = max(cell.zw, 1e-3).toVar();
    const w = max(p.fwidth(), 1e-4).toVar();
    const n = normal.normalize().toVar();
    const ray = positionWorld.sub(cameraPosition).normalize();
    const high = positionWorld.y.sub(STREET_Y).mul(TOWER_HIGH / standOf("eiffel").high).toVar();

    // Bars: posts at both edges, a tie at every panel, one cross in it and a finer one between. All widths are metres.
    const strong = arm.z;
    const open = (at: F, bar: F, width: F): F => covered(at, bar, bar.oneMinus(), width).clamp(0, 1);
    const edge = min(p.x, arm.x.sub(p.x));
    const post = clamp(strong.mul(0.3).div(size.x).sub(edge).div(w.x).add(0.5), 0, 1);
    const slope = size.x.mul(size.y).div(size.length()).toVar();
    const both = w.length().toVar();
    // The small panels near the top get finer bars, or they would close to a wall.
    const light = slope.div(4.2).min(1).toVar();
    const cross = (thick: number, times: number): F => {
      const bar = strong.mul(light).mul(thick * times).div(slope);
      return open(p.y.add(p.x).mul(times), bar, both.mul(times)).mul(open(p.y.sub(p.x).mul(times), bar, both.mul(times)));
    };
    const holes = post
      .oneMinus()
      .mul(open(p.y, strong.mul(light).mul(0.21).div(size.y), w.y))
      .mul(open(p.x, strong.mul(0.12).div(size.x), w.x))
      .mul(cross(0.17, 1))
      .mul(cross(0.06, 2));

    // Gold lamps stand inside, on the ground and on each platform, and shine up: the far sides show their light best.
    const lampAt = (from: number, to: number, fall: number): F => step(from, high).mul(step(high, to)).mul(high.sub(from).div(fall).negate().exp());
    const lamps = lampAt(0, 28.8, 13).add(lampAt(28.8, 57.8, 12)).add(lampAt(57.8, 200, 19));
    const inside = step(0, dot(n, ray));
    const strength = lamps.mul(0.78).add(0.2).mul(mix(0.55, 1.5, inside)).toVar();
    // Gold where the light is strong, amber where little of it arrives.
    const lattice = mix(vec3(1, 0.29, 0.025), vec3(1, 0.47, 0.115), smoothstep(0.15, 0.95, strength).max(smoothstep(60, 135, high).mul(0.7))).mul(strength);

    // Small white lights at the joints wake one after the other.
    const joint = p.mul(2).add(0.5);
    const off = joint.fract().sub(0.5).mul(size).mul(0.5).length();
    const reach = max(float(0.26), positionWorld.fwidth().length().mul(0.62));
    const own = hash2(joint.floor().add(glowing.x.mul(3.7)));
    const turn = clock.div(GLITTER.beat).add(own.mul(17)).toVar();
    const wakes = step(0.45, hash2(vec2(turn.floor(), own.mul(91))));
    const pulse = smoothstep(0, 0.2, turn.fract()).mul(smoothstep(0.6, 0.26, turn.fract()));
    const spark = smoothstep(reach, reach.mul(0.35), off).mul(pulse).mul(wakes).mul(burst).mul(levels.night).mul(is(LACE.lattice)).toVar();

    const pane = open(p.x, float(0.07), w.x).mul(open(p.y, float(0.06), w.y));
    const people = hash2(vec2(p.x.floor(), high.floor())).mul(0.5).add(0.6);
    const from = positionWorld.sub(hub);
    const cable = rimColor(levels, from.y.atan(from.x)).mul(mix(0.35, 1, cell.y.mul(cell.y))).mul(0.95);
    const glow = lattice
      .mul(is(LACE.lattice))
      .add(glowing.rgb.mul(is(LACE.solid)))
      .add(glowing.rgb.mul(pane).mul(people).mul(is(LACE.windows)))
      .add(cable.mul(isCable))
      .add(vec3(1, 0.93, 0.78).mul(spark).mul(4));
    const color = seenFar(levels, clouds, { n: n.mul(mix(1, -1, inside)), albedo: tone.rgb.mul(tone.rgb), wash: float(0), glow });
    const cover = holes.oneMinus().max(spark).mul(is(LACE.lattice)).add(is(LACE.solid)).add(is(LACE.windows)).add(share.mul(isCable));
    return vec4(color, cover);
  })();
  return m;
}
