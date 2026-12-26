import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DataTexture,
  DoubleSide,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  NearestFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RGBAFormat,
} from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  abs,
  acos,
  atan,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  cos,
  dot,
  float,
  Fn,
  fract,
  int,
  ivec2,
  max,
  min,
  mix,
  mod,
  sin,
  smoothstep,
  step,
  textureLoad,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { dragonLightAt } from "../dragon/dragon-light";
import type { Levels } from "../render/levels";
import { airTo, dayGlow, lightAround, streetGlow, SUNLIGHT, type CityShade } from "./city-light";
import { CITY_SUN } from "./city-map.ts";
import { STREET_Y } from "./layout.ts";
import { CRANK, LIMB, PeopleWriter, SOLE } from "./people-models.ts";
import { walkers } from "./people-plan.ts";
import { beforeRoad } from "./road-light";
import { lampLight } from "./streets";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

const TURN = Math.PI * 2;
/** Height of the pavement over the street. */
const CURB = 0.03;
/** Share of a stride for which a foot stands on the ground. */
const STANCE = 0.6;
/** Metres that a bicycle rolls in one turn of its pedals. */
const GEARED = 4.6;
/** A hand that holds nothing, in the table. */
const SWINGS = -9;
/** Rows of the table: the path, the walk, the joints, the hands, and the rest. */
const ROW = { path: 0, walk: 1, frame: 2, hands: 3, more: 4 } as const;
/** What a shadow belongs to. */
const CAST_BY = { person: 0, dog: 1, stroller: 2, bicycle: 3 } as const;

/** Heights and places of both legs, and everything else that the walk decides. */
type Walk = { at: V2; ahead: V2; gone: F; frame: V4; more: V4; seed: F };
type Leg = { thigh: F; shin: F; foot: F; knee: V2; ankle: V2 };

/** Turns (z, y) about the walk's own cross axis: above zero what hangs down swings forward. */
const swung = (z: F, y: F, angle: F): V2 => vec2(z.mul(cos(angle)).sub(y.mul(sin(angle))), z.mul(sin(angle)).add(y.mul(cos(angle))));
/** (z, y) of a limb of this length that hangs at this angle. */
const hanging = (long: F, angle: F): V2 => vec2(sin(angle).mul(long), cos(angle).mul(long).negate());

/** The people on the pavements. The graphics card moves them by the clock alone, so they cost the processor nothing. */
export class People {
  readonly group = new Group();
  private readonly table: DataTexture;

  constructor(
    private readonly levels: Levels,
    private readonly shade: CityShade,
    share: number,
  ) {
    this.group.name = "People";
    const crowd = walkers(share);
    const width = Math.max(1, crowd.length);
    const data = new Float32Array(width * 5 * 4);
    const writer = new PeopleWriter();
    const shadows: number[] = [];
    crowd.forEach(({ outfit, x0, x1, z0, z1, bend, start, speed }, k) => {
      const { frame, holds } = writer.add(outfit);
      const put = (row: number, four: readonly number[]): void => data.set(four, (row * width + k) * 4);
      put(ROW.path, [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0]);
      put(ROW.walk, [start, speed, bend, (k * 0.618) % 1]);
      put(ROW.frame, [frame.hip, frame.thigh, frame.shin, frame.stride]);
      put(ROW.hands, holds.flatMap((hold) => hold ?? [SWINGS, SWINGS]));
      put(ROW.more, [frame.ride ? 1 : 0, frame.shoulder, outfit.umbrella && outfit.with !== "stroller" ? 1 : 0, outfit.tall]);
      shadows.push(k, 0, frame.ride ? CAST_BY.bicycle : CAST_BY.person, 0);
      if (outfit.with === "dog") shadows.push(k, 1.25, CAST_BY.dog, 0);
      if (outfit.with === "stroller") shadows.push(k, 0.82, CAST_BY.stroller, 0);
    });
    this.table = new DataTexture(data, width, 5, RGBAFormat, FloatType);
    this.table.name = "people";
    this.table.minFilter = this.table.magFilter = NearestFilter;
    this.table.needsUpdate = true;

    const { place, facing, tone, bone, pivot, index } = writer.out;
    const bodies = new BufferGeometry();
    bodies.setAttribute("position", new BufferAttribute(new Float32Array(place.length * 0.75), 3));
    bodies.setAttribute("place", new BufferAttribute(new Float32Array(place), 4));
    bodies.setAttribute("facing", new BufferAttribute(new Float32Array(facing), 4));
    bodies.setAttribute("tone", new BufferAttribute(new Uint8Array(tone), 4, true));
    bodies.setAttribute("bone", new BufferAttribute(new Float32Array(bone), 4));
    bodies.setAttribute("turn", new BufferAttribute(new Float32Array(pivot), 3));
    bodies.setIndex(index);

    const flat = new InstancedBufferGeometry();
    flat.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    flat.setAttribute("casts", new InstancedBufferAttribute(new Float32Array(shadows), 4));
    flat.instanceCount = shadows.length / 4;
    for (const [name, geometry, material, order] of [
      ["Shadows of people", flat, this.shadows(), 1],
      ["People", bodies, this.bodies(), 2],
    ] as const) {
      material.name = name;
      const mesh = new Mesh(geometry, material);
      mesh.name = name;
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this.group.add(mesh);
    }
  }

