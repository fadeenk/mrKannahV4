import {
  AdditiveBlending,
  Data3DTexture,
  DoubleSide,
  FrontSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  UnsignedByteType,
  type Vector3,
} from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cameraWorldMatrix,
  clamp,
  cos,
  cross,
  dot,
  exp,
  float,
  floor,
  Fn,
  fract,
  int,
  instancedBufferAttribute,
  max,
  min,
  mix,
  normalize,
  positionGeometry,
  positionWorld,
  pow,
  sin,
  smoothstep,
  step,
  texture3D,
  uniform,
  uniformArray,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Levels } from "../render/levels";
import { pixelAt } from "../render/pixel-size.ts";
import { BODY_LENGTH, SPINE_POINTS, SPINE_STEP, type Spine } from "./flight.ts";
import { HEARTS, JAW_HINGE, LIGHT, lightGeometry, SKIN, solidGeometry } from "./shape.ts";
import { trailGeometry } from "./trail";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** Draw order: before the rain (5) and the rain glass (6), which bends what is behind it. */
const ORDER = { trail: 1, solid: 2, haze: 3, light: 4 } as const;
/** Soft discs of lit haze along the body, and their radius in metres. */
const PUFFS = 26;
const PUFF_RADIUS = 13;
const NOISE = 32;

