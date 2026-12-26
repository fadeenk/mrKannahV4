import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { abs, atan, clamp, dot, exp, float, floor, Fn, fract, If, length, max, min, mix, refract, sin, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import type { Levels } from "../render/levels";
import { SUNLIGHT } from "./city-light";
import { courtMirror, lampGlints } from "./motel-light";
import { CANOPY, DRIVE, FAR_WING, GAME, GARDEN_Y, LAWNS, PATIO, POOL, poolLine, ROOM, SIDE_WING, WALKS, type Patch } from "./motel-layout.ts";
import { TO_CITY_SUN } from "./quarter-light";
import { rings } from "./relief";
import { covered, hash2 } from "./rooms";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** The ground of the court, drawn on one flat face: gravel, lawn, paving, the drive with its star, a game, and the pool. */

/** How far the galleries reach out over the ground. */
const GALLERY = ROOM.gallery + 0.12;

/** Metres from the edge of the pool, below zero in the water: the rule of `toPool` in motel-layout.ts. */
const toPool = (p: V2): F => {
  const { a, b, blend } = POOL;
  const d = length(p.sub(vec2(a.x, a.z))).sub(a.r).toVar();
  const e = length(p.sub(vec2(b.x, b.z))).sub(b.r).toVar();
  const h = max(float(blend).sub(abs(d.sub(e))), 0).div(blend);
  return min(d, e).sub(h.mul(h).mul(blend / 4));
};

const toPatch = (p: V2, { x0, x1, z0, z1, round }: Patch): F => {
  const q = abs(p.sub(vec2((x0 + x1) / 2, (z0 + z1) / 2))).sub(vec2((x1 - x0) / 2 - round, (z1 - z0) / 2 - round)).toVar();
  return length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(round);
};

/** A net of round cells: the way to the nearest middle and to the second one, and a number for the cell. */
const cellsOf = (p: V2): Node<"vec3"> =>
  Fn(() => {
    const cell = floor(p).toVar();
    const f = fract(p).toVar();
    const best = vec3(9, 9, 0).toVar();
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const c = cell.add(vec2(i, j)).toVar();
        const own = hash2(c).toVar();
        const d = length(vec2(i, j).add(vec2(own, fract(own.mul(57.31))).mul(0.8).add(0.1)).sub(f)).toVar();
        const isBest = step(d, best.x).toVar();
        best.assign(mix(vec3(best.x, min(best.y, d), best.z), vec3(d, best.x, own), isBest));
      }
    return best;
  })();

export type GroundPixel = {
  levels: Levels;
  clouds: Texture;
  at: V3;
  ray: V3;
  /** Metres that the pixel covers on the ground. */
  wide: F;
  /** Slow soft noise: large, fine, wisps, grain. Taken before the shader branches, as `ripple` and `net` are. */
  stain: Node<"vec4">;
  ripple: Node<"vec4">;
  net: F;
  inSun: F;
  open: F;
};

/** The court's ground at a place. `atNight` and `byDay` are what shines or mirrors there. */
export type GroundLook = { albedo: V3; normal: V3; dim: F; atNight: V3; byDay: V3 };