  private row(person: F, row: number): V4 {
    return textureLoad(this.table, ivec2(int(person.add(0.5)), int(row))).toVar() as unknown as V4;
  }

  /** Where someone is now, or what goes `before` him on the same path. pathAt() in people-plan.ts does the same sum. */
  private walk(person: F, before: F): Walk {
    const middle = this.row(person, ROW.path);
    const walk = this.row(person, ROW.walk);
    const r = walk.z;
    const [wide, deep] = [middle.z.sub(r.mul(2)), middle.w.sub(r.mul(2))];
    const arc = r.mul(Math.PI / 2);
    const half = wide.add(deep).add(arc.mul(2)).toVar();
    const gone = walk.x.add(walk.y.mul(weatherOf(this.levels).clock)).toVar();
    // Two sides and two corners, and then the same again from the other end.
    const s = mod(gone.add(before), half.mul(2)).toVar();
    const back = step(half, s).toVar();
    const u = s.sub(back.mul(half)).toVar();
    const quarter = (from: F): F => clamp(u.sub(from).div(r), 0, Math.PI / 2);
    const angle = quarter(wide).add(quarter(wide.add(arc).add(deep))).toVar();
    const corner = vec2(min(u, wide).sub(wide.mul(0.5)), clamp(u.sub(wide).sub(arc), 0, deep).sub(deep.mul(0.5)));
    const flip = float(1).sub(back.mul(2)).toVar();
    const at = middle.xy.add(corner.add(vec2(sin(angle), cos(angle).negate()).mul(r)).mul(flip)).toVar();
    return { at, ahead: vec2(cos(angle), sin(angle)).mul(flip).toVar(), gone, frame: this.row(person, ROW.frame), more: this.row(person, ROW.more), seed: walk.w };
  }

  /** How far the whole body is under its full height, because the legs open and close. */
  private sunk({ gone, frame, more }: Walk): F {
    return cos(gone.div(frame.w).mul(TURN * 2)).mul(0.011).add(0.021).mul(more.w).mul(float(1).sub(more.x));
  }

