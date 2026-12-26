import { MeshStandardNodeMaterial, type Node } from "three/webgpu";
import { abs, clamp, dot, float, Fn, fract, max, min, mix, normalWorld, positionWorld, sin, smoothstep, step, vec2, vec3 } from "three/tsl";
import { WINDOW } from "@site/src/data/office-world";
import { dragonLightAt } from "../dragon/dragon-light";
import { tinyDoorLightAt } from "../objects/balcony/tiny-door-light.ts";
import { orbLightAt } from "../hunt/orb-light";
import type { Levels } from "../render/levels";
import { DiffuseLightNode, ReflectedLightNode } from "../render/light-nodes";
import { FLAME, FLOOR_Y, RAIL, ROOF_LAMP, SLAB, TABLE, TINY_LAMP } from "./balcony-layout";
import { skyLight, TO_SUN } from "./sky";
import { TO_MOON } from "./sky-moon";
import { rowLight } from "./strip-band";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V3 = Node<"vec3">;

const WARM = vec3(1, 0.6, 0.27);
const STRING_WATTS = 2.4;
const ROOF_WATTS = 4;
const SWAGS = [
  [0.79, 2.42, 1.5],
  [1.65, 2.42, 1.5],
  [2.51, 2.42, 1.5],
  [0.36, 2.36, 0.86],
  [2.94, 2.36, 0.86],
] as const;
const watts = (w: number): number => w / (4 * Math.PI * Math.PI);
export const SUN_LIGHT = vec3(2.5, 2.12, 1.6);
const MOON_LIGHT = vec3(0.41, 0.56, 0.86);

export function lampOn(at: V3, n: V3, from: V3, power: number, size: number): F {
  const to = from.sub(at).toVar();
  const d2 = dot(to, to).toVar();
  return clamp(dot(n, to).div(max(d2, 1e-6).sqrt()).add(0.08).div(1.08), 0, 1).mul(watts(power)).div(d2.add(size * size));
}

export function candle(levels: Levels): F {
  const { clock, lantern } = weatherOf(levels);
  const breath = sin(clock.mul(7.1)).mul(0.5).add(sin(clock.mul(11.7).add(1.3)).mul(0.3)).add(sin(clock.mul(2.3)).mul(0.6));
  return breath.mul(0.055).add(1).mul(lantern);
}

export function candleLight(levels: Levels, at: V3, n: V3): V3 {
  const flame = vec3(...FLAME);
  const slope = at.y.sub(flame.y).div(max(at.sub(flame).length(), 0.02));
  const band = smoothstep(-0.93, -0.6, slope).mul(smoothstep(0.9, 0.62, slope));
  return vec3(1, 0.5, 0.17).mul(lampOn(at, n, flame, 2.1, 0.05)).mul(band.mul(0.94).add(0.06)).mul(candle(levels));
}

const rim = (far: F): F => far.mul(0.012).add(0.004);

export function pastSlab(at: V3, to: V3, x0: F, x1: F, z0: number, z1: number, y: F): F {
  const rise = max(y.sub(at.y), 0).div(to.y).toVar();
  const soft = rim(rise);
  const hit = at.add(to.mul(rise)).toVar();
  const inX = smoothstep(soft.negate(), soft, hit.x.sub(x0)).mul(smoothstep(soft.negate(), soft, x1.sub(hit.x)));
  const inZ = smoothstep(soft.negate(), soft, hit.z.sub(z0)).mul(smoothstep(soft.negate(), soft, float(z1).sub(hit.z)));
  return float(1).sub(inX.mul(inZ).mul(step(at.y, y)));
}

function pastOurSlabs(at: V3, to: V3): F {
  const past = (y: number): F => pastSlab(at, to, float(SLAB.x0), float(SLAB.x1), 0.19, SLAB.edge, float(y));
  return past(SLAB.y0).mul(past(FLOOR_Y - (SLAB.y1 - SLAB.y0)));
}

const bar = (off: F, half: number, soft: F): F => clamp(min(off.add(soft), half).sub(max(off.sub(soft), -half)).div(soft.mul(2)), 0, 1);

function pastThings(at: V3): F {
  const far = float(RAIL.z).sub(at.z).div(TO_MOON.z).toVar();
  const hit = at.add(TO_MOON.mul(far)).toVar();
  const soft = rim(far.max(0)).toVar();
  const post = abs(fract(hit.x.sub(RAIL.x0).div(RAIL.post).add(0.5)).sub(0.5)).mul(RAIL.post);
  const steel = max(bar(hit.y.sub(RAIL.y - 0.009), 0.022, soft), bar(post, 0.023, soft).mul(step(hit.y, RAIL.y)));
  const railing = steel.mul(step(0.05, far)).mul(step(RAIL.x0 - 0.03, hit.x)).mul(step(hit.x, RAIL.x1 + 0.03));
  const rise = float(TABLE.y).sub(at.y).div(TO_MOON.y).toVar();
  const off = at.xz.add(TO_MOON.xz.mul(rise)).sub(vec2(TABLE.x, TABLE.z)).length();
  const table = smoothstep(rim(rise.max(0)), rim(rise.max(0)).negate(), off.sub(TABLE.radius)).mul(step(0.02, rise));
  return max(railing, table).oneMinus();
}

