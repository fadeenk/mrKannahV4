import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, type Texture } from "three";
import { Mesh, type Node } from "three/webgpu";
import {
  attribute,
  cameraPosition,
  clamp,
  cross,
  exp,
  float,
  Fn,
  max,
  min,
  mix,
  positionWorld,
  smoothstep,
  step,
  texture,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { fountainsOf } from "../outside/fountains";
import { LAKE, lakeMiddle, WATER_Y } from "../outside/lake-plan.ts";
import { random } from "../outside/random.ts";
import type { Levels } from "../render/levels";
import { pixelAt } from "../render/pixel-size";
import { flight, launched, onLake, withinShore, type Hands } from "./flight";
import { airTime, FALL, GROUPS, speedFor, type Jet, type JetGroup } from "./jets.ts";
import type { Roll } from "./roll.ts";
import { litWater, waterMaterial } from "./water-light";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** Half the width of the water at the nozzle, metres, and the height that a group reaches at most. */
export const BODY: Record<JetGroup, { wide: number; most: number }> = {
  line: { wide: 0.13, most: 21 },
  outer: { wide: 0.14, most: 18 },
  inner: { wide: 0.18, most: 26 },
  crown: { wide: 0.26, most: 42 },
  centre: { wide: 0.34, most: 70 },
  left: { wide: 0.18, most: 30 },
  right: { wide: 0.18, most: 30 },
};

const PIECES = 40;

/** Two strips for each jet, the water that climbs and the water that falls: `u` along the flight, side, which strip. */
function strips(): InstancedBufferGeometry {
  const at: number[] = [];
  const index: number[] = [];
  for (const falls of [0, 1])
    for (let i = 0; i <= PIECES; i++) {
      const k = at.length / 3;
      at.push(i / PIECES, -1, falls, i / PIECES, 1, falls);
      if (i < PIECES) index.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
  const g = new InstancedBufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
}

/** The dense water of all jets, and the same water in the mirror of the lake, in one draw. */
export function buildStreams(levels: Levels, jets: readonly Jet[], roll: Roll, hands: Hands): Mesh {
  const { lamp, clouds } = fountainsOf(levels);
  const noise = clouds as Texture;
  const { x: ox, z: oz } = lakeMiddle();
  const rnd = random(311);
  // With fewer jets each one carries more water.
  const more = Math.sqrt(240 / jets.length);
  const nozzle: number[] = [];
  const make: number[] = [];
  jets.forEach(({ group, x, z }, row) => {
    const { wide, most } = BODY[group];
    const seed = rnd();
    for (const mirrored of [0, 1]) {
      nozzle.push(ox + x, oz + z, (row + 0.5) / jets.length, airTime(speedFor(most)) * 0.94);
      make.push(seed, wide * more, GROUPS.indexOf(group), mirrored);
    }
  });
  const geometry = strips();
  geometry.setAttribute("nozzle", new InstancedBufferAttribute(new Float32Array(nozzle), 4));
  geometry.setAttribute("make", new InstancedBufferAttribute(new Float32Array(make), 4));
  geometry.instanceCount = jets.length * 2;

  const m = waterMaterial("FountainStreams");
  const place = attribute<"vec4">("nozzle", "vec4") as V4;
  const kind = attribute<"vec4">("make", "vec4") as V4;
  const cell = attribute<"vec3">("position", "vec3") as V3;
  /** Side -1 to 1, half the width in metres, share of a pixel, and the way: 0 to 1 up, then seconds down. */
  const body = varying(vec4(0)) as unknown as V4;
  /** When it left, its height, how much water, and 1 in the mirror. */
  const water = varying(vec4(0)) as unknown as V4;
  const light = varying(vec4(0)) as unknown as V4;
  /** Where the real water is, and how far under the top of its flight, in shares of its width. */
  const real = varying(vec4(0)) as unknown as V4;

  m.positionNode = Fn(() => {
    const age = cell.x.mul(place.w).toVar();
    const moment = hands.now.sub(age).toVar();
    const falls = cell.z;
    const row = place.z;
    const reach = (when: F, old: F): { at: V3; launch: V4; climb: F; down: F } => {
      const launch = launched(roll.texture, roll.width, hands, row, when).toVar();
      const climb = launch.x.div(FALL);
      // Each strip stops at the top, so that neither turns over there.
      const own = mix(old.min(climb), old.max(climb), falls);
      const drop = flight(launch, own);
      return { at: drop.at, launch, climb: drop.climb, down: drop.down };
    };
    const here = reach(moment, age);
    const next = reach(moment.sub(0.05), age.add(0.05));
    const at = here.at.add(vec3(place.x, WATER_Y, place.y)).toVar();
    const along = next.at.sub(here.at).add(vec3(0, mix(0.16, -0.16, falls), 0)).toVar();
    const toEye = at.sub(cameraPosition).toVar();
    const distance = toEye.length().toVar();
    const side = cross(along, toEye).toVar();
    side.divAssign(max(side.length(), 1e-4));

    const up = clamp(age.div(max(here.climb, 0.1)), 0, 1).toVar();
    const half = kind.y.mul(up.mul(up).mul(3).add(up.mul(1.8)).add(1.5)).add(here.down.mul(0.5).add(here.down.mul(here.down).mul(0.06))).toVar();
    // Near the top the water hardly moves, so each strip closes there in a round head.
    const under = age.sub(here.climb).pow2().mul(FALL / 2).div(half.mul(1.5)).toVar();
    const head = min(under, 1).toVar();
    half.mulAssign(head.mul(head.oneMinus().add(1)).sqrt().mul(0.9).add(0.1));
    const least = pixelAt(distance).mul(0.62).toVar();
    const drawn = max(half, least).toVar();
    // Water that is back on the lake is gone.
    const over = smoothstep(-0.6, 0.4, here.at.y);
    body.assign(vec4(cell.y, half, half.div(drawn), mix(up, here.down.add(1), step(1e-3, here.down))));
    const past = mix(step(age, here.climb.add(place.w.div(PIECES))), step(here.climb.sub(place.w.div(PIECES)), age), falls);
    water.assign(vec4(moment, here.at.y, here.launch.w.mul(over).mul(past), kind.w));
    light.assign(vec4(lamp(kind.z).rgb, kind.x));
    at.addAssign(side.mul(drawn).mul(cell.y));
    at.y.assign(max(at.y, WATER_Y));
    real.assign(vec4(at, under));
    return mix(at, onLake(at), kind.w);
  })();

  m.fragmentNode = Fn(() => {
    const across = body.x.toVar();
    const down = max(body.w.sub(1), 0).toVar();
    const up = clamp(body.w, 0, 1).toVar();
    const seed = light.w;
    // Strands that fly with the water: a place in the noise belongs to the moment at which the water left.
    const moment = water.x.toVar();
    const strands = texture(noise, vec2(across.mul(body.y).mul(0.16).add(seed.mul(17)), moment.mul(0.55).add(seed.mul(5)))).toVar();
    const fine = texture(noise, vec2(across.mul(body.y).mul(0.5).add(seed.mul(31)), moment.mul(1.9).add(seed.mul(3)))).toVar();
    // What left within one moment lies pressed together at the top, where the noise would draw flat lines.
    const free = smoothstep(0, 1.6, real.w).toVar();
    const grain = mix(float(0.55), strands.g.mul(0.6).add(fine.g.mul(0.4)), free).toVar();

    const round = across.mul(across).oneMinus().max(0).toVar();
    // Going up it is a rope of water with a torn coat, which slowly comes apart. Coming down it is a torn curtain.
    const core = exp(across.mul(across).mul(mix(9, 4, up)).negate()).mul(mix(1, 0.35, up.mul(up))).toVar();
    const coat = round.mul(smoothstep(mix(0.2, 0.34, up), mix(0.62, 0.82, up), grain.add(round.mul(0.14)))).toVar();
    const rope = max(core.mul(grain.mul(0.5).add(0.72)), coat.mul(0.85)).mul(smoothstep(0.68, 0.98, up).oneMinus());
    const curtain = round.mul(smoothstep(0.38, 0.84, grain.add(round.mul(0.12)))).mul(smoothstep(0, 0.7, down)).mul(exp(down.mul(-0.38))).mul(0.5);
    const isDown = step(1e-3, down);
    const alpha = clamp(mix(rope, curtain, isDown).mul(free).mul(water.z).mul(body.z), 0, 1).toVar();
    const share = grain.mul(1.5).add(core.mul(0.45)).add(0.12).mul(mix(1, 0.72, isDown)).toVar();

    // In the lake it is broken by the waves, and dimmer.
    const p: V2 = positionWorld.xz.sub(vec2(ox, oz)).toVar();
    const waves = texture(noise, positionWorld.xz.mul(vec2(0.045, 0.16)).add(vec2(0, hands.now.mul(0.05)))).g.toVar();
    const broken = smoothstep(0.22, 0.62, waves).mul(0.42).add(0.08).mul(withinShore(p, LAKE.half, LAKE.front, LAKE.back));
    alpha.mulAssign(mix(1, broken, water.w));
    return litWater(levels, real.xyz, light.rgb, share, mix(core, float(0), isDown), alpha);
  })();

  const mesh = new Mesh(geometry, m);
  mesh.name = "FountainStreams";
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}