  /** One leg: a foot that stands on the ground stays where it is, and the knee follows from that. */
  private leg(walk: Walk, isRight: number): Leg {
    const { gone, frame, more } = walk;
    const [ride, tall] = [more.x, more.w];
    const [thigh, shin, stride] = [frame.y, frame.z, frame.w];
    const t = fract(gone.div(mix(stride, float(GEARED), ride)).add(isRight * 0.5)).toVar();
    const stood = t.div(STANCE).min(1);
    const flown = t.sub(STANCE).div(1 - STANCE).max(0).toVar();
    // The heel leaves the ground first and the toes last; the heel comes down first.
    const tiptoe = smoothstep(0.32, STANCE, t).mul(float(1).sub(smoothstep(0.62, 0.86, t))).mul(0.9).toVar();
    const heel = smoothstep(0.8, 0.97, t).add(float(1).sub(smoothstep(0, 0.1, t))).mul(0.3).toVar();
    const z = mix(mix(0.3, -0.3, stood), smoothstep(0, 1, flown).mul(0.6).sub(0.3), step(STANCE, t)).mul(stride);
    const lift = sin(flown.mul(Math.PI)).mul(0.035).add(sin(tiptoe).mul(0.085)).add(sin(heel).mul(0.036)).add(SOLE);
    const stepping = vec2(z.add(float(1).sub(cos(tiptoe)).mul(tall).mul(0.09)), lift.mul(tall));
    const pedal = t.mul(TURN);
    const pedalling = vec2(sin(pedal).mul(frame.x).mul(CRANK.r).add(CRANK.z - 0.07), cos(pedal).mul(CRANK.r).add(CRANK.high).mul(frame.x).add(tall.mul(SOLE + 0.012)));
    const target = mix(stepping, pedalling, ride).toVar();

    const hip = frame.x.sub(this.sunk(walk));
    const down = hip.sub(target.y).toVar();
    const reach = clamp(vec2(target.x, down).length(), thigh.mul(0.5), thigh.add(shin).mul(0.998)).toVar();
    const lean = atan(target.x.div(max(down, 0.05))).toVar();
    const inner = (one: F, other: F): F => acos(clamp(one.mul(one).add(reach.mul(reach)).sub(other.mul(other)).div(one.mul(reach).mul(2)), -1, 1));
    const upper = lean.add(inner(thigh, shin)).toVar();
    const lower = lean.sub(inner(shin, thigh)).toVar();
    const knee = vec2(0, hip).add(hanging(thigh, upper)).toVar();
    return { thigh: upper, shin: lower, foot: mix(heel.sub(tiptoe), float(-0.12), ride), knee, ankle: knee.add(hanging(shin, lower)).toVar() };
  }