/** Tiling noise for the haze that the dragon lights up. */
function hazeNoise(): Data3DTexture {
  const n = NOISE;
  const data = new Uint8Array(n ** 3);
  const ease = (t: number): number => t * t * (3 - 2 * t);
  const cell = (x: number, y: number, z: number, cells: number, seed: number): number => {
    const h = Math.sin((x % cells) * 127.1 + (y % cells) * 311.7 + (z % cells) * 74.7 + seed) * 43758.5453;
    return h - Math.floor(h);
  };
  const layer = (x: number, y: number, z: number, cells: number, seed: number): number => {
    const [fx, fy, fz] = [(x / n) * cells, (y / n) * cells, (z / n) * cells];
    const [ix, iy, iz] = [Math.floor(fx), Math.floor(fy), Math.floor(fz)];
    const [tx, ty, tz] = [ease(fx - ix), ease(fy - iy), ease(fz - iz)];
    let sum = 0;
    for (let c = 0; c < 8; c++) {
      const [dx, dy, dz] = [c & 1, (c >> 1) & 1, (c >> 2) & 1];
      sum += cell(ix + dx, iy + dy, iz + dz, cells, seed) * (dx ? tx : 1 - tx) * (dy ? ty : 1 - ty) * (dz ? tz : 1 - tz);
    }
    return sum;
  };
  for (let z = 0, i = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++, i++) data[i] = 255 * (layer(x, y, z, 4, 11) * 0.62 + layer(x, y, z, 8, 5) * 0.38);
  const t = new Data3DTexture(data, n, n, n);
  t.format = RedFormat;
  t.type = UnsignedByteType;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** Colour of its own light by place on the body, 0 snout to 1 tail: ice, blue, violet, rose. */
const hue = Fn(([at]: [F]): V3 => {
  const front = mix(vec3(0.16, 0.58, 1), vec3(0.05, 0.3, 1), smoothstep(0.04, 0.34, at));
  const back = mix(vec3(0.27, 0.12, 1), vec3(1, 0.14, 0.42), smoothstep(0.66, 1.05, at));
  return mix(front, back, smoothstep(0.34, 0.72, at)) as V3;
});

/** At an antialiased edge a value from 0 to 1 can come out just below 0, and pow() of that is no number. */
const power = (base: F, exponent: number): F => pow(max(base, 1e-5), exponent) as F;

/** The colour of the seven balls, which burn inside it. */
const EMBER = vec3(1, 0.4, 0.06);

export class Creature {
  readonly root = new Group();
  /** Runs its waves, its fins and its heartbeat, seconds. */
  readonly swim = uniform(0);
  /** How far the lower jaw is open, radians. */
  readonly jaw = uniform(0.2);
  /** 0 to 1: how much of it is there. It goes from the tail to the head. */
  readonly there = uniform(1);
  /** Metres that the tail has flown along the way, for the light it leaves behind. */
  readonly passed = uniform(0);
  /** Strength of that light. */
  readonly trail = uniform(1);
  readonly body: Mesh;
  readonly trailMesh: Mesh;
  private readonly noise = hazeNoise();
  private readonly points;
  private readonly ups;

  constructor(
    spine: Spine,
    private readonly levels: Levels,
    way: { point: (distance: number, out: Vector3) => unknown; street: number; length: number },
  ) {
    this.points = uniformArray<"vec4">(spine.points, "vec4");
    this.ups = uniformArray<"vec4">(spine.ups, "vec4");
    this.body = this.buildSolid();
    this.trailMesh = this.buildTrail(way);
    this.root.name = "Dragon";
    this.root.add(this.trailMesh, this.body, this.buildHaze(), this.buildLights());
  }

  /** A place on the straight dragon, taken to where that place is now. `frame` turns directions the same way. */
  private bend(rest: V3): { at: V3; frame: (direction: V3) => V3 } {
    const f = clamp(rest.z.div(SPINE_STEP), 0, SPINE_POINTS - 1.001).toVar();
    const i = floor(f).toVar();
    const t = f.sub(i).toVar();
    const spot = (offset: number): V3 =>
      vec3((this.points.element(int(clamp(i.add(offset), 0, SPINE_POINTS - 1))) as unknown as V4).xyz);
    const [a, b, c, d] = [spot(-1).toVar(), spot(0).toVar(), spot(1).toVar(), spot(2).toVar()];
    const t2 = t.mul(t).toVar();
    const t3 = t2.mul(t).toVar();
    const middle = b
      .mul(2)
      .add(c.sub(a).mul(t))
      .add(a.mul(2).sub(b.mul(5)).add(c.mul(4)).sub(d).mul(t2))
      .add(b.mul(3).sub(a).sub(c.mul(3)).add(d).mul(t3))
      .mul(0.5);
    const back = normalize(
      c.sub(a)
        .add(a.mul(2).sub(b.mul(5)).add(c.mul(4)).sub(d).mul(t.mul(2)))
        .add(b.mul(3).sub(a).sub(c.mul(3)).add(d).mul(t2.mul(3))),
    ).toVar();
    const upAt = (offset: number): V3 =>
      vec3((this.ups.element(int(clamp(i.add(offset), 0, SPINE_POINTS - 1))) as unknown as V4).xyz);
    const rough = mix(upAt(0), upAt(1), t).toVar();
    const up = normalize(rough.sub(back.mul(dot(rough, back)))).toVar();
    const side = cross(up, back).toVar();
    const frame = (v: V3): V3 => side.mul(v.x).add(up.mul(v.y)).add(back.mul(v.z)) as V3;
    return { at: middle.add(side.mul(rest.x)).add(up.mul(rest.y)) as V3, frame };
  }

  /** 1 where the dragon is, 0 where it has gone or not come yet; `ragged` 0 to 1 breaks the edge up. */
  private presence(z: F, ragged: F): F {
    const edge = this.there.mul(BODY_LENGTH + 46).toVar();
    return smoothstep(edge.add(2), edge.sub(16), z.add(ragged.mul(14))) as F;
  }

  /** Slow waves of brightness that run from the head to the tail and wind around the body. */
  private waves(z: F, around: F): F {
    const t = this.swim;
    const one = cos(z.div(17).sub(t.mul(0.27)).mul(Math.PI * 2).add(around.mul(Math.PI * 2).cos().mul(1.1)));
    const two = cos(z.div(41).sub(t.mul(0.11)).mul(Math.PI * 2).add(1.7));
    return power(one.mul(0.5).add(0.5), 2.4).mul(0.72).add(two.mul(0.5).add(0.5).mul(0.28)) as F;
  }

  /** The seven lights: how strongly the nearest burns at a place, with a beat that runs down the body. */
  private hearts(z: F, wide: number): F {
    let sum: F = float(0);
    for (const [i, heart] of HEARTS.entries()) {
      const beat = power(sin(this.swim.mul(1.5).sub(i * 0.5)).mul(0.5).add(0.5), 3).mul(0.75).add(0.45);
      const off = z.sub(heart).div(wide).toVar();
      const square = off.mul(off).negate().toVar();
      // A core and a wide faint edge, so that no line shows where the light ends.
      sum = sum.add(exp(square).mul(0.66).add(exp(square.mul(0.16)).mul(0.24)).mul(beat)) as F;
    }
    return sum;
  }

  /** Light that the city's haze takes away with distance. */
  private clear(distance: F): F {
    return exp(distance.mul(-0.0034)) as F;
  }

  /** How strong the whole dragon shines: by day it is a pale ghost of itself. */
  private night(): F {
    return mix(0.1, 1, this.levels.night) as F;
  }

  private buildSolid(): Mesh {
    const skin = attribute<"vec4">("skin", "vec4") as unknown as V4;
    const normal = attribute<"vec3">("normal", "vec3") as unknown as V3;
    const outward = varying(vec3(0)) as unknown as V3;
    const world = varying(vec3(0)) as unknown as V3;
    const back = varying(float(0)) as unknown as F;
    const what = varying(skin) as unknown as V4;

    const m = new MeshBasicNodeMaterial();
    m.name = "DragonBody";
    m.vertexNode = Fn(() => {
      const rest = vec3(positionGeometry).toVar();
      const n = vec3(normal).toVar();
      // The lower jaw and all that grows on it turn around the hinge.
      const [hy, hz] = JAW_HINGE;
      const angle = this.jaw.mul(skin.z).toVar();
      const [cs, sn] = [cos(angle), sin(angle)];
      const y = rest.y.sub(hy);
      const z = rest.z.sub(hz);
      rest.assign(vec3(rest.x, y.mul(cs).add(z.mul(sn)).add(hy), z.mul(cs).sub(y.mul(sn)).add(hz)));
      n.assign(vec3(n.x, n.y.mul(cs).add(n.z.mul(sn)), n.z.mul(cs).sub(n.y.mul(sn))));
      const { at, frame } = this.bend(rest);
      const place = at.toVar();
      outward.assign(frame(n));
      world.assign(place);
      back.assign(rest.z);
      return cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(place, 1));
    })();

    m.fragmentNode = Fn(() => {
      const toEye = cameraPosition.sub(world).toVar();
      const distance = toEye.length().toVar();
      const n = normalize(outward).toVar();
      const facing = clamp(dot(n, toEye.div(distance)), 0, 1).toVar();
      const kind = what.x;
      const is = (k: number): F => step(kind.sub(k).abs(), 0.4) as F;
      const around = what.y;
      const top = cos(around.mul(Math.PI * 2)).toVar();

      const tint = vec3(hue(back.div(BODY_LENGTH))).toVar();
      const wave = this.waves(back, around).toVar();

      // Scales: overlapping rows, each a bright rim over a dark root. They melt into their mean when they get small.
      const head = is(SKIN.head).toVar();
      const size = mix(0.92, 0.6, head).toVar();
      const cell = vec2(around.mul(mix(16, 20, head)), back.div(size)).toVar();
      const line = floor(cell.y).toVar();
      const shifted = fract(cell.x.add(fract(line.mul(0.5)))).sub(0.5);
      const along = fract(cell.y);
      const reach = vec2(shifted.mul(1.55), along.sub(0.12)).length().toVar();
      const rim = smoothstep(0.42, 0.74, reach).mul(smoothstep(0.98, 0.8, reach));
      // Smooth at the snout, where the rows would run together in one point.
      const fine = clamp(float(1.25).sub(max(cell.x.fwidth(), cell.y.fwidth()).mul(2.1)), 0, 1).mul(smoothstep(0.7, 2.4, back)).toVar();
      const scale = mix(0.36, rim.add(smoothstep(0.7, 0.1, reach).mul(0.16)), fine).toVar();

      const edge = power(float(1).sub(facing), 2.6).toVar();
      const form = facing.mul(0.55).add(top.mul(0.28)).add(0.2).max(0.04).toVar();
      const deep = tint.mul(form.mul(form)).mul(wave.mul(0.42).add(0.1));
      const lines = mix(tint, vec3(0.7, 0.92, 1), wave.mul(0.34)).mul(scale).mul(wave.mul(wave).mul(1.7).add(0.1)).mul(form.add(0.15));
      const outline = mix(tint, vec3(0.7, 0.9, 1), 0.16).mul(edge).mul(wave.mul(0.8).add(0.5));
      // Broad plates under the belly, and a bright keel along the back.
      const under = smoothstep(-0.62, -0.9, top);
      const plates = smoothstep(0.08, 0.3, fract(back.div(1.5))).mul(smoothstep(1, 0.86, fract(back.div(1.5))));
      const belly = mix(tint, vec3(0.85, 0.9, 1), 0.4)
        .mul(under)
        .mul(mix(0.55, plates, fine))
        .mul(wave.mul(0.36).add(0.1))
        .mul(smoothstep(9.5, 19, back));
      const keel = mix(tint, vec3(1), 0.45).mul(smoothstep(0.965, 0.998, top)).mul(wave.mul(1.2).add(0.5));
      // The hearts shine through the skin where one looks straight into it; the scales stand dark before them.
      const heart = this.hearts(back, 1.7).mul(facing.mul(facing).mul(0.85).add(0.12));
      const ember = EMBER.mul(heart).mul(mix(0.8, smoothstep(0.8, 0.1, reach).mul(1.25).add(0.12), fine)).mul(2.1);
      const trunk = deep.add(lines).add(outline).add(belly).add(keel).add(ember).toVar();

      // Nostrils.
      const hole = vec2(float(0.5).sub(around.sub(0.5).abs()).sub(0.12).div(0.034), back.sub(0.6).div(0.17)).length();
      const nostril = smoothstep(1.2, 0.7, hole).toVar();
      const bare = deep.mul(1.25).add(lines.mul(0.6)).add(outline.mul(1.1)).add(tint.mul(smoothstep(0.95, 1, top)).mul(0.45));
      const skull = mix(bare, vec3(0.004, 0.008, 0.03), nostril);
      // Horns are ringed, dark at the root and bright at the tip.
      const rings = smoothstep(0.1, 0.5, fract(around.mul(13))).mul(0.5).add(0.5);
      const horn = mix(vec3(0.07, 0.34, 1), vec3(0.72, 0.93, 1), around.mul(around))
        .mul(form.mul(form).mul(0.32).add(edge.mul(0.75)).add(power(around, 3).mul(1.1)).add(0.05))
        .mul(mix(rings, 1, max(around, edge)))
        .mul(what.w);
      const slit = smoothstep(0.05, 0.11, around.sub(0.5).abs());
      const eye = mix(vec3(1, 0.3, 0.02), vec3(1, 0.72, 0.26), smoothstep(0.3, 0.95, facing)).mul(slit.mul(2.3).add(0.12));
      const breath = sin(this.swim.mul(0.9)).mul(0.2).add(0.8);
      // Dark at the lips, with ridges across the palate, and the fire of the first heart far down the throat.
      const throat = clamp(back.sub(1.6).div(6.2), 0, 1).toVar();
      const ridges = smoothstep(0.15, 0.5, fract(back.mul(1.7))).mul(smoothstep(1, 0.7, fract(back.mul(1.7)))).mul(0.5).add(0.6);
      const centre = smoothstep(0.55, 0.98, top.abs());
      const deepFire = EMBER.mul(power(throat, 3).mul(centre.mul(0.9).add(0.06)).mul(ridges)).mul(breath);
      const mouth = deepFire.add(vec3(0.05, 0.06, 0.2).mul(ridges).mul(facing.mul(0.7).add(0.3)).mul(float(1).sub(throat.mul(0.5))));
      const tongue = mix(vec3(0.62, 0.1, 0.2), vec3(1, 0.34, 0.1), throat)
        .mul(form.mul(0.26).add(power(throat, 2).mul(0.55)).add(edge.mul(0.25)));
      const lips = smoothstep(0.12, -0.12, what.w).toVar();
      const tooth = vec3(0.86, 0.94, 1).mul(form.add(0.12)).mul(0.95);

      // The head's skin runs into the body's without a seam.
      const hide = mix(trunk, skull, smoothstep(12, 8.6, back)).toVar();
      const light = hide
        .mul(is(SKIN.body))
        .add(mix(hide, mouth, lips).mul(head))
        .add(horn.mul(is(SKIN.horn)))
        .add(eye.mul(is(SKIN.eye)))
        .add(tongue.mul(is(SKIN.tongue)))
        .add(tooth.mul(is(SKIN.tooth)))
        .toVar();

      const ragged = texture3D(this.noise, world.mul(0.09)).level(float(0)).r.toVar();
      const here = this.presence(back, ragged).toVar();
      const seam = here.mul(float(1).sub(here)).mul(4);
      const shown = light.add(tint.mul(seam).mul(2.2)).mul(this.clear(distance)).mul(this.night());
      return vec4(shown, here.mul(mix(0.35, 0.94, this.levels.night)));
    })();
    m.side = FrontSide;
    m.transparent = true;
    m.depthWrite = true;
    const mesh = new Mesh(solidGeometry(), m);
    mesh.name = "DragonBody";
    mesh.frustumCulled = false;
    mesh.renderOrder = ORDER.solid;
    return mesh;
  }

  private buildLights(): Mesh {
    const ahead = attribute<"vec4">("ahead", "vec4") as unknown as V4;
    const motion = attribute<"vec4">("motion", "vec4") as unknown as V4;
    const tone = attribute<"vec4">("tone", "vec4") as unknown as V4;
    const how = varying(motion) as unknown as V4;
    const what = varying(tone) as unknown as V4;
    const world = varying(vec3(0)) as unknown as V3;
    const back = varying(float(0)) as unknown as F;
    const thin = varying(float(1)) as unknown as F;

    /** Every thread and fin floats: the swing grows toward its free end and runs backwards along it. */
    const float3 = (rest: V3): V3 => {
      const q = motion.x;
      const t = this.swim;
      const ride = rest.z.mul(0.32).sub(t.mul(2.1)).add(motion.w).toVar();
      const strand = vec2(sin(ride), cos(ride.mul(0.83).add(1))).mul(motion.z.mul(q));
      const beat = sin(t.mul(1.25).add(motion.w).sub(q.mul(1.5)));
      const isFan = step(tone.x.sub(LIGHT.fan).abs(), 0.4);
      const isCrest = step(tone.x.sub(LIGHT.crest).abs(), 0.4);
      const angle = beat.mul(0.34).add(0.08).mul(q).mul(isFan).mul(rest.x.sign()).toVar();
      const [cs, sn] = [cos(angle), sin(angle)];
      const turned = vec2(rest.x.mul(cs).sub(rest.y.mul(sn)), rest.y.mul(cs).add(rest.x.mul(sn)));
      const ripple = sin(rest.z.mul(0.55).sub(t.mul(2.6))).mul(q).mul(0.55).mul(isCrest);
      const still = step(tone.x, 0.4);
      return vec3(turned.add(strand.mul(still)).add(vec2(ripple, 0)), rest.z);
    };

    const m = new MeshBasicNodeMaterial();
    m.name = "DragonLight";
    m.vertexNode = Fn(() => {
      const place = this.bend(float3(vec3(positionGeometry))).at.toVar();
      const next = this.bend(float3(vec3(ahead.xyz))).at.toVar();
      const view = cameraViewMatrix.mul(vec4(place, 1)).xyz.toVar();
      const going = cameraViewMatrix.mul(vec4(next, 1)).xyz.sub(view).toVar();
      const across = normalize(cross(going, view).add(vec3(1e-6, 0, 0)));
      // Never thinner than a pixel: what it gains in width it loses in light.
      const half = ahead.w.abs().toVar();
      const least = pixelAt(view.z.negate().max(0.1)).mul(0.75);
      const drawn = max(half, least).toVar();
      const isStrand = step(tone.x, 0.4).toVar();
      thin.assign(mix(1, half.div(drawn), isStrand));
      world.assign(place);
      back.assign(positionGeometry.z);
      return cameraProjectionMatrix.mul(vec4(view.add(across.mul(ahead.w.sign().mul(drawn).mul(isStrand))), 1));
    })();
    m.fragmentNode = Fn(() => {
      const q = how.x;
      const isStrand = step(what.x, 0.4);
      const isCrest = step(what.x.sub(LIGHT.crest).abs(), 0.4);
      const distance = cameraPosition.sub(world).length().toVar();
      const tint = vec3(hue(back.div(BODY_LENGTH + 34).add(what.y).sub(0.05).max(0)));
      const run = power(sin(back.mul(0.21).sub(this.swim.mul(1.7)).add(how.w)).mul(0.5).add(0.5), 3).toVar();

      const soft = float(1).sub(how.y.mul(how.y)).max(0);
      const strand = soft.mul(soft).mul(power(float(1).sub(q), 0.85)).mul(run.mul(0.95).add(0.55));

      // Rays with a thin skin between them that is brightest at its root.
      const f = how.y;
      const nearRay = float(0.5).sub(fract(f).sub(0.5).abs()).toVar();
      const blur = f.fwidth().mul(0.8).add(0.035);
      const ray = smoothstep(blur.mul(1.6), blur.mul(0.2), nearRay).mul(clamp(float(0.09).div(blur), 0.25, 1));
      const web = power(float(1).sub(q), 1.4).mul(0.17).add(smoothstep(0.7, 0.98, q).mul(smoothstep(1, 0.97, q)).mul(0.1));
      const fan = ray.mul(float(1).sub(q.mul(0.72))).mul(run.mul(0.7).add(0.55)).add(web.mul(run.mul(0.8).add(0.5)));
      const crest = ray.mul(0.5).add(power(float(1).sub(q), 1.6).mul(0.42)).mul(run.mul(0.7).add(0.5));

      const shape = mix(mix(fan, crest, isCrest), strand, isStrand);
      const heat = mix(tint, vec3(0.86, 0.96, 1), clamp(shape.mul(0.32), 0, 0.5));
      // Close to the hearts the threads take their colour.
      const warm = EMBER.mul(this.hearts(back, 3.4)).mul(isStrand.mul(0.6).add(0.12)).mul(shape).mul(float(1).sub(q));
      const ragged = texture3D(this.noise, world.mul(0.09)).level(float(0)).r;
      const strength = what.z.mul(thin).mul(this.presence(back, ragged)).mul(this.clear(distance)).mul(this.night());
      return vec4(heat.mul(shape).add(warm).mul(strength), 1);
    })();
    m.side = DoubleSide;
    // Both sides add light, so their order does not matter, and one draw call is enough.
    m.forceSinglePass = true;
    m.transparent = true;
    m.blending = AdditiveBlending;
    m.depthWrite = false;
    const mesh = new Mesh(lightGeometry(), m);
    mesh.name = "DragonLight";
    mesh.frustumCulled = false;
    mesh.renderOrder = ORDER.light;
    return mesh;
  }

  /** The haze around it takes its light: soft discs along the body, cut into wisps by still noise in the air. */
  private buildHaze(): Mesh {
    const quad = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    const places = new Float32Array(PUFFS);
    for (let i = 0; i < PUFFS; i++) places[i] = 2 + (i / (PUFFS - 1)) * (BODY_LENGTH + 6);
    const place = new InstancedBufferAttribute(places, 1);
    geometry.setAttribute("place", place);
    geometry.instanceCount = PUFFS;

    const z = instancedBufferAttribute<"float">(place, "float") as unknown as F;
    const back = varying(z) as unknown as F;
    const corner = varying(positionGeometry.xy) as unknown as V2;
    const world = varying(vec3(0)) as unknown as V3;
    const far = varying(float(1)) as unknown as F;
    const m = new MeshBasicNodeMaterial();
    m.name = "DragonHaze";
    m.vertexNode = Fn(() => {
      const middle = this.bend(vec3(0, 0, z)).at.toVar();
      const toEye = cameraPosition.sub(middle).toVar();
      const distance = toEye.length().toVar();
      // Close to the eye a disc would fill the view, so it stays smaller there.
      const radius = min(float(PUFF_RADIUS), distance.mul(0.42)).toVar();
      const view = cameraViewMatrix.mul(vec4(middle, 1)).toVar();
      view.xy.addAssign(positionGeometry.xy.mul(radius));
      world.assign(cameraWorldMatrix.mul(view).xyz);
      far.assign(distance);
      return cameraProjectionMatrix.mul(view);
    })();
    m.fragmentNode = Fn(() => {
      const r2 = dot(corner, corner);
      const glow = exp(r2.mul(-3.1)).sub(0.045).max(0);
      const p = world.mul(0.021).add(vec3(this.levels.time.mul(0.004), 0, this.levels.time.mul(0.002)));
      const mist = texture3D(this.noise, p).level(float(0)).r.mul(0.6).add(texture3D(this.noise, p.mul(3.1)).level(float(0)).r.mul(0.4));
      const wisps = smoothstep(0.34, 0.72, mist).mul(1.15).add(0.3);
      const own = vec3(hue(back.div(BODY_LENGTH * 1.25)))
        .mul(this.waves(back, float(0.25)).mul(0.055).add(0.032))
        .mul(smoothstep(BODY_LENGTH + 20, 40, back).mul(0.75).add(0.25));
      const warm = EMBER.mul(this.hearts(back, 3)).mul(0.055).mul(exp(r2.mul(-7)));
      const light = own.add(warm).mul(glow).mul(wisps).mul(this.presence(back, float(0.4)));
      return vec4(light.mul(this.clear(far)).mul(this.night()).mul(smoothstep(6, 22, far)), 1);
    })();
    m.transparent = true;
    m.blending = AdditiveBlending;
    m.depthWrite = false;
    const mesh = new Mesh(geometry, m);
    mesh.name = "DragonHaze";
    mesh.frustumCulled = false;
    mesh.renderOrder = ORDER.haze;
    return mesh;
  }

  /** What stays in the sky: a curtain of light where it flew, that hangs there and fades. */
  private buildTrail(way: ConstructorParameters<typeof Creature>[2]): Mesh {
    const lane = varying(attribute<"vec2">("lane", "vec2")) as unknown as V2;
    const m = new MeshBasicNodeMaterial();
    m.name = "DragonTrail";
    const place = attribute<"vec3">("position", "vec3") as unknown as V3;
    m.positionNode = Fn(() => {
      const t = this.levels.time;
      const s = attribute<"vec2">("lane", "vec2") as unknown as V2;
      const drift = sin(s.x.mul(0.05).add(t.mul(0.16))).mul(1.6).add(sin(s.x.mul(0.017).sub(t.mul(0.07))).mul(2.6));
      return place.add(vec3(drift, drift.mul(0.3), 0));
    })();
    m.fragmentNode = Fn(() => {
      const t = this.levels.time;
      const age = this.passed.sub(lane.x).toVar();
      const near = smoothstep(-8, 46, age).mul(exp(age.max(0).mul(-0.0034)));
      const v = lane.y;
      const p = vec3(lane.x.mul(0.011), t.mul(0.012), 0.3);
      const folds = texture3D(this.noise, p).level(float(0)).r;
      const fine = texture3D(this.noise, vec3(lane.x.mul(0.055).add(folds.mul(0.7)), t.mul(0.02), 0.7)).level(float(0)).r;
      const rays = smoothstep(0.3, 0.78, fine).mul(0.8).add(0.2).mul(smoothstep(0.22, 0.66, folds));
      // Sharp at its lower edge, long and soft above, as an aurora is.
      const rise = smoothstep(0, 0.09, v).mul(power(float(1).sub(v), 1.7));
      const tint = mix(vec3(0.09, 0.5, 0.95), mix(vec3(0.35, 0.16, 0.95), vec3(0.9, 0.2, 0.6), v), smoothstep(0.02, 0.62, v));
      const distance = cameraPosition.sub(positionWorld).length();
      const light = tint.mul(rays).mul(rise).mul(near).mul(this.trail).mul(0.34);
      return vec4(light.mul(this.clear(distance)).mul(this.levels.night).mul(smoothstep(24, 70, distance)), 1);
    })();
    m.side = DoubleSide;
    m.forceSinglePass = true;
    m.transparent = true;
    m.blending = AdditiveBlending;
    m.depthWrite = false;
    const mesh = new Mesh(trailGeometry(way), m);
    mesh.name = "DragonTrail";
    mesh.frustumCulled = false;
    mesh.renderOrder = ORDER.trail;
    return mesh;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const o of this.root.children) {
      if (!(o instanceof Mesh)) continue;
      o.geometry.dispose();
      (o.material as MeshBasicNodeMaterial).dispose();
    }
    this.noise.dispose();
  }
}
