import { BufferAttribute, BufferGeometry, Color, Group, Vector4, type Texture } from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  attribute,
  cameraPosition,
  clamp,
  cos,
  dot,
  exp,
  float,
  Fn,
  fract,
  max,
  mix,
  positionWorld,
  sin,
  smoothstep,
  step,
  texture,
  uniformArray,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Levels } from "../render/levels";
import { GROUPS, LINE, RINGS } from "../show/jets.ts";
import { airTo, SUNLIGHT } from "./city-light";
import { acrossLake, BANK, LAKE, lakeMiddle, shoreAt, WATER_Y } from "./lake-plan.ts";
import { standOf, STREET_Y } from "./layout.ts";
import { random } from "./random.ts";
import { rings } from "./relief";
import { ShapeWriter, type Look, type Point3 } from "./shape-writer";
import { hazeColor, skyLight } from "./sky";
import { TO_MOON } from "./sky-moon";
import { ballGlowAt } from "./sphere";
import { shapeMaterial } from "./strip-material";
import { weatherOf } from "./weather";
import { RIM, axle } from "./wheel-plan.ts";
import { rimColor } from "./wheel";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** What the lake shares with the water over it, which loads after Enter (show/). */
export type Fountains = {
  /** For each group of jets the light of its lamps, linear, and how much of its water is in the air, 0 to 1. */
  readonly lamps: readonly Vector4[];
  /** The same on the graphics card. */
  readonly lamp: (group: F | number) => V4;
  /** The world's soft noise. */
  clouds: Texture | null;
};

const known = new WeakMap<Levels, Fountains>();

export function fountainsOf(levels: Levels): Fountains {
  const there = known.get(levels);
  if (there) return there;
  const lamps = GROUPS.map(() => new Vector4());
  const list = uniformArray<"vec4">(lamps, "vec4");
  const made: Fountains = { lamps, lamp: (group) => list.element(typeof group === "number" ? group : group.toInt()) as unknown as V4, clouds: null };
  known.set(levels, made);
  return made;
}

/** Light of the lamps that the water of the lake sends back up, by the way through it. */
const DEEP = vec3(0.16, 0.72, 0.78);
/** The lake by day: a cool green that holds up against the pale houses behind it. */
const DAY_WATER = vec3(0.075, 0.27, 0.25);

