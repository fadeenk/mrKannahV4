import type { Texture } from "three";
import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  abs,
  attribute,
  cameraPosition,
  dFdx,
  dFdy,
  dot,
  exp,
  float,
  floor,
  Fn,
  fract,
  If,
  max,
  min,
  mix,
  positionLocal,
  positionWorld,
  sin,
  smoothstep,
  step,
  texture,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Levels } from "../render/levels";
import { lampOn, moonOn } from "./balcony-light";
import { branch } from "./branches";
import { airTo, SUNLIGHT } from "./city-light";
import { STREET_Y } from "./layout.ts";
import { farBlocks, frontShare, inHoles, mosaic, mural } from "./motel-breeze";
import { drawGround, groundNoise } from "./motel-ground";
import { DOOR_LINES, headlightOn, linesOn, NEON_LINES, shinesOn } from "./motel-light";
import { lobbyBehind, paneOf } from "./motel-rooms";
import { GLOW, MOTEL_DRAWS, OPEN, PART, UNIT, type Part } from "./motel-writer.ts";
import { dayOn, nightOn, reachOf, TO_CITY_SUN, type QuarterShade } from "./quarter-light";
import { covered, hash2 } from "./rooms";
import { skyLight } from "./sky";
import { TO_MOON } from "./sky-moon";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

const WARM = vec3(1, 0.7, 0.42);
/** Behind the breeze blocks of the stairs. */
const STAIR_GLOW = vec3(1, 0.72, 0.4);
/** Radius of a neon tube, and the radius that it needs at each metre from the eye to stay calm. */
const TUBE = { thin: 0.024, grows: 0.00095 } as const;

/** 1 while a detail that repeats every `size` metres is larger than some pixels. */
const clear = (size: number, wide: F): F => smoothstep(0.42, 0.17, wide.div(size));

/** What a wall answers: its colour, how its relief leans along the wall and up, and the shade in its joints. */
type Relief = { color: V3; lean: V2; dim: F };

/** Painted blocks of concrete in a running bond. */
function blocks(p: V2, wide: F, tone: V3, stain: Node<"vec4">): Relief {
  const [w, h] = [0.4, 0.2];
  const row = floor(p.y.div(h)).toVar();
  const q = vec2(p.x.div(w).add(row.mul(0.5)), p.y.div(h)).toVar();
  const f = fract(q).sub(0.5).mul(vec2(w, h)).toVar();
  const toEdge = vec2(w / 2, h / 2).sub(abs(f)).toVar();
  const near = clear(h, wide).toVar();
  const joint = max(smoothstep(wide.mul(0.6).add(0.009), 0.004, toEdge.x), smoothstep(wide.mul(0.6).add(0.009), 0.004, toEdge.y)).mul(near).toVar();
  const own = hash2(floor(q)).toVar();
  const grain = hash2(floor(p.mul(330))).sub(0.5).mul(smoothstep(0.006, 0.002, wide)).toVar();
  // The paint rounds the edges of the blocks.
  const roll = (d: F, side: F): F => smoothstep(0.022, 0.006, d).mul(step(0.003, d)).mul(side.sign()).mul(near).mul(0.55);
  return {
    color: tone.mul(own.sub(0.5).mul(0.085).mul(near).add(0.965)).mul(stain.g.mul(0.1).add(0.95)).mul(grain.mul(0.11).add(1)),
    lean: vec2(roll(toEdge.x, f.x), roll(toEdge.y, f.y)).add(vec2(fract(own.mul(31)), fract(own.mul(73))).sub(0.5).mul(0.035).mul(near)).add(grain.mul(0.22)),
    dim: mix(0.985, 0.74, joint),
  };
}