export const moonOn = (levels: Levels, n: V3): V3 =>
  MOON_LIGHT.mul(clamp(dot(n, TO_MOON), 0, 1)).mul(weatherOf(levels).closed.oneMinus()).mul(levels.night);

export const moonlight = (levels: Levels, at: V3, n: V3): V3 =>
  Fn(() => moonOn(levels, n).mul(pastOurSlabs(at, TO_MOON)).mul(pastThings(at)))();

export const balconyLamps = (levels: Levels, at: V3, n: V3): V3 =>
  Fn(() => {
    const { tinyLamp } = weatherOf(levels);
    const lamps = vec3(0).toVar();
    for (const [x, y, z] of SWAGS) lamps.addAssign(WARM.mul(lampOn(at, n, vec3(x, y, z), STRING_WATTS * 5, 0.22)));
    lamps.addAssign(vec3(1, 0.72, 0.44).mul(lampOn(at, n, vec3(...ROOF_LAMP), ROOF_WATTS, 0.06)));
    lamps.addAssign(WARM.mul(lampOn(at, n, vec3(...TINY_LAMP), 0.01, 0.006)).mul(tinyLamp));
    lamps.mulAssign(smoothstep(-0.55, -0.1, at.y).mul(smoothstep(2.95, 2.7, at.y)));

    const pane = vec3((WINDOW.x0 + WINDOW.x1) / 2, 1.45, 0.16);
    const to = pane.sub(at).toVar();
    const d2 = dot(to, to).toVar();
    const facing = clamp(dot(n, to).div(d2.sqrt()), 0, 1).mul(clamp(to.z.negate().div(d2.sqrt()), 0, 1));
    const spill = vec3(0.24, 0.17, 0.11).mul(facing).mul(1.25).div(d2.mul(Math.PI).add(1.25));
    return lamps.add(spill).mul(levels.night).add(candleLight(levels, at, n)).add(tinyDoorLightAt(at, n));
  })();

export type Past = { sun: F; moon: F };

export const rowOn = (levels: Levels, at: V3, n: V3): V3 => {
  const deep = max(float(SLAB.edge).sub(at.z), 0.02);
  const open = smoothstep(0, 0.3, float(SLAB.y0).sub(at.y).div(deep));
  const under = step(at.y, SLAB.y0 + 0.01).mul(step(at.z, SLAB.edge));
  return rowLight(levels, n).mul(mix(float(1), open, under));
};

export const outdoorLight = (levels: Levels, at: V3, n: V3, past?: Past): V3 =>
  Fn(() => {
    const under = step(SLAB.x0, at.x).mul(step(at.x, SLAB.x1)).mul(step(at.z, SLAB.edge)).mul(step(at.y, SLAB.y0 + 0.01)).toVar();
    const deep = max(float(SLAB.edge).sub(at.z), 0.02).toVar();
    const above = max(float(SLAB.y0).sub(at.y), 0.02).toVar();
    const slant = above.div(above.mul(above).add(deep.mul(deep)).sqrt()).toVar();
    const w = n.mul(n).toVar();
    const front = mix(0.22, slant.mul(0.5).add(0.42), step(0, n.z));
    const up = mix(float(0.16), float(1).sub(deep.div(above.mul(above).add(deep.mul(deep)).sqrt())).mul(0.5).add(0.03), step(0, n.y));
    const side = slant.mul(0.25).add(0.2);
    const open = mix(float(1), front.mul(w.z).add(up.mul(w.y)).add(side.mul(w.x)), under).toVar();
    const toward = mix(n, vec3(0, 0.12, 1), under.mul(0.6)).normalize();
    const air = skyLight(levels, toward).mul(open.add(under.mul(0.1))).toVar();

    const sun = SUN_LIGHT.mul(clamp(dot(n, TO_SUN), 0, 1)).mul(pastOurSlabs(at, TO_SUN)).mul(past?.sun ?? 1);
    const moon = moonlight(levels, at, n).mul(past?.moon ?? 1);
    return air.add(balconyLamps(levels, at, n)).add(moon).add(rowOn(levels, at, n)).add(dragonLightAt(at, n)).add(sun.mul(float(1).sub(levels.night)));
  })();

export class OutdoorSurface extends MeshStandardNodeMaterial {
  private readonly diffuse: DiffuseLightNode;
  private readonly mirror: ReflectedLightNode;

  constructor(
    levels: Levels,
    room: V3 = outdoorLight(levels, positionWorld, normalWorld),
    private readonly key = "balcony",
  ) {
    super();
    this.diffuse = new DiffuseLightNode(room.add(orbLightAt(positionWorld, normalWorld)).mul(Math.PI));
    this.mirror = new ReflectedLightNode((direction) => skyLight(levels, direction), float(0.75));
    this.outputNode = levels.hint.shown;
  }

  customProgramCacheKey(): string {
    return `${super.customProgramCacheKey()}|outdoor-${this.key}`;
  }

  setupLightMap(): never {
    return this.diffuse as never;
  }

  setupEnvironment(): never {
    return this.mirror as never;
  }
}