/** The surface: rows of points from the near shore to the far one. `rim` holds the metres to the shore. */
function surface(): BufferGeometry {
  const { x: ox, z: oz } = lakeMiddle();
  const position: number[] = [];
  const rim: number[] = [];
  const index: number[] = [];
  const across = acrossLake(56);
  const down = [0, 0.02, 0.06, 0.16, 0.5, 0.84, 0.94, 0.98, 1];
  across.forEach((x, i) => {
    const { near, far } = shoreAt(x);
    for (const t of down) {
      position.push(ox + x, WATER_Y, oz + near + (far - near) * t);
      rim.push(Math.min((far - near) * Math.min(t, 1 - t), LAKE.half - Math.abs(x)));
    }
    if (i === 0) return;
    for (let k = 1; k < down.length; k++) {
      const [a, b] = [(i - 1) * down.length + k, i * down.length + k];
      index.push(a - 1, a, b, a - 1, b, b - 1);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute("rim", new BufferAttribute(new Float32Array(rim), 1));
  g.setIndex(index);
  return g;
}

/** What the still water shows of the row behind it: soft shapes, because the water is never quite still. */
function rowInWater(levels: Levels, clouds: Texture, at: V3, ray: V3): V3 {
  const [hotel, tower, wheel] = ["lake-hotel", "eiffel", "wheel"].map(standOf);
  const upTo = (z: number): { x: F; y: F; there: F } => {
    const t = float(z).sub(at.z).div(max(ray.z, 0.05)).toVar();
    return { x: at.x.add(ray.x.mul(t)), y: ray.y.mul(t), there: step(0, t) };
  };
  const inside = (d: F, soft: number): F => smoothstep(soft, -soft, d);
  const sky = mix(hazeColor(levels, ray), skyLight(levels, ray), smoothstep(0.1, 0.5, ray.y)).toVar();

  const h = upTo(hotel.z - 4);
  const [hx, hy] = [h.x.sub(hotel.x).toVar(), h.y.toVar()];
  const isHotel = inside(hx.abs().sub(hotel.wide / 2), 2).mul(inside(hy.sub(56), 3));
  // Its lit windows run into each other on the water.
  const rooms = texture(clouds, vec2(hx.mul(0.043), hy.mul(0.017))).g;
  const lit = mix(vec3(0.15, 0.105, 0.062), vec3(0.5, 0.34, 0.17), smoothstep(0.4, 0.8, rooms));
  const wall = mix(vec3(0.62, 0.56, 0.44), lit, levels.night);
  const color = mix(sky, wall, isHotel).toVar();

  const t = upTo(tower.z);
  const narrow = t.y.div(tower.high).oneMinus().max(0);
  const isTower = inside(t.x.sub(tower.x).abs().sub(narrow.pow(2.4).mul(tower.wide / 2).add(1.2)), 1.2).mul(inside(t.y.sub(tower.high), 2)).mul(t.there);
  color.assign(mix(color, mix(vec3(0.3, 0.24, 0.19), vec3(0.85, 0.55, 0.26), levels.night), isTower.mul(rooms).mul(0.7)));

  const w = upTo(wheel.z);
  const [ax, ay] = axle();
  const from = vec2(w.x.sub(ax), w.y.sub(ay - WATER_Y)).toVar();
  const isWheel = inside(from.length().sub(RIM).abs().sub(1.1), 1.1).mul(w.there);
  return mix(color, mix(vec3(0.75, 0.78, 0.82), rimColor(levels, from.y.atan(from.x)), levels.night), isWheel.mul(0.8));
}

/** Metres between two lamps under the water. */
const LAMP_GAP = 2.3;

/** From a place on the lake: metres to the nozzles of a group, the way away from them, and metres to the next lamp. */
function toGroup(group: (typeof GROUPS)[number], p: V2): { far: F; way: V2; aside: F } {
  const between = (along: F, gap: number): F => fract(along.div(gap)).sub(0.5).mul(gap);
  if (group === "line") {
    const x = clamp(p.x, -LINE.half, LINE.half).toVar();
    const off = p.sub(vec2(x, x.div(LINE.half).pow2().mul(LINE.bend).add(LINE.z))).toVar();
    // Across the curve, which lies aslant at its ends.
    const slope = x.mul((2 * LINE.bend) / LINE.half ** 2);
    const far = off.length().div(slope.pow2().add(1).sqrt()).toVar();
    return { far, way: off.div(off.length().add(0.01)), aside: between(x, LAMP_GAP) };
  }
  const { x, z, r } = RINGS[group];
  const off = p.sub(vec2(x, z)).toVar();
  const long = off.length().add(0.01).toVar();
  const out = long.sub(r).toVar();
  const round = Math.PI * 2 * r;
  return { far: out.abs(), way: off.div(long).mul(out.sign()), aside: between(off.y.atan(off.x).mul(r), round / Math.round(round / LAMP_GAP)) };
}

function lakeMaterial(levels: Levels, clouds: Texture): MeshBasicNodeMaterial {
  const { clock, rain, closed } = weatherOf(levels);
  const { night } = levels;
  const { lamp } = fountainsOf(levels);
  const { x, z } = lakeMiddle();
  const m = new MeshBasicNodeMaterial();
  m.name = "Lake";
  m.fragmentNode = Fn(() => {
    const at = positionWorld.toVar();
    const away = at.sub(cameraPosition).toVar();
    const distance = away.length().toVar();
    const ray = away.div(distance).toVar();
    const p = at.xz.sub(vec2(x, z)).toVar();

    // Two sheets of small waves that slide over each other.
    const sheet = (size: number, dx: number, dz: number): V4 => texture(clouds, at.xz.mul(size).add(vec2(dx, dz).mul(clock))) as unknown as V4;
    const a = sheet(0.031, 0.006, -0.011).toVar();
    const b = sheet(0.083, -0.013, 0.009).toVar();
    const c = sheet(0.21, 0.021, 0.017).toVar();
    const slope = vec2(a.r.sub(b.g), a.g.sub(b.b.add(0.12))).mul(0.055).add(vec2(c.g.sub(0.5), c.r.sub(0.5)).mul(0.05)).toVar();

    // Each group lights the water round its nozzles, throws rings and leaves foam where its water lands.
    const pool = vec3(0).toVar();
    const foam = float(0).toVar();
    const foamLight = vec3(0).toVar();
    GROUPS.forEach((group, i) => {
      const own = lamp(i).toVar();
      const { far, way, aside } = toGroup(group, p);
      const d = far.toVar();
      const light = exp(d.mul(d).add(aside.mul(aside)).mul(-2.6)).mul(1.7).add(exp(d.mul(d).mul(-0.9)).mul(0.3)).toVar();
      const spread = exp(d.mul(-0.42)).mul(0.24).add(exp(d.mul(-0.1)).mul(0.05)).toVar();
      pool.addAssign(own.rgb.mul(light).add(own.rgb.mul(DEEP).mul(spread)));
      const busy = own.w.mul(exp(d.mul(-0.13))).toVar();
      const wave = sin(d.mul(2.1).sub(clock.mul(5.2)).add(a.g.mul(9))).add(sin(d.mul(3.7).sub(clock.mul(7.1)).add(b.g.mul(7))).mul(0.6));
      slope.addAssign(way.mul(wave.mul(busy).mul(0.045)));
      const lands = own.w.mul(exp(d.sub(3).max(0).mul(-0.24))).toVar();
      foam.addAssign(lands);
      foamLight.addAssign(own.rgb.mul(lands));
    });

    const drops = rings(at.xz.mul(0.11), clock, rain).mul(rain).mul(night).mul(exp(distance.mul(-0.007)));
    slope.addAssign(drops.mul(0.1));
    // Far away one pixel covers many waves, so they only blur the picture.
    const seen = exp(distance.mul(-0.0035));
    const n = vec3(slope.x.mul(seen).negate(), 1, slope.y.mul(seen).negate()).normalize().toVar();
    const facing = max(dot(ray.negate(), n), 0.02).toVar();
    const bounce = ray.add(n.mul(facing.mul(2))).toVar();
    bounce.y.assign(bounce.y.abs().add(0.01));
    const mirror = rowInWater(levels, clouds, at, bounce.normalize()).toVar();
    const fresnel = facing.oneMinus().max(0).pow(4).mul(0.9).add(0.1).toVar();

    const wisps = texture(clouds, at.xz.mul(vec2(0.13, 0.17)).add(vec2(clock.mul(0.012), clock.mul(-0.017)))).toVar();
    const patches = smoothstep(0.36, 0.86, wisps.g.mul(0.62).add(wisps.a.mul(0.18)).add(clamp(foam, 0, 1).mul(0.42))).mul(clamp(foam, 0, 1)).toVar();

    const moon = max(dot(bounce.normalize(), TO_MOON), 0).toVar();
    const glint = moon.pow(1400).mul(4).add(moon.pow(90).mul(0.1)).mul(closed.oneMinus());
    const depths = vec3(0.004, 0.009, 0.013);
    // The great ball stands too far aside for a mirror image. Its light only colours the broken surface.
    const fromBall = ballGlowAt(levels, at, vec3(0, 1, 0)).mul(a.r.mul(0.5).add(0.05));
    const dark = depths
      .add(fromBall)
      .add(mirror.mul(fresnel).mul(1.15))
      .add(pool.mul(b.g.mul(0.5).add(0.72)))
      .add(foamLight.mul(patches).mul(0.3))
      .add(vec3(0.8, 0.88, 1).mul(glint).mul(0.5));

    const sun = max(dot(bounce.normalize(), vec3(0.35, 0.62, 0.7)), 0).pow(140);
    const shallow = DAY_WATER.mul(a.r.mul(0.35).add(0.85)).mul(1.35);
    const day = mix(shallow, mirror, fresnel.mul(0.85).add(0.04))
      .add(SUNLIGHT.mul(sun).mul(0.22))
      .add(vec3(0.78, 0.84, 0.86).mul(patches).mul(0.75))
      .add(pool.mul(0.12));

    // The bank darkens the water at its foot.
    const rim = smoothstep(0, 1.6, attribute<"float">("rim", "float")).mul(0.55).add(0.45);
    const { haze, fog, glare } = airTo(levels, ray, distance, float(0), float(0.5));
    return vec4(mix(mix(day, dark, night).mul(rim), haze, fog).mul(glare), 1);
  })();
  return m;
}

const color = (hex: string): Color => new Color(hex);
const glowing = (hex: string, power: number): Color => new Color(hex).multiplyScalar(power);

/** The bank round the water: a walk with a stone rail and round lamps, and trees before the hotel. */
function shore(): BufferGeometry {
  const { x: ox, z: oz } = lakeMiddle();
  const out = new ShapeWriter();
  const rnd = random(87);
  const top = WATER_Y + BANK.high;
  const paving: Look = { color: color("#b7a78c"), wash: 0.17 };
  const stone: Look = { color: color("#dccdb0"), wash: 0.42 };
  const post: Look = { color: color("#4a453c") };
  const lamp: Look = { color: color("#f2ead8"), glow: glowing("#ffdca6", 1.2) };
  const leaves: readonly Look[] = ["#4e6136", "#5b6e3c", "#43562f"].map((hex) => ({ color: color(hex), glow: glowing(hex, 0.16), wash: 0.2 }));
  const trunk: Look = { color: color("#6d5a45"), wash: 0.3 };

  /** The shore as one closed line, counter-clockwise from above, `more` metres outside the water. */
  const line = (side: "near" | "far", more: { side: number; z: number }): Point3[] =>
    acrossLake(56).map((x) => {
      const { near, far } = shoreAt(x);
      return [ox + x * (1 + more.side / LAKE.half), top, oz + (side === "near" ? near - more.z : far + more.z)];
    });
  for (const side of ["near", "far"] as const) {
    const inner = line(side, { side: 0, z: 0 });
    const outer = line(side, { side: BANK.side, z: side === "near" ? BANK.front : BANK.back });
    const down = (p: Point3, y: number): Point3 => [p[0], y, p[2]];
    for (let i = 1; i < inner.length; i++) {
      const [a, b, c, d] = [inner[i - 1], inner[i], outer[i], outer[i - 1]];
      const near = side === "near";
      out.face(near ? [a, b, c, d] : [d, c, b, a], paving);
      out.face(near ? [a, down(a, WATER_Y - 0.5), down(b, WATER_Y - 0.5), b] : [b, down(b, WATER_Y - 0.5), down(a, WATER_Y - 0.5), a], stone);
      out.face(near ? [d, c, down(c, STREET_Y), down(d, STREET_Y)] : [c, d, down(d, STREET_Y), down(c, STREET_Y)], paving);
    }
  }

  /** Walks along the water and calls `each` every `step` metres. */
  const along = (side: "near" | "far", off: number, step: number, each: (at: Point3, k: number) => void): void => {
    const points = line(side, { side: off * 0.5, z: off });
    let [left, k] = [0, 0];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
      for (; left < long; left += step) {
        const t = left / long;
        each([a[0] + (b[0] - a[0]) * t, top, a[2] + (b[2] - a[2]) * t], k++);
      }
      left -= long;
    }
  };
  for (const side of ["near", "far"] as const) {
    const rail = line(side, { side: 0.3, z: 0.5 });
    out.tube(rail.map(([x, y, z]): Point3 => [x, y + 0.62, z]), 0.11, stone, 4);
    along(side, 0.5, 1.15, ([x, y, z]) => out.rod([x, y, z], [x, y + 0.6, z], 0.1, stone, 0.07, 4));
    along(side, 1.1, 9.4, ([x, y, z]) => {
      out.rod([x, y, z], [x, y + 1.9, z], 0.06, post, 0.05, 4);
      // Two pixels wide from the rail, so that they stay calm there.
      out.ball(x, y + 2.2, z, 0.38, lamp, 8, 5);
    });
  }
  along("far", 2.3, 5.6, ([x, y, z], k) => {
    const [dx, tall] = [(rnd() - 0.5) * 1.6, 3.4 + rnd() * 1.8];
    if (k % 3 === 1) {
      out.drum(x + dx, z, y, y + tall * 1.7, 0.95, 0.05, leaves[k % 3], 7, false);
      return;
    }
    out.rod([x + dx, y, z], [x + dx, y + tall * 0.6, z], 0.16, trunk, 0.1, 4);
    for (let i = 0; i < 4; i++)
      out.ball(x + dx + (rnd() - 0.5) * 2, y + tall * (0.62 + rnd() * 0.32), z + (rnd() - 0.5) * 1.2, 0.95 + rnd() * 0.5, leaves[(k + i) % 3], 7, 5);
  });
  return out.geometry();
}

/** The lake and its shore. The water that dances on it comes after Enter. */
export function buildFountains(levels: Levels, clouds: Texture): Group {
  fountainsOf(levels).clouds = clouds;
  const lake = new Mesh(surface(), lakeMaterial(levels, clouds));
  lake.name = "Lake";
  const bank = new Mesh(shore(), shapeMaterial(levels, clouds));
  bank.name = "Shore";
  const group = new Group();
  group.name = "Fountains";
  group.add(lake, bank);
  return group;
}