/** Courses of split stone in five heights that repeat, laid dry. */
function stones(p: V2, wide: F, tone: V3, stain: Node<"vec4">): Relief {
  const heights = [0.09, 0.15, 0.11, 0.17, 0.12] as const;
  const high = heights.reduce((a, b) => a + b, 0);
  const lap = floor(p.y.div(high)).toVar();
  const y = p.y.sub(lap.mul(high)).toVar();
  const [low, tall, row] = [float(0).toVar(), float(heights[0]).toVar(), float(0).toVar()];
  heights.slice(1).reduce((from, next, k) => {
    const isOver = step(from, y).toVar();
    low.assign(mix(low, from, isOver));
    tall.assign(mix(tall, next, isOver));
    row.assign(mix(row, k + 1, isOver));
    return from + next;
  }, heights[0] as number);
  const id = lap.mul(5).add(row).toVar();
  const long = hash2(vec2(id, 11)).mul(0.24).add(0.24).toVar();
  const u = p.x.div(long).add(hash2(vec2(id, 5)).mul(7)).toVar();
  const own = hash2(vec2(floor(u), id)).toVar();
  const other = fract(own.mul(41.7)).toVar();
  const f = fract(u).toVar();
  const toEdge = min(min(f, f.oneMinus()).mul(long), min(y.sub(low), low.add(tall).sub(y))).toVar();
  const near = clear(0.14, wide).toVar();
  const rough = stain.g.sub(0.5).add(stain.a.sub(0.5).mul(0.8)).toVar();
  const gap = smoothstep(wide.mul(0.6).add(0.014), 0.002, toEdge.add(rough.mul(0.006))).toVar();
  const kind = mix(mix(vec3(0.95, 0.94, 0.9), vec3(1.25, 0.94, 0.7), step(0.3, own)), mix(vec3(0.68, 0.66, 0.66), vec3(1.3, 1.16, 0.88), step(0.84, own)), step(0.64, own));
  return {
    color: tone.mul(mix(vec3(1.0, 0.92, 0.82), kind.mul(other.mul(0.4).add(0.76)), near)).mul(rough.mul(0.6).add(1)),
    lean: vec2(other.sub(0.5), fract(own.mul(17.3)).sub(0.5)).mul(0.6).add(rough.mul(0.5)).mul(near),
    // Some stones stand farther out than others, and each one shades the joint below it.
    dim: mix(0.84, mix(fract(own.mul(9.1)).mul(0.2).add(0.86), 0.22, gap), near),
  };
}

/** Chips of stone in cement, with thin strips of brass. */
function chips(p: V2, wide: F, tone: V3): V3 {
  const near = smoothstep(0.014, 0.004, wide).toVar();
  const layer = (size: number, shift: number): Node<"vec2"> => {
    const q = p.mul(size).add(shift).toVar();
    const own = hash2(floor(q)).toVar();
    const off = fract(q).sub(0.5).sub(vec2(own.sub(0.5), fract(own.mul(31)).sub(0.5)).mul(0.4));
    const turned = max(abs(off.x.add(off.y.mul(fract(own.mul(7))))), abs(off.y.sub(off.x.mul(0.4))));
    return vec2(step(turned, fract(own.mul(13)).mul(0.22).add(0.16)), fract(own.mul(57)));
  };
  const [large, small] = [layer(62, 0).toVar(), layer(135, 3.7).toVar()];
  const colorOf = (pick: F): V3 => mix(mix(vec3(0.78, 0.74, 0.66), vec3(0.42, 0.33, 0.25), step(0.45, pick)), mix(vec3(0.1, 0.36, 0.36), vec3(0.62, 0.26, 0.15), step(0.9, pick)), step(0.8, pick));
  const color = mix(mix(tone, colorOf(small.y), small.x.mul(0.8)), colorOf(large.y), large.x).toVar();
  const strip = abs(fract(p.div(1.2)).sub(0.5)).mul(1.2).toVar();
  const brass = smoothstep(wide.mul(0.6).add(0.004), 0.002, float(0.6).sub(max(strip.x, strip.y))).mul(smoothstep(0.03, 0.01, wide));
  return mix(mix(tone.mul(0.97), color, near), vec3(0.6, 0.42, 0.16), brass);
}