  private bodies(): MeshBasicNodeMaterial {
    const { levels } = this;
    const { night } = levels;
    const weather = weatherOf(levels);
    const m = new MeshBasicNodeMaterial();
    m.side = DoubleSide;
    /** Colour and thinness of the cloth; normal and the light that reaches it. */
    const cloth = varying(vec4(0));
    const facing = varying(vec4(0));
    /** Sun, open sky, metres over the street, and how much of the air is haze. */
    const around = varying(vec4(0));
    const lamps = varying(vec3(0));
    const haze = varying(vec4(0));
    const seen = varying(vec3(0));
    m.vertexNode = Fn(() => {
      const place: V4 = attribute<"vec4">("place", "vec4");
      const normal: V4 = attribute<"vec4">("facing", "vec4");
      const tone: V4 = attribute<"vec4">("tone", "vec4");
      const bone: V4 = attribute<"vec4">("bone", "vec4");
      const pivot: V3 = attribute<"vec3">("turn", "vec3");
      const person = bone.x;
      const is = (limb: number): F => step(abs(bone.y.sub(limb)), 0.4).toVar();
      const walk = this.walk(person, place.w);
      const { at, ahead, gone, frame, more, seed } = walk;
      const [left, right] = [this.leg(walk, 0), this.leg(walk, 1)];
      const sunk = this.sunk(walk).toVar();
      const p = place.xyz.toVar();
      const n = normal.xyz.toVar();
      const bend = bone.z;
      const tilt = float(0).toVar();
      const beat = fract(gone.div(frame.w)).toVar();

      const [onLeft, onRight] = [is(LIMB.legLeft), is(LIMB.legRight)];
      const onLeg = onLeft.add(onRight).toVar();
      const pickLeg = (key: "thigh" | "shin" | "foot"): F => mix(left[key], right[key], onRight).toVar();
      const [thigh, shin, foot] = [pickLeg("thigh"), pickLeg("shin"), pickLeg("foot")];
      const knee = mix(left.knee, right.knee, onRight);
      const ankle = mix(left.ankle, right.ankle, onRight);
      const [upTo, downTo] = [bend.min(1).toVar(), bend.sub(1).max(0).toVar()];
      const kneeY = frame.x.sub(frame.y);
      const inThigh = vec2(0, frame.x.sub(sunk)).add(swung(p.z, p.y.sub(frame.x), thigh));
      const inShin = knee.add(swung(p.z, p.y.sub(kneeY), shin));
      const inFoot = ankle.add(swung(p.z, p.y.sub(kneeY.sub(frame.z)), foot));
      const legged = mix(mix(inThigh, inShin, upTo), inFoot, downTo).toVar();
      const legTilt = mix(mix(thigh, shin, upTo), foot, downTo);

      // An arm swings against the leg of its own side, unless its hand holds something.
      const onArm = is(LIMB.armLeft).add(is(LIMB.armRight)).toVar();
      const isRight = is(LIMB.armRight);
      const hands = this.row(person, ROW.hands);
      const hold = mix(hands.xy, hands.zw, isRight).toVar();
      const holds = step(-1, hold.x).toVar();
      const sway = cos(beat.add(isRight.mul(0.5)).mul(TURN)).negate().toVar();
      const open = smoothstep(0, 0.12, weather.rain.mul(night).sub(seed.mul(0.3)).sub(0.05)).mul(more.z).toVar();
      const upperArm = mix(sway.mul(0.4).add(0.06), hold.x, holds).toVar();
      const foreArm = mix(upperArm.add(sway.mul(0.14)).add(0.34), hold.y, holds).toVar();
      const carries = open.mul(isRight);
      upperArm.assign(mix(upperArm, float(0.5), carries));
      foreArm.assign(mix(foreArm, float(1.95), carries));
      const longArm = more.w.mul(ARM).toVar();
      const inUpper = swung(p.z.sub(pivot.y), p.y.sub(pivot.x), upperArm);
      const inFore = hanging(longArm, upperArm).add(swung(p.z.sub(pivot.y), p.y.sub(pivot.x).add(longArm), foreArm));
      const armed = vec2(pivot.y, pivot.x.sub(sunk)).add(mix(inUpper, inFore, upTo)).toVar();

      // Wheels roll as far as they go, and the paws of a dog swing in pairs.
      const [onWheel, onPaw] = [is(LIMB.wheel), is(LIMB.paw)];
      const rolled = gone.div(max(pivot.z, 0.05)).negate();
      const paw = sin(gone.div(0.62).add(pivot.z).mul(TURN)).mul(0.5);
      const spun = vec2(pivot.y, pivot.x).add(swung(p.z.sub(pivot.y), p.y.sub(pivot.x), mix(rolled, paw, onPaw)));

      // A skirt gives way to the knees under it.
      const onSkirt = is(LIMB.skirt);
      const [front, rear] = [max(left.knee.x, right.knee.x), min(left.knee.x, right.knee.x)];
      const pushed = mix(rear, front, smoothstep(-0.12, 0.12, p.z)).mul(bend).mul(0.95).mul(onSkirt);

      const onUmbrella = is(LIMB.umbrella);
      const isStill = is(LIMB.still).add(onWheel).add(onPaw);
      const plain = vec2(p.z.add(pushed), p.y.sub(sunk.mul(float(1).sub(isStill))));
      const zy = mix(mix(mix(plain, legged, onLeg), armed, onArm), spun, onWheel.add(onPaw)).toVar();
      tilt.assign(legTilt.mul(onLeg).add(mix(upperArm, foreArm, upTo).mul(onArm)).add(mix(rolled, paw, onPaw).mul(onWheel.add(onPaw))));
      p.assign(vec3(p.x, zy.y, zy.x));
      // Folded, the umbrella hides in the coat.
      p.assign(mix(p, mix(vec3(0, frame.x.add(0.1), 0), p, open), onUmbrella));
      const turnedN = swung(n.z, n.y, tilt).toVar();
      n.assign(vec3(n.x, turnedN.y, turnedN.x));

      const along = (v: V3): V3 => vec3(v.x.mul(ahead.y).add(v.z.mul(ahead.x)), v.y, v.z.mul(ahead.y).sub(v.x.mul(ahead.x)));
      n.assign(along(n));
      const world = vec3(at.x, STREET_Y + CURB, at.y).add(along(p)).toVar();
      const high = world.y.sub(STREET_Y).max(0).toVar();
      const away = world.sub(cameraPosition).toVar();
      const distance = away.length().max(0.01).toVar();
      const ray = away.div(distance).toVar();
      const { open: sky, inSun } = lightAround(this.shade, world, vec3(0), high, weather.clock);
      const air = airTo(levels, ray, distance, high, float(0.5));
      cloth.assign(vec4(tone.rgb.mul(tone.rgb), tone.a));
      facing.assign(vec4(n, normal.w));
      around.assign(vec4(inSun, sky, high, air.fog));
      lamps.assign(lampLight(world.xz).add(dragonLightAt(world, vec3(0, 1, 0))));
      haze.assign(vec4(air.haze, air.glare));
      seen.assign(ray);
      return cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(world, 1));
    })();
    m.fragmentNode = Fn(() => {
      const albedo = cloth.rgb.toVar();
      const n = facing.xyz.normalize().toVar();
      // The inner side of a skirt or an umbrella looks the other way.
      n.mulAssign(step(dot(n, seen.normalize()), 0.3).mul(2).sub(1));
      const high = around.z;
      const sun = vec3(...CITY_SUN);
      const lit = dot(n, sun);
      const [direct, through] = [max(lit, 0), max(lit.negate(), 0).mul(cloth.a)];
      // Pale ground in the sun throws a warm light up at whoever stands on it.
      const bounced = vec3(1.05, 0.84, 0.62).mul(float(0.5).sub(n.y.mul(0.5))).mul(around.x.mul(0.75).add(0.25)).mul(smoothstep(2.6, 0, high).mul(0.6).add(0.4));
      const day = albedo.mul(SUNLIGHT.mul(direct.add(through)).mul(around.x).add(dayGlow(n, around.y).mul(vec3(1.35, 1.12, 0.85))).add(bounced)).mul(facing.w);
      const under = n.y.mul(0.5).add(0.5);
      const rim = float(1).sub(abs(dot(n, seen.normalize()))).max(0).pow(3);
      const dark = albedo.mul(vec3(0.02, 0.018, 0.024).mul(around.y).add(streetGlow(high).mul(0.42)).add(lamps.mul(under.mul(1.05).add(0.12).add(cloth.a.mul(0.25))))).mul(facing.w);
      dark.addAssign(lamps.mul(rim).mul(0.02).mul(weather.wet.add(0.4)));
      return vec4(mix(mix(day, dark, night), haze.rgb, around.w).mul(haze.a), 1);
    })();
    return m;
  }

  /** The shadow of the sun shows the walk: legs, body and head of the person who throws it. At night only the feet darken the ground. */
  private shadows(): MeshBasicNodeMaterial {
    const { levels } = this;
    const { night } = levels;
    const m = new MeshBasicNodeMaterial();
    m.blending = CustomBlending;
    m.blendSrc = OneFactor;
    m.blendDst = OneMinusSrcAlphaFactor;
    m.depthWrite = false;
    m.side = DoubleSide;
    /** Metres on the ground beside the person and ahead of him. */
    const p = varying(vec2(0));
    /** Knee and ankle of both legs as (ahead, height), and what else the shadow has to know. */
    const leftLeg = varying(vec4(0));
    const rightLeg = varying(vec4(0));
    const body = varying(vec4(0));
    /** Metres that the shadow of one metre reaches, beside and ahead; the sun; the clear air. */
    const sun = varying(vec4(0));
    const kind = varying(vec2(0));
    m.vertexNode = Fn(() => {
      const casts: V4 = attribute<"vec4">("casts", "vec4");
      const corner: V3 = attribute<"vec3">("position", "vec3");
      const walk = this.walk(casts.x, casts.y);
      const { at, ahead, frame, more } = walk;
      const [left, right] = [this.leg(walk, 0), this.leg(walk, 1)];
      const side = vec2(ahead.y, ahead.x.negate());
      const slope = vec2(CITY_SUN[0], CITY_SUN[2]).div(-CITY_SUN[1]);
      const reach = vec2(dot(slope, side), dot(slope, ahead)).toVar();
      // A box around the feet and the far end of the shadow.
      const tip = reach.mul(more.w.add(0.1)).mul(float(1).sub(night)).toVar();
      const [low, high] = [min(vec2(0), tip).sub(1.1), max(vec2(0), tip).add(1.1)];
      const here = mix(low, high, corner.xy.mul(0.5).add(0.5)).toVar();
      const flat = at.add(side.mul(here.x)).add(ahead.mul(here.y));
      const world = vec3(flat.x, STREET_Y + 0.02, flat.y).toVar();
      const toEye = cameraPosition.sub(world).toVar();
      const distance = toEye.length().max(0.01).toVar();
      const { inSun } = lightAround(this.shade, vec3(at.x, STREET_Y, at.y), vec3(0), float(0.8), weatherOf(levels).clock);
      const { fog } = airTo(levels, toEye.div(distance).negate(), distance, float(0), float(0.5));
      p.assign(here);
      leftLeg.assign(vec4(left.knee, left.ankle));
      rightLeg.assign(vec4(right.knee, right.ankle));
      body.assign(vec4(frame.x, more.y, more.w, more.x));
      sun.assign(vec4(reach, inSun, float(1).sub(fog)));
      kind.assign(vec2(casts.z, 0));
      return beforeRoad(world);
    })();
    m.fragmentNode = Fn(() => {
      /** The ground under a point beside the person, ahead of him and above the ground, seen from the sun. */
      const ground = (x: F, zy: V2): V2 => vec2(x, zy.x).add(sun.xy.mul(zy.y));
      /** A soft limb between two points: the higher they are, the softer. */
      const limb = (x: F, a: V2, b: V2, wide: F, soft: number): F => {
        const [from, to] = [ground(x, a).toVar(), ground(x, b).toVar()];
        const line = to.sub(from).toVar();
        const t = clamp(dot(p.sub(from), line).div(dot(line, line).max(1e-4)), 0, 1);
        return smoothstep(wide.add(soft), wide.sub(soft), p.sub(from).sub(line.mul(t)).length());
      };
      const tall = body.z;
      const is = (one: number): F => step(abs(kind.x.sub(one)), 0.4);
      const upright = is(CAST_BY.person).add(is(CAST_BY.bicycle)).toVar();
      const hip = vec2(0, body.x).toVar();
      const legX = tall.mul(0.05);
      const walked = [[legX, leftLeg], [legX.negate(), rightLeg]].reduce<F>((sum, [x, leg]) => {
        const [at, l] = [x as F, leg as V4];
        return max(sum, max(limb(at, hip, l.xy, float(0.08), 0.03), limb(at, l.xy, l.zw, float(0.055), 0.025)));
      }, float(0));
      const chest = vec2(body.w.mul(0.2), body.y.sub(tall.mul(0.06)));
      const trunk = limb(float(0), hip.add(vec2(0, 0.06)), chest, tall.mul(0.105), 0.045);
      const head = limb(float(0), vec2(body.w.mul(0.3), tall.mul(0.9)), vec2(body.w.mul(0.3), tall.mul(0.95)), tall.mul(0.055), 0.05);
      const arms = max(limb(tall.mul(0.12), chest, vec2(body.w.mul(0.45), body.x), float(0.045), 0.045), limb(tall.mul(-0.12), chest, vec2(body.w.mul(0.45), body.x), float(0.045), 0.045));
      const person = max(max(walked, trunk), max(head, arms)).mul(upright);
      const dog = max(limb(float(0.12), vec2(-0.28, 0.46), vec2(0.3, 0.5), float(0.1), 0.04), limb(float(0.12), vec2(0.35, 0.62), vec2(0.5, 0.72), float(0.07), 0.04));
      const cart = max(limb(float(0), vec2(-0.28, 0.6), vec2(0.28, 0.5), float(0.24), 0.05), limb(float(0), vec2(-0.3, 0.15), vec2(0.4, 0.1), float(0.18), 0.05));
      const frame = max(limb(float(0), vec2(-0.4, 0.33), vec2(0.7, 0.33), float(0.05), 0.04), limb(float(0), vec2(0.66, 0.4), vec2(0.5, 0.95), float(0.04), 0.04));
      const cast = person.add(dog.mul(is(CAST_BY.dog))).add(cart.mul(is(CAST_BY.stroller))).max(frame.mul(is(CAST_BY.bicycle))).min(1);
      // Where the feet stand, the ground gets less of the sky and of the lamps.
      const near = (x: F, z: F, h: F, r: number): F => smoothstep(r, 0.02, vec2(p.x.sub(x), p.y.sub(z)).length()).mul(smoothstep(0.32, 0.05, h));
      const feet = max(near(legX, leftLeg.z.add(0.05), leftLeg.w, 0.26), near(legX.negate(), rightLeg.z.add(0.05), rightLeg.w, 0.26)).mul(is(CAST_BY.person));
      const under = max(feet, smoothstep(0.55, 0.1, vec2(p.x.div(0.6), p.y.div(1.2)).length()).mul(float(1).sub(is(CAST_BY.person)))).mul(0.55);
      const soft = smoothstep(0.75, 0.1, p.length()).mul(0.28);
      return vec4(0, 0, 0, max(max(under, soft), cast.mul(sun.z).mul(float(1).sub(night)).mul(0.74)).mul(sun.w));
    })();
    return m;
  }

  dispose(): void {
    this.table.dispose();
  }
}

/** Length of the upper arm as a share of the height. */
const ARM = 0.165;
