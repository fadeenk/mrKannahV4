import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { abs, exp, float, floor, fract, max, min, mix, mod, round, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import { FIRST_STREET } from "./quarter-lots.ts";
import { KERB } from "./road-island.ts";
import { covered, hash2 } from "./rooms";
import { streetLight } from "./street-light";
import { CORNER, GRID, ISLAND, LAMP, LANES, LAST_STREET, STOP, ZEBRA, type Lanes } from "./traffic-roads.ts";
import type { Weather } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** The ground of the quarter at a place: roads with their paint, pavements, gravel yards and the pools of the lamps. */

const WHITE = vec3(0.62, 0.6, 0.55);
const YELLOW = vec3(0.6, 0.4, 0.09);

type Road = {
  /** Metres from the middle of the road, and along it. */
  off: F;
  along: F;
  half: F;
  /** Different for each road. */
  id: F;
  /** 1 where there is no road. */
  gone: F;
};

/** A soft round spot of light of radius r at (x, y), kept steady when it is smaller than the pixel. */
export function spot(x: F, y: F, r: number, pixel: V2): F {
  const [sx, sy] = [pixel.x.mul(pixel.x).add(r * r), pixel.y.mul(pixel.y).add(r * r)];
  return exp(x.mul(x).div(sx).add(y.mul(y).div(sy)).negate()).mul(r * r).div(sx.mul(sy).sqrt());
}

/** The two roads next to a place: `across` runs away from the window (Z), `cross` along it (X). */
function roadsAt(at: V2): { across: Road; cross: Road; main: F; last: F } {
  const [ax, az] = [at.x.sub(GRID.x), at.y.sub(GRID.z)];
  const i = round(ax.div(GRID.dx)).toVar();
  const j = round(az.div(GRID.dz)).toVar();
  // Behind our street the middle road ends: the row of houses we live in stands there. Behind the last street lie the
  // grounds of the row.
  const main = float(1).sub(step(0.5, abs(i))).toVar();
  const last = step(LAST_STREET - 0.5, j).toVar();
  const behind = mix(float(FIRST_STREET * GRID.dz), 0, main).sub(GRID.street);
  const gone = max(step(az, behind), step(LAST_STREET * GRID.dz + GRID.street, az));
  const across: Road = {
    off: ax.sub(i.mul(GRID.dx)).toVar(),
    along: at.y,
    half: mix(GRID.avenue, GRID.boulevard, main),
    id: i.add(LAMP.across),
    gone: gone.toVar(),
  };
  const cross: Road = {
    off: az.sub(j.mul(GRID.dz)).toVar(),
    along: at.x,
    half: float(GRID.street),
    id: j.add(LAMP.cross),
    gone: max(step(LAST_STREET + 0.5, j), step(j, FIRST_STREET - 0.5)),
  };
  return { across, cross, main, last };
}

/** What the street lamps throw on a flat thing at night, for what drives and walks under them. */
export const lampLight = (at: V2): V3 => streetLight(at);

/** What years leave on asphalt: cracks closed with tar, darker squares where somebody dug, and iron lids. */
function repairs(across: Road, cross: Road, onStreet: F, slow: F, quick: F, wide: F): F {
  // One road or the other: a mix of both would draw a third pattern along the line between them.
  const which = step(0.5, onStreet).toVar();
  const off = mix(across.off, cross.off, which).toVar();
  const along = mix(across.along, cross.along, which).toVar();
  const id = mix(across.id, cross.id.add(9), which).toVar();
  const near = smoothstep(0.22, 0.08, wide).toVar();
  // Tar in the cracks: some run along the road, some across it, none quite straight. A line under a pixel turns pale
  // and does not break up.
  const line = (d: F, half: number): F => {
    const inPixels = float(half).div(wide.max(0.01));
    return inPixels.sub(abs(d).div(wide)).add(0.5).clamp(0, 1).mul(inPixels.mul(2).min(1));
  };
  const bent = slow.sub(0.5).mul(2.6).add(quick.sub(0.5).mul(0.5)).toVar();
  const slot = floor(along.div(13)).toVar();
  const dice = hash2(vec2(slot, id.add(3))).toVar();
  const crossing = line(along.sub(slot.mul(13)).sub(6.5).sub(dice.sub(0.5).mul(6)).add(bent), 0.035).mul(step(0.45, fract(dice.mul(5.3))));
  const run = floor(along.div(31)).toVar();
  const lane = hash2(vec2(run, id.add(17))).toVar();
  const lengthwise = line(off.sub(lane.sub(0.5).mul(9)).add(bent.mul(0.8)), 0.035).mul(step(0.5, fract(lane.mul(7.9))));
  const tar = max(crossing, lengthwise).mul(near);
  const cell = floor(along.div(21)).toVar();
  const [a, b, c] = [hash2(vec2(cell, id)), hash2(vec2(cell, id.add(5))), hash2(vec2(cell, id.add(11)))];
  const inX = abs(off.sub(a.sub(0.5).mul(8))).sub(b.mul(1.1).add(0.6));
  const inY = abs(along.sub(cell.mul(21)).sub(10.5)).sub(c.mul(5).add(1));
  const edge = max(inX, inY).toVar();
  const soft = wide.mul(0.5).add(0.03);
  const patch = smoothstep(soft, soft.negate(), edge).mul(step(0.35, fract(a.mul(7.7)))).toVar();
  const joint = smoothstep(soft.add(0.05), 0.02, abs(edge)).mul(step(0.35, fract(a.mul(7.7)))).mul(near);
  const lid = vec2(off.sub(1.1), mod(along.add(id.mul(13)), 46).sub(23)).length().toVar();
  const iron = smoothstep(soft, soft.negate(), lid.sub(0.4));
  const ring = smoothstep(soft.add(0.05), 0.02, abs(lid.sub(0.42)));
  return mix(1, mix(0.72, 0.86, c), patch)
    .mul(mix(1, 0.55, joint))
    .mul(mix(1, 0.5, tar))
    .mul(mix(1, 0.62, iron))
    .mul(mix(1, 1.35, ring));
}

export type Ground = { color: V3; dry: V3; light: V3; asphalt: F };

/** `color` is what the ground reflects at night, `dry` by day, `light` what shines on it or from it at night, `asphalt` is 1 on the road. */
export function ground(at: V2, pixel: V2, weather: Weather, clouds: Texture): Ground {
  const roads = roadsAt(at);
  const { across, cross, main, last } = roads;
  const there = float(1).sub(across.gone).toVar();
  const street = float(1).sub(cross.gone).toVar();
  const wide = max(pixel.x, pixel.y).toVar();
  const soft = wide.mul(0.5).add(0.08);
  /** 1 where a distance is below zero, with an edge of a pixel. */
  const inside = (d: F): F => smoothstep(soft, soft.negate(), d);

  // Metres past the kerb of each road, and the round corner between them.
  const [u, v] = [abs(across.off).sub(across.half).toVar(), abs(cross.off).sub(cross.half).toVar()];
  const bend = float(CORNER).sub(vec2(float(CORNER).sub(u).max(0), float(CORNER).sub(v).max(0)).length());
  const inBend = step(0, u).mul(step(0, v)).mul(there).mul(street);
  const onAvenue = inside(u).mul(there).toVar();
  const onStreet = inside(v).mul(street).toVar();
  const toKerb = min(mix(float(9), u, there), mix(float(9), v, street));
  // The island in the middle of the road, with round ends and a kerb of its own.
  const { half, round: bow, from } = ISLAND;
  const inner = vec2(abs(across.off).sub(half - bow), float(from + bow).sub(v)).toVar();
  const strip = max(inner, 0).length().add(min(max(inner.x, inner.y), 0)).sub(bow).toVar();
  const planted = main.mul(there).toVar();
  const island = inside(strip).mul(planted).toVar();
  const road = max(max(onAvenue, onStreet), inside(bend).mul(inBend)).mul(float(1).sub(island)).toVar();
  const walk = max(inside(u.sub(GRID.walk)).mul(there), inside(v.sub(GRID.walk)).mul(street)).toVar();
  // The curb stones around the pavement.
  const past = mix(toKerb, max(toKerb, bend), inBend);
  const curb = max(inside(abs(past.sub(0.14)).sub(0.13)).mul(walk), inside(abs(strip.add(KERB.wide / 2)).sub(KERB.wide / 2)).mul(planted)).toVar();

  const grit = texture(clouds, at.mul(0.021)).toVar();
  const fineGrit = texture(clouds, at.mul(0.19)).toVar();
  const asphalt = vec3(0.076, 0.078, 0.081).mul(grit.g.mul(0.34).add(fineGrit.a.mul(0.3)).add(fineGrit.g.mul(0.16)).add(0.58)).toVar();
  // Slabs of the walk: a joint every step along the road that it follows.
  const beside = mix(cross.along, across.along, step(u, GRID.walk).mul(step(0, u)).mul(there)).toVar();
  const slab = covered(beside.div(1.5), float(0.016), float(0.984), wide.div(1.5)).mul(0.42).add(0.58);
  const paving = vec3(0.32, 0.295, 0.262).mul(grit.a.mul(0.3).add(fineGrit.g.mul(0.16)).add(0.74)).mul(slab).mul(hash2(floor(vec2(beside.div(1.5), across.id.add(cross.id)))).mul(0.1).mul(smoothstep(0.7, 0.3, wide)).add(0.95));
  // Desert yards: gravel of three colours, in patches as large as a lot.
  const patches = texture(clouds, at.mul(0.0061)).level(float(0)).toVar();
  const gravel = mix(mix(vec3(0.33, 0.215, 0.145), vec3(0.41, 0.3, 0.205), smoothstep(0.35, 0.5, patches.r)), vec3(0.3, 0.275, 0.24), smoothstep(0.55, 0.7, patches.g));
  // The grounds of the row are paved and dark.
  const beyond = smoothstep(LAST_STREET * GRID.dz + GRID.z + GRID.street, LAST_STREET * GRID.dz + GRID.z + GRID.street + 3, at.y).toVar();
  const yards = mix(gravel.mul(grit.a.mul(0.35).add(grit.g.mul(0.3)).add(0.62)), vec3(0.12, 0.112, 0.105), beyond);

  /** The size of a lane mark: the boulevard's lanes lie farther out than an avenue's. */
  const size = (key: keyof Lanes, r: Road): F => (r === across ? mix(LANES.avenue[key], LANES.boulevard[key], main) : float(LANES.street[key]));
  const line = (d: F, half: number): F => smoothstep(float(half + 0.04).add(wide.mul(0.4)), float(half - 0.04), abs(d));
  // Wheels polish two tracks in each lane, and engines drip between them.
  const worn = (r: Road): F => {
    const x = abs(r.off);
    const lane = min(abs(x.sub(size("inner", r))), abs(x.sub(size("outer", r))));
    return exp(lane.sub(0.8).div(0.36).pow2().negate()).mul(0.13).sub(exp(lane.div(0.4).pow2().negate()).mul(0.15)).add(1);
  };
  asphalt.mulAssign(mix(1, worn(across), onAvenue.mul(float(1).sub(onStreet))).mul(mix(1, worn(cross), onStreet.mul(float(1).sub(onAvenue)))));
  asphalt.mulAssign(repairs(across, cross, onStreet, grit.r, fineGrit.r, wide));
  // The water of a street runs in a gutter of concrete along the kerb, to a drain here and there.
  const rim = min(mix(float(9), u.negate(), onAvenue.mul(float(1).sub(onStreet))), mix(float(9), v.negate(), onStreet.mul(float(1).sub(onAvenue)))).toVar();
  const gutter = inside(rim.sub(0.42)).mul(road).mul(step(0, bend.mul(inBend).oneMinus())).toVar();
  const drainAt = mod(beside.add(19), 67).sub(33).toVar();
  const drain = inside(abs(drainAt).sub(0.95)).mul(inside(abs(rim.sub(0.2)).sub(0.2))).mul(road).mul(step(rim, 2));
  const grate = covered(drainAt.div(0.16), float(0.5), float(1), wide.div(0.16)).mul(0.6).add(0.12);
  const concrete = mix(vec3(0.27, 0.255, 0.235).mul(fineGrit.g.mul(0.3).add(0.8)).mul(slab), vec3(0.11, 0.11, 0.11).mul(grate), drain);
  // Sand and dust gather on the asphalt along the island.
  asphalt.mulAssign(mix(1, 0.74, smoothstep(0.5, 0, strip).mul(planted)));
  const paved = mix(asphalt, concrete, max(gutter, drain));
  // Desert ground: crushed stone of two tones in long beds, as in the yards.
  const beds = smoothstep(0.5, 0.56, texture(clouds, at.mul(vec2(0.024, 0.015)).add(0.37)).level(float(0)).r);
  const stones = texture(clouds, at.mul(0.37)).toVar();
  const desert = mix(vec3(0.36, 0.215, 0.14), vec3(0.4, 0.31, 0.22), beds).mul(stones.a.mul(0.75).add(stones.g.mul(0.3)).add(0.4));
  const base = mix(mix(mix(mix(yards, paving, walk), paved, road), desert, island), vec3(0.4, 0.375, 0.34), curb.mul(0.8)).toVar();

  // Painted lines, worn, on the road and the last street alone: a double line in the middle, dashes between the lanes that close up before a junction, the
  // line at the side, the line where cars stop, and the crossing for people behind it.
  const fine = smoothstep(0.9, 0.25, wide);
  const white = float(0).toVar();
  const yellow = float(0).toVar();
  /** `middle` is the distance to the yellow line. */
  const mark = (r: Road, to: F, incoming: F, on: F, lined: F, middle: F): void => {
    const x = abs(r.off).toVar();
    const between = step(STOP, to).mul(on).mul(lined).toVar();
    yellow.assign(max(yellow, line(middle, 0.07).mul(between)));
    const dashes = max(step(fract(r.along.div(9)), 0.4), step(to, STOP + 9).mul(incoming));
    white.assign(max(white, line(x.sub(size("dash", r)), 0.07).mul(dashes).mul(between)));
    white.assign(max(white, line(x.sub(size("side", r)), 0.06).mul(between)));
    const stop = inside(abs(to.sub(STOP - 0.28)).sub(0.24)).mul(incoming).mul(step(0.3, x)).mul(step(x, size("side", r)));
    const zebra = inside(abs(to.sub((ZEBRA.from + ZEBRA.to) / 2)).sub((ZEBRA.to - ZEBRA.from) / 2)).mul(step(0.5, fract(r.off.div(1.2).add(0.25))));
    white.assign(max(white, max(stop, zebra).mul(on)));
  };
  // Cars keep to the right, so the lane that comes to a junction lies on one side of the road before it.
  // Where the road ends at the last street, the paint there runs on.
  const crossing = main.mul(max(there, inside(u))).toVar();
  mark(across, v, step(0, across.off.mul(cross.off)), onAvenue.mul(float(1).sub(onStreet)).mul(main), main, strip.sub(0.34));
  mark(cross, u, step(across.off.mul(cross.off), 0), onStreet.mul(float(1).sub(onAvenue)).mul(mix(crossing, float(1), last)), last, abs(cross.off).sub(0.2));

  const old = grit.g.mul(0.5).add(0.35).mul(fine);
  base.assign(mix(base, YELLOW, yellow.mul(road).mul(old)));
  base.assign(mix(base, WHITE, white.mul(road).mul(old)));

  const lamps = streetLight(at).toVar();
  // Dry asphalt is lighter than the wet road that the lamps need at night.
  const dry = base.add(road.mul(0.05).mul(grit.g.mul(0.5).add(0.75)));
  // Wet asphalt sends the lamps back stronger than dry.
  const shine = mix(0.55, 1.25, weather.wet).mul(grit.g.mul(0.6).add(0.55));
  const light = base.mul(lamps).add(lamps.mul(road).mul(shine).mul(0.045));
  // Only asphalt holds a film of water: sand, yards and slabs drink it.
  return { color: base, dry, light, asphalt: road };
}