/** A flush door of its time: small panes that glow at night, a plate behind the knob and one at the foot. `q` in metres. */
function doorLook(q: V2, wide: F, style: F, tone: V3): { color: V3; glass: F; metal: F; dim: F } {
  const soft = wide.mul(0.6).add(0.0015).toVar();
  const inside = (d: F): F => smoothstep(soft, soft.negate(), d);
  const box = (x: F | number, y: number, halfX: number, halfY: number): F => max(abs(q.x.sub(x)).sub(halfX), abs(q.y.sub(y)).sub(halfY));
  const is = (k: number): F => step(abs(style.sub(k)), 0.5);
  const three = min(min(box(0.25, 1.78, 0.085, 0.085), box(0.46, 1.57, 0.085, 0.085)), box(0.67, 1.36, 0.085, 0.085));
  const porthole = vec2(q.x.sub(0.46), q.y.sub(1.58)).length().sub(0.17);
  const slit = min(box(0.7, 1.45, 0.05, 0.42), box(0.55, 1.45, 0.018, 0.42));
  const diamond = (y: number): F => abs(q.x.sub(0.46)).add(abs(q.y.sub(y))).sub(0.13).mul(0.707);
  const diamonds = min(min(diamond(1.8), diamond(1.5)), diamond(1.2));
  const hole = mix(mix(three, porthole, is(1)), mix(slit, diamonds, is(3)), step(1.5, style)).toVar();
  const glass = inside(hole).toVar();
  const rim = inside(abs(hole.sub(0.012)).sub(0.012)).mul(glass.oneMinus()).toVar();
  // The plate behind the knob is a star.
  const k = q.sub(vec2(0.09, 1.0)).toVar();
  const plate = inside(max(abs(k.x).add(abs(k.y)).sub(0.085), max(abs(k.x), abs(k.y)).sub(0.06)));
  const kick = inside(box(0.46, 0.13, 0.4, 0.085));
  const metal = max(max(rim, plate), kick).toVar();
  // Air between the door and its frame, and boards in the wood that show from very near.
  const gap = smoothstep(0.012, 0.002, min(min(q.x, float(0.92).sub(q.x)), float(2.12).sub(q.y)));
  const wood = sin(q.x.mul(410).add(sin(q.y.mul(3.1)).mul(2.2))).mul(0.018).mul(smoothstep(0.004, 0.0012, wide)).add(1);
  return { color: mix(tone.mul(wood), vec3(0.62, 0.6, 0.55), metal), glass, metal, dim: mix(1, 0.35, gap) };
}

/** Pictures of the motel: the words on its signs, white on black. */
export type MotelPictures = { labels: Texture };