export function drawGround({ levels, at, ray, wide, stain, ripple, net, inSun, open }: GroundPixel, look: GroundLook): void {
  const weather = weatherOf(levels);
  const { clock, rain, wet } = weather;
  const { albedo, normal, dim, atNight, byDay } = look;
  const p = at.xz.toVar();
  const soft = wide.mul(0.5).add(0.006).toVar();
  /** 1 where a distance is below zero, with an edge of a pixel. */
  const inside = (d: F): F => smoothstep(soft, soft.negate(), d);
  /** A line `half` metres wide on both sides of zero, paler instead of broken when it is thinner than a pixel. */
  const line = (d: F, half: number): F => float(half * 2).div(wide.add(half * 2)).mul(smoothstep(wide.mul(0.7).add(half), wide.mul(-0.3).add(half), abs(d)));
  const pool = toPool(p).toVar();
  const isWater = inside(pool).toVar();
  // Wet ground and water find what they mirror, and one sum below draws it: the mirror image is the dearest part.
  const bounce = vec3(0, 1, 0).toVar();
  const share = float(0).toVar();
  const lamps = float(0).toVar();
  const tight = float(420).toVar();

  If(isWater.lessThan(0.999), () => {
    // Gravel: pale stones as large as a thumb, that from afar are only patches.
    const patches = stain.r.mul(0.7).add(stain.g.mul(0.3)).toVar();
    const color = mix(vec3(0.4, 0.33, 0.255), vec3(0.5, 0.45, 0.375), smoothstep(0.35, 0.62, patches)).mul(stain.a.mul(0.26).add(0.86)).toVar();
    const polished = float(0.12).toVar();
    const tilt = vec2(0).toVar();
    const lawn = min(toPatch(p, LAWNS[0]), toPatch(p, LAWNS[1])).toVar();
    const walk = min(toPatch(p, WALKS[0]), min(toPatch(p, WALKS[1]), toPatch(p, WALKS[2]))).toVar();
    const drive = toPatch(p, DRIVE).toVar();
    const game = toPatch(p, GAME).toVar();
    // Flat stones around the pool end on whole stones, so that the border is ragged.
    const slab = cellsOf(p.mul(1.45)).toVar();
    const joint = smoothstep(wide.mul(0.7).add(0.075), 0.03, slab.y.sub(slab.x)).mul(smoothstep(0.35, 0.1, wide)).toVar();
    const isPatio = smoothstep(0.02, -0.02, pool.add(slab.z.mul(0.9)).sub(PATIO)).mul(step(0.12, lawn)).toVar();

    If(wide.lessThan(0.035).and(isPatio.lessThan(0.5)), () => {
      const stone = cellsOf(p.mul(26)).toVar();
      const near = smoothstep(0.035, 0.012, wide);
      const own = mix(vec3(0.66, 0.6, 0.5), mix(vec3(0.42, 0.31, 0.23), vec3(0.34, 0.33, 0.32), step(0.72, stone.z)), step(0.38, stone.z));
      const gap = smoothstep(0.02, 0.3, stone.y.sub(stone.x));
      color.assign(mix(color, own.mul(gap.mul(0.75).add(0.25)).mul(stone.x.mul(-0.5).add(1.2)), near));
      tilt.addAssign(vec2(fract(stone.z.mul(91)), fract(stone.z.mul(37))).sub(0.5).mul(0.7).mul(near));
    });

    // The lawn, mown in stripes, with an edge of bricks.
    const isLawn = inside(lawn).toVar();
    const blades = hash2(floor(p.mul(vec2(170, 95)))).mul(smoothstep(0.02, 0.006, wide)).toVar();
    const stripes = smoothstep(-0.12, 0.12, sin(p.x.add(p.y.mul(0.35)).mul(4.6)));
    const grass = mix(vec3(0.085, 0.155, 0.045), vec3(0.115, 0.19, 0.06), stripes).mul(stain.g.mul(0.5).add(0.75)).mul(blades.mul(0.9).add(0.72));
    color.assign(mix(color, grass, isLawn));
    const edge = inside(abs(lawn.sub(0.06)).sub(0.055)).toVar();
    color.assign(mix(color, vec3(0.5, 0.27, 0.19).mul(hash2(floor(p.mul(6))).mul(0.3).add(0.8)), edge));

    // The stones at the pool.
    const flag = mix(vec3(0.6, 0.5, 0.42), mix(vec3(0.62, 0.42, 0.34), vec3(0.52, 0.52, 0.47), step(0.66, slab.z)), step(0.36, slab.z)).mul(stain.a.mul(0.2).add(0.86)).toVar();
    color.assign(mix(color, mix(flag, vec3(0.36, 0.32, 0.27), joint), isPatio));
    tilt.assign(mix(tilt, vec2(slab.z.sub(0.5), fract(slab.z.mul(17)).sub(0.5)).mul(0.03), isPatio));
    polished.assign(mix(polished, 0.55, isPatio));

    // Concrete with a joint at every step and a brushed surface.
    const plates = covered(p.x.div(1.6), float(0.008), float(0.992), wide.div(1.6)).mul(covered(p.y.div(1.6), float(0.008), float(0.992), wide.div(1.6)));
    const brushed = hash2(vec2(floor(p.x.mul(260)), floor(p.y.div(1.6)))).sub(0.5).mul(0.1).mul(smoothstep(0.012, 0.003, wide));
    const concrete = vec3(0.49, 0.455, 0.4).mul(stain.g.mul(0.18).add(stain.a.mul(0.14)).add(0.82)).mul(plates.mul(0.5).add(0.5)).mul(brushed.add(1)).mul(hash2(floor(p.div(1.6))).mul(0.08).add(0.96)).toVar();
    const isWalk = inside(walk).mul(isPatio.oneMinus()).toVar();
    color.assign(mix(color, concrete, isWalk));
    polished.assign(mix(polished, 0.6, isWalk));

    // The drive: dark concrete, white bays, and a star of polished stone under the canopy.
    const isDrive = inside(drive).toVar();
    const lane = vec3(0.225, 0.22, 0.21).mul(stain.g.mul(0.3).add(stain.a.mul(0.2)).add(0.74)).mul(plates.mul(0.4).add(0.6)).toVar();
    const q = p.sub(vec2((CANOPY.x0 + CANOPY.x1) / 2, 29.4)).toVar();
    const far = length(q).toVar();
    const turn = fract(atan(q.x, q.y).div(Math.PI * 2).add(1)).mul(8).toVar();
    const beam = abs(fract(turn).sub(0.5)).toVar();
    const long = mix(1.62, 2.55, step(0.5, fract(floor(turn).mul(0.5)))).toVar();
    // A ray as wide as its share of the circle at its foot, and a point at its end.
    const rays = beam.mul(far).mul(0.785).sub(long.sub(far).mul(0.21)).toVar();
    const chips = hash2(floor(p.mul(85))).sub(0.5).mul(smoothstep(0.02, 0.008, wide)).mul(0.24).add(1).toVar();
    const disc = mix(vec3(0.58, 0.54, 0.46), vec3(0.03, 0.27, 0.28), inside(rays).mul(step(far, long))).toVar();
    disc.assign(mix(disc, mix(vec3(0.72, 0.38, 0.07), vec3(0.6, 0.12, 0.06), inside(far.sub(0.36))), inside(far.sub(0.62))));
    disc.assign(mix(disc, vec3(0.62, 0.46, 0.2), max(line(rays, 0.006).mul(step(far, long)), max(line(far.sub(0.62), 0.006), line(far.sub(2.72), 0.012)))));
    const isDisc = inside(far.sub(2.74)).toVar();
    lane.assign(mix(lane, disc.mul(chips), isDisc));
    color.assign(mix(color, lane, isDrive));
    polished.assign(mix(polished, mix(0.62, 0.95, isDisc), isDrive));
    tilt.mulAssign(isDrive.oneMinus().mul(isWalk.oneMinus()));

    // A long narrow court for a game with discs: two triangles with numbers left out, and lines.
    const isGame = inside(game).toVar();
    const g = vec2(p.x.sub((GAME.x0 + GAME.x1) / 2), abs(p.y.sub((GAME.z0 + GAME.z1) / 2))).toVar();
    const triangle = max(abs(g.x).mul(0.93).add(g.y.sub(5.6).mul(0.37)), g.y.negate().add(3.1)).toVar();
    const marks = max(
      max(line(triangle, 0.022), line(game.add(0.08), 0.022)),
      max(line(g.y.sub(2.2), 0.022), max(line(g.y.sub(4), 0.022), line(g.y.sub(4.8), 0.022)).mul(inside(triangle))),
    );
    const paint = mix(vec3(0.05, 0.24, 0.25), vec3(0.5, 0.17, 0.09), inside(triangle)).mul(stain.a.mul(0.24).add(0.86));
    color.assign(mix(color, mix(paint, vec3(0.62, 0.6, 0.53), marks), isGame));
    polished.assign(mix(polished, 0.8, isGame));

    // The foot of walls and of the rim lies in a soft shade.
    const toWalls = min(min(abs(p.y.sub(FAR_WING.front - GALLERY)), abs(p.x.sub(SIDE_WING.front - GALLERY)).add(step(p.y, SIDE_WING.z0).mul(9))), 9);
    dim.assign(min(smoothstep(-0.05, 0.4, toWalls).mul(0.35).add(0.65), smoothstep(POOL.rim - 0.03, POOL.rim + 0.14, pool).mul(0.4).add(0.6)));
    albedo.assign(color);
    normal.assign(vec3(tilt.x, 1, tilt.y).normalize());

    If(levels.night.greaterThan(0.001).and(wet.greaterThan(0.01)), () => {
      // Rain stands in shallow puddles on what is paved, and makes the rest dark.
      const roofed = max(toPatch(p, { ...CANOPY, round: 0.1 }).lessThan(-0.6).select(1, 0), step(FAR_WING.front - GALLERY - 0.3, p.y).mul(step(FAR_WING.x0, p.x))).toVar();
      const soaked = wet.mul(roofed.oneMinus()).toVar();
      const paved = max(max(isPatio, isWalk), max(isDrive, isGame)).toVar();
      const puddle = smoothstep(0.53, 0.6, stain.r.add(stain.g.mul(0.2)).sub(0.04)).mul(paved).mul(soaked).toVar();
      const slope = rings(p, clock, rain).mul(soaked).mul(smoothstep(0.08, 0.02, wide)).toVar();
      const rough = vec2(ripple.g.sub(0.5), ripple.b.sub(0.4)).mul(0.05).add(tilt.mul(0.4)).mul(puddle.oneMinus());
      const film = vec3(slope.x.mul(0.35).add(rough.x), 1, slope.y.mul(0.35).add(rough.y)).normalize().toVar();
      const slant = float(1).sub(max(dot(ray, film).negate(), 0)).max(0).pow(5).mul(0.93).add(0.045).toVar();
      const sheen = max(polished.mul(0.62), puddle).mul(soaked).toVar();
      bounce.assign(ray.reflect(film));
      tight.assign(mix(26, 160, puddle));
      lamps.assign(slant.mul(sheen).mul(isWater.oneMinus()));
      share.assign(lamps.mul(open));
      albedo.mulAssign(mix(1, 0.55, soaked.mul(polished.oneMinus().mul(0.5).add(0.5))));
      normal.assign(mix(normal, vec3(0, 1, 0), puddle).normalize());
    });
  });

  If(isWater.greaterThan(0.001), () => {
    const near = smoothstep(0.1, 0.03, wide).toVar();
    const drops = rings(p, clock, rain.mul(levels.night)).mul(near).mul(0.3);
    const wave = vec3(ripple.g.sub(0.5).mul(mix(0.1, 0.2, rain)).add(drops.x), 1, ripple.b.sub(0.4).mul(mix(0.1, 0.2, rain)).add(drops.y)).normalize().toVar();
    const down = refract(ray, wave, float(1 / 1.33)).toVar();
    // The refracted ray goes on to the floor or to the wall of the basin.
    const { a, b, deep } = POOL;
    const deepAt = (x: F): F => mix(float(deep - 0.75), deep, smoothstep(a.x - 0.5, b.x + 0.8, x));
    const across = max(length(down.xz), 0.02).toVar();
    const way = float(0).toVar();
    for (let i = 0; i < 6; i++) way.addAssign(max(toPool(p.add(down.xz.mul(way))).negate(), 0.01).div(across));
    const toFloor = deepAt(p.x.add(down.x.mul(1.3))).div(max(down.y.negate(), 0.2)).toVar();
    const isFloor = step(toFloor, way).toVar();
    const path = min(way, toFloor).toVar();
    const hit = vec3(p.x, GARDEN_Y, p.y).add(down.mul(path)).toVar();
    const depth = float(GARDEN_Y).sub(hit.y).toVar();
    // Tiles on the wall with a dark band at the water, pale plaster on the floor with a star of tiles.
    const round = atan(hit.z.sub(POOL.middle.z), hit.x.sub(POOL.middle.x)).mul(3.2).toVar();
    const tileAt = mix(vec2(round, depth), hit.xz, isFloor).div(0.05).toVar();
    const joints = max(abs(fract(tileAt.x).sub(0.5)), abs(fract(tileAt.y).sub(0.5)));
    const grid = mix(1, smoothstep(0.5, 0.45, joints).mul(0.25).add(0.75), smoothstep(0.02, 0.006, wide));
    const own = hash2(floor(tileAt)).mul(smoothstep(0.03, 0.01, wide)).toVar();
    const wall = mix(vec3(0.02, 0.24, 0.32).mul(own.mul(0.9).add(0.7)), vec3(0.52, 0.76, 0.76).mul(own.mul(0.2).add(0.86)), smoothstep(0.26, 0.27, depth));
    const s = hit.xz.sub(vec2(28.9, 37.75)).toVar();
    const farStar = length(s).toVar();
    const spin = fract(atan(s.x, s.y).div(Math.PI * 2).add(1.06)).mul(8);
    const tip = mix(0.75, 1.35, step(0.5, fract(floor(spin).mul(0.5))));
    const starry = smoothstep(0.03, -0.03, abs(fract(spin).sub(0.5)).mul(farStar).mul(0.785).sub(tip.sub(farStar).mul(0.24))).mul(step(farStar, tip));
    const ground = mix(vec3(0.62, 0.8, 0.79), vec3(0.03, 0.3, 0.4), starry);
    const stone = mix(wall, ground, isFloor).mul(grid).toVar();
    // Water takes the red first.
    const veil = exp(vec3(0.62, 0.115, 0.085).mul(path.add(depth.mul(0.7))).negate()).toVar();
    const lines = mix(1, net.mul(1.7).add(0.45), smoothstep(0.12, 0.03, wide)).toVar();

    const back = ray.reflect(wave).toVar();
    const slant = float(1).sub(max(dot(ray, wave).negate(), 0)).max(0).pow(5).mul(0.96).add(0.022).toVar();
    // Two lamps in the wall under water.
    const glow = vec3(0.012, 0.05, 0.06).toVar();
    for (const turn of [0.9, 3.7]) {
      const [x, z] = poolLine(turn, -0.05);
      const to = vec3(x, GARDEN_Y - 0.6, z).sub(hit).toVar();
      const d2 = dot(to, to).toVar();
      glow.addAssign(vec3(0.62, 0.95, 0.92).mul(1.9).div(d2.add(1.4)));
      glow.addAssign(vec3(1.6, 2.2, 2.1).mul(exp(d2.mul(-26))));
    }
    // At the rim one pixel holds both: it mirrors for the larger share.
    If(isWater.greaterThan(0.5), () => {
      bounce.assign(back);
      tight.assign(420);
      share.assign(slant.mul(isWater));
      lamps.assign(share.mul(2.2));
    });
    If(levels.night.greaterThan(0.001), () => {
      atNight.assign(stone.mul(glow).mul(lines.mul(0.45).add(0.6)).mul(veil).add(vec3(0.002, 0.03, 0.036)).mul(isWater));
    });
    If(levels.night.lessThan(0.999), () => {
      const sun = SUNLIGHT.mul(TO_CITY_SUN.y).mul(inSun).mul(lines);
      const lit = stone.mul(sun.mul(0.6).add(vec3(0.3, 0.42, 0.5).mul(open))).mul(veil);
      const glint = SUNLIGHT.mul(exp(dot(back, TO_CITY_SUN).sub(1).mul(260))).mul(inSun).mul(3);
      byDay.assign(lit.add(glint).mul(isWater));
    });
    albedo.mulAssign(isWater.oneMinus());
    dim.assign(mix(dim, 1, isWater));
  });
  If(share.greaterThan(1e-4), () => {
    const seen = courtMirror(levels, at, bounce).mul(share).toVar();
    atNight.addAssign(seen.add(lampGlints(at, bounce, tight).mul(lamps)));
    byDay.addAssign(seen);
  });
  albedo.assign(clamp(albedo, 0, 1));
}

/** Samples of the soft noise that `drawGround` needs, taken outside every branch. */
export function groundNoise(clouds: Texture, at: V3, clock: F): { ripple: Node<"vec4">; net: F } {
  const ripple = texture(clouds, at.xz.mul(0.13).add(vec2(clock.mul(0.007), clock.mul(-0.0052)))).toVar();
  // Light that the waves gather on the floor of the pool: bright lines between two slow noises.
  const one = texture(clouds, at.xz.mul(0.16).add(vec2(clock.mul(-0.009), clock.mul(0.0075)))).g;
  const two = texture(clouds, at.xz.mul(0.21).add(vec2(clock.mul(0.008), clock.mul(0.006))).add(0.37)).g;
  const net = smoothstep(0.16, 0, abs(one.sub(two))).pow2().toVar();
  return { ripple, net };
}