/** The material of what is solid at the motel and has one of these `parts`. */
function solidMaterial(levels: Levels, shade: QuarterShade, { labels }: MotelPictures, parts: readonly Part[]): MeshBasicNodeMaterial {
  const { clouds } = shade;
  const weather = weatherOf(levels);
  const { clock, wet } = weather;
  const { night } = levels;

  const m = new MeshBasicNodeMaterial();
  m.name = "Motel";
  // The holes of the walls that stand alone become shares of a pixel.
  m.alphaToCoverage = parts.includes(PART.breeze);
  /** Glass and holes have a light of their own; only walls and what hangs on them mirror the sky here. */
  const mirrors = parts.includes(PART.plain);
  const takesLight = mirrors || parts.includes(PART.ground);
  /** 1 on a part of this kind. */
  const on = (part: Part, kind: F): F => (parts.includes(part) ? step(abs(kind.sub(part)), 0.5) : float(0));
  const infoOf = attribute<"vec4">("info", "vec4");
  const normalOf = attribute<"vec4">("normal", "vec4");
  const cellOf = attribute<"vec2">("cell", "vec2");
  const isNeon = on(PART.lamp, infoOf.x.mul(255)).mul(step(0.5, infoOf.z.mul(255)));
  // Neon gets wider with the distance, and paler by as much, so that it never breaks into dots.
  const grown = max(positionLocal.sub(cameraPosition).length().mul(TUBE.grows).sub(TUBE.thin), 0).mul(isNeon);
  m.positionNode = positionLocal.add(normalOf.xyz.mul(grown));
  const pale = varying(float(TUBE.thin).div(grown.add(TUBE.thin)));

  const flat = <T extends "vec3" | "vec4">(node: Node<T>): Node<T> => (varying(node) as unknown as { setInterpolation(kind: string): Node<T> }).setInterpolation("flat");
  const info4 = flat(infoOf);
  const tone4 = flat(attribute<"vec4">("tone", "vec4"));
  const lamp4 = flat(attribute<"vec4">("light", "vec4"));
  const room4 = attribute<"vec4">("room", "vec4");

  m.fragmentNode = Fn(() => {
    const info = info4.mul(255).add(0.5).floor().toVar();
    const kind = info.x.toVar();
    const seed = info4.y.toVar();
    const use = info.z.toVar();
    const code = info.w.toVar();
    const tone = tone4.rgb.mul(tone4.rgb).toVar();
    const gloss = tone4.a.toVar();
    const n = normalOf.xyz.normalize().toVar();
    const p = cellOf.toVar();
    const room = room4.xyz.mul(UNIT.metres).toVar();
    const at = positionWorld.toVar();
    const away = at.sub(cameraPosition).toVar();
    const distance = away.length().toVar();
    const ray = away.div(distance).toVar();
    const high = at.y.sub(STREET_Y).max(0).toVar();

    // All slopes are taken here, and all pictures read, before the shader branches.
    const w = max(abs(dFdx(p)).add(abs(dFdy(p))), 1e-5).toVar();
    const wide = max(w.x, w.y).toVar();
    const pixel = max(max(abs(dFdx(at.x)).add(abs(dFdy(at.x))), abs(dFdx(at.z)).add(abs(dFdy(at.z)))), 1e-4).toVar();
    const along = at.x.add(at.z).toVar();
    const isLevel = step(0.7, abs(n.y)).toVar();
    const place = mix(vec2(along, at.y), at.xz, isLevel).toVar();
    const isGround = on(PART.ground, kind).toVar();
    const isLedge = on(PART.ledge, kind);
    // Large stains on walls and ground, a fine grain on split stone.
    const stain = texture(clouds, place.mul(mix(mix(0.21, 1.6, isLedge), 0.16, isGround)).add(seed.mul(7))).toVar();
    const word = texture(labels, p).r.toVar();
    const { ripple, net } = groundNoise(clouds, at, clock);
    const mist = texture(clouds, vec2(along.mul(0.0016).add(clock.mul(0.0012)), at.y.mul(0.0052))).r.toVar();
    const around = reachOf(levels, shade, at, n, high);

    // Under a slab a place sees the strip of sky between its edge and the floor.
    const isPane = on(PART.pane, kind).toVar();
    const isRoofed = step(room.x, OPEN - 4).mul(isPane.oneMinus()).mul(step(high, room.x.add(0.05))).toVar();
    const above = max(room.x.sub(high), 0.02);
    const deep = max(room.y, 0.02);
    const slant = above.div(above.mul(above).add(deep.mul(deep)).sqrt());
    const sheltered = mix(1, slant.mul(0.62).add(0.24), isRoofed).toVar();
    const reach = { ...around, open: around.open.mul(sheltered).toVar() };
    // Things get dark where they meet the floor, and a wall under its ceiling.
    const foot = high.sub(room.z).toVar();
    const corner = mix(0.6, 1, smoothstep(0, 0.2, foot.add(isLevel.mul(9)))).mul(mix(1, mix(0.7, 1, smoothstep(0, 0.35, above)), isRoofed));

    const albedo = tone.toVar();
    const normal = n.toVar();
    const dim = mix(corner, 1, isGround.add(isPane).min(1)).toVar();
    /** What shines by itself or mirrors, at night and by day. */
    const [atNight, byDay] = [vec3(0).toVar(), vec3(0).toVar()];
    const alpha = float(1).toVar();
    const metal = smoothstep(0.58, 0.66, gloss).toVar();
    const side = vec3(n.z, 0, n.x.negate()).toVar();
    const bend = ({ color, lean, dim: joint }: Relief): void => {
      albedo.assign(color);
      dim.mulAssign(joint);
      normal.assign(n.add(side.mul(lean.x)).add(vec3(0, lean.y, 0)).normalize());
    };

    /** Light from many sides at night, on what looks along `v`. */
    const { xyz: lampAt, w: lampWatts } = lamp4;
    const nightAir = (v: V3): V3 =>
      nightOn(levels, reach, at, v, high)
        .add(shinesOn(at, v).mul(mix(1, 0.55, isRoofed)))
        .add(linesOn(NEON_LINES, at, v))
        .add(WARM.mul(lampOn(at, v, lampAt.mul(UNIT.metres).add(vec3(0, STREET_Y, 0)), 1, 0.14)).mul(lampWatts.mul(UNIT.watts)));

    branch(kind, parts, {
      [PART.plain]: () => {
        // Paint and stucco: a fine grain from close by, and runs of dust under the open sky.
        const fine = smoothstep(0.006, 0.0015, pixel);
        const grain = hash2(floor(place.mul(520))).sub(0.5).mul(0.05).mul(fine).mul(metal.oneMinus());
        const dust = stain.g.sub(0.5).mul(0.13).add(stain.b.sub(0.4).mul(0.05)).mul(gloss.oneMinus());
        albedo.mulAssign(dust.add(grain).add(1));
      },
      [PART.brick]: () => bend(blocks(p, wide, tone, stain)),
      [PART.ledge]: () => bend(stones(p, wide, tone, stain)),
      [PART.terrazzo]: () => {
        albedo.assign(chips(p, wide, tone).mul(stain.g.mul(0.12).add(0.93)));
      },
      [PART.roof]: () => {
        // A white coat on sheets, whose seams collect dust, with stains where water stands.
        const seam = covered(p.x.div(1.05), float(0.012), float(0.988), w.x.div(1.05)).mul(covered(p.y.div(4.6), float(0.003), float(0.997), w.y.div(4.6)));
        const stood = smoothstep(0.5, 0.62, stain.r);
        albedo.mulAssign(seam.mul(0.34).add(0.66).mul(mix(1, 0.83, stood)).mul(stain.a.mul(0.16).add(0.9)));
      },
      [PART.grille]: () => {
        const slats = covered(p.y.div(0.027), float(0.34), float(1), w.y.div(0.027));
        const edge = fract(p.y.div(0.027));
        albedo.mulAssign(slats.mul(0.75).add(0.25).mul(mix(1, edge.mul(0.35).add(0.8), clear(0.027, wide))));
      },
      [PART.label]: () => {
        const lit = step(0.5, use);
        // From afar the word is only a paler plate.
        const ink = smoothstep(0.34, 0.6, word).toVar();
        albedo.assign(mix(tone, vec3(0.78, 0.75, 0.66), ink));
        atNight.assign(mix(vec3(1.5, 0.62, 0.12), vec3(2.0, 1.7, 1.2), ink).mul(lit).mul(0.75));
      },
      [PART.mosaic]: () => {
        albedo.assign(mix(mosaic(p, tone, seed, wide), mural(p, wide), step(0.5, code)));
      },
      [PART.door]: () => {
        const look = doorLook(p, wide, code, tone);
        albedo.assign(look.color.mul(look.glass.oneMinus()));
        dim.mulAssign(look.dim);
        metal.assign(look.metal.mul(0.8));
        const lit = step(0.4, seed);
        atNight.assign(vec3(1, 0.62, 0.3).mul(mix(0.05, 0.8, lit)).mul(look.glass));
        byDay.assign(vec3(0.06, 0.065, 0.07).add(skyLight(levels, ray.reflect(n)).mul(0.14)).mul(look.glass));
      },
      [PART.pane]: () => {
        const pane = paneOf({ levels, seed, use, n, uv: p, size: room.xy, ray, distance, day: dayOn(around, n) }).toVar();
        atNight.assign(pane);
        byDay.assign(pane);
      },
      [PART.lobby]: () => {
        If(code.greaterThan(0.5), () => {
          const fold = vec3(0.5, 0.62, 0.58).mul(mix(vec3(0.42, 0.42, 0.42), vec3(1.0, 0.72, 0.46), night)).mul(p.y.mul(0.3).add(0.6));
          atNight.assign(fold.add(skyLight(levels, ray.reflect(n)).mul(0.12)));
          byDay.assign(atNight);
        }).Else(() => {
          atNight.assign(lobbyBehind(levels, at, ray, n, pixel));
          byDay.assign(atNight);
        });
      },
      [PART.lamp]: () => {
        const middle = abs(dot(n, ray)).toVar();
        const isUse = (k: number): F => step(abs(use.sub(k)), 0.5);
        const globe = vec3(2.5, 1.75, 1.05).mul(middle.mul(0.5).add(0.6));
        const gas = mix(mix(vec3(0.25, 2.5, 2.3), vec3(3.2, 0.72, 0.42), isUse(GLOW.coral)), mix(vec3(3.1, 1.95, 0.55), vec3(2.9, 2.5, 1.9), isUse(GLOW.white)), step(2.5, use));
        const neon = gas.mul(middle.pow2().mul(0.9).add(0.55)).mul(pale);
        atNight.assign(mix(globe, neon, step(0.5, use)));
        albedo.mulAssign(mix(0.95, 0.12, night));
        metal.assign(0);
      },
      [PART.ground]: () => {
        drawGround({ levels, clouds, at, ray, wide: pixel, stain, ripple, net, inSun: around.inSun, open: reach.open }, { albedo, normal, dim, atNight, byDay });
        metal.assign(0);
        atNight.addAssign(albedo.mul(linesOn(DOOR_LINES, at, vec3(0, 1, 0))));
      },
      [PART.breeze]: () => {
        // Breeze blocks: their front, the sides of their holes, and what lies behind.
        const front = frontShare(p, wide).toVar();
        const skin = tone.mul(stain.g.mul(0.14).add(stain.a.mul(0.08)).add(0.87)).mul(hash2(floor(place.mul(400))).sub(0.5).mul(0.06).mul(smoothstep(0.005, 0.0015, pixel)).add(1)).toVar();
        const isFree = step(0.5, code).toVar();
        const holes = (air: V3, beam: V3, toward: V3, behind: F): Node<"vec4"> => inHoles(p, ray, n, wide, tone, seed, { air, beam, toward, behind, glow: STAIR_GLOW });
        const cover = float(1).toVar();
        If(night.greaterThan(0.5), () => {
          const air = nightAir(n).toVar();
          const seen = holes(air, moonOn(levels, TO_MOON).mul(reach.inMoon).mul(0.5), TO_MOON, use.div(255).mul(isFree.oneMinus())).toVar();
          atNight.assign(mix(seen.rgb, skin.mul(air), front));
          cover.assign(seen.w);
        }).Else(() => {
          const seen = holes(dayOn({ ...reach, inSun: float(0) }, n), SUNLIGHT.mul(reach.inSun), TO_CITY_SUN, float(0)).toVar();
          atNight.assign(mix(seen.rgb, skin.mul(dayOn(reach, n)), front));
          cover.assign(seen.w);
        });
        byDay.assign(atNight);
        // At a flat angle the traced holes close by themselves; far away the wall is one tone.
        alpha.assign(mix(1, max(front, max(cover, farBlocks(wide))), isFree));
      },
    });

    const color = vec3(0).toVar();
    const bounce = ray.reflect(normal).toVar();
    const flat_ = float(1).sub(max(dot(ray, normal).negate(), 0)).max(0).pow(5).toVar();
    const shiny = mirrors ? gloss.mul(gloss).toVar() : float(0);
    /** What the skin shows of the sky around it. */
    const mirror = vec3(0).toVar();
    // Rain darkens what lies open and makes it shine.
    const soaked = mirrors ? wet.mul(smoothstep(0.2, 0.9, n.y)).mul(isRoofed.oneMinus()).mul(night).toVar() : float(0);
    if (mirrors) {
      If(max(shiny, soaked).greaterThan(0.02), () => {
        const sky = skyLight(levels, bounce).toVar();
        const share = mix(flat_.mul(0.7).add(0.045).mul(shiny), 0.72, metal.mul(step(0.02, shiny)));
        const own = sky.mul(reach.open.mul(0.75).add(0.25)).mul(mix(vec3(1), albedo.mul(1.5), metal)).mul(share).mul(step(0.02, shiny));
        mirror.assign(own.add(sky.mul(flat_.mul(0.8).add(0.05)).mul(soaked)));
      });
    }
    const shown = albedo.mul(metal.mul(-0.55).add(1)).toVar();
    If(night.greaterThan(0.001), () => {
      const light = takesLight ? nightAir(normal).add(headlightOn(levels, at, normal)).mul(dim) : vec3(0);
      color.addAssign(shown.mul(mix(1, 0.7, soaked)).mul(light).add(mirror).add(atNight).mul(night));
    });
    If(night.lessThan(0.999), () => {
      const light = takesLight ? dayOn(reach, normal).mul(dim) : vec3(0);
      const glint = SUNLIGHT.mul(exp(dot(bounce, TO_CITY_SUN).sub(1).mul(mix(40, 380, gloss)))).mul(shiny).mul(reach.inSun).mul(mix(0.5, 1.6, metal));
      color.addAssign(shown.mul(light).add(mirror).add(glint).add(byDay).mul(float(1).sub(night)));
    });

    const { haze, fog, glare } = airTo(levels, ray, distance, high, mist);
    return vec4(mix(color, haze, fog).mul(glare), alpha);
  })();
  return m;
}

/** The materials of everything solid at the motel, one for each of its draws. */
export const motelMaterials = (levels: Levels, shade: QuarterShade, pictures: MotelPictures): MeshBasicNodeMaterial[] =>
  MOTEL_DRAWS.map((parts) => solidMaterial(levels, shade, pictures, parts));
