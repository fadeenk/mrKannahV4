import {
  AdditiveBlending,
  BufferAttribute,
  CustomBlending,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  NearestFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RGBAFormat,
  type Frustum,
  type Vector3,
} from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  abs,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cos,
  dFdx,
  dFdy,
  dot,
  exp,
  float,
  Fn,
  fract,
  If,
  instancedBufferAttribute,
  instanceIndex,
  int,
  ivec2,
  max,
  min,
  mix,
  sign,
  sin,
  smoothstep,
  step,
  texture,
  textureLoad,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
  vertexIndex,
} from "three/tsl";
import { dragonLightAt } from "../dragon/dragon-light";
import type { Levels } from "../render/levels";
import { carShows } from "./car-sight.ts";
import { airTo, lightAround, type CityShade } from "./city-light";
import { CITY_SUN } from "./city-map.ts";
import { drives } from "./quarter-lots.ts";
import { asphaltAt, beforeRoad, filmOf, filmOn, glossOf, mirrorOf } from "./road-light";
import { lampLight } from "./streets";
import { SignalLights } from "./traffic-lights";
import { LOOK_NAMES, lookOf, modelTable, PAINTS, PARTS, ROW_START, sizeOf, SKIN } from "./traffic-models.ts";
import { AMBER, carLight, HEAD, LINE, TAIL, texelOf, type ModelPicture } from "./traffic-paint";
import { AHEAD, STREET_Y, type Lane, type Way } from "./traffic-roads.ts";
import { KINDS, type Model, type Pose, type Traffic } from "./traffic.ts";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** Cars nearer to the camera than this have round wheels, mirrors and ladders. */
const NEAR = 92;
/** Cars that the buffers hold. */
const MOST = 760;
/** Metres at the open end of a road over which a car comes out of the haze. */
const VEIL = 34;
/** Texel of the last line of a picture where the sizes of the looks begin; the paints lie before them. */
const SIZES = 32;
/** Numbers that the buffers hold of each car. */
const OWN = 12;
/** Metres around a car at night on which its light can lie. */
const REACH = { front: 24, back: 17, side: 6.4 } as const;
/** Half the width of a car's lamp. */
const LAMP_SIZE = 0.1;

/** What stands in the drives of a quarter like this one. */
const AT_HOME: readonly (readonly [Model, number])[] = [["suv", 0.3], ["pickup", 0.24], ["saloon", 0.3], ["hatchback", 0.1], ["van", 0.06]];

type Cars = { models: ModelPicture; picture: DataTexture; index: number[]; corners: number };

/** The models in lines of a picture, and under them the paints and the sizes. */
function pictureOf(detail: boolean): Cars {
  const { data, width, corners, index } = modelTable(detail);
  const lines = Math.ceil(width / LINE);
  const last = LOOK_NAMES.length * lines;
  const all = new Float32Array(LINE * (last + 1) * 4);
  LOOK_NAMES.forEach((_, k) => {
    all.set(data.subarray(k * width * 4, (k + 1) * width * 4), k * lines * LINE * 4);
    all.set(sizeOf(k), (last * LINE + SIZES + k) * 4);
  });
  Object.values(PAINTS).forEach((color, k) => all.set(color, (last * LINE + k) * 4));
  const picture = new DataTexture(all, LINE, last + 1, RGBAFormat, FloatType);
  picture.name = detail ? "cars" : "far cars";
  picture.minFilter = picture.magFilter = NearestFilter;
  picture.needsUpdate = true;
  return { models: { picture, lines }, picture, index, corners };
}

function flat(corners: number, own: Float32Array, size: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(corners * 3), 3));
  g.setAttribute("own", new BufferAttribute(own, size));
  return g;
}

function solid({ index, corners }: Cars): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(corners * 3), 3));
  g.setIndex(new BufferAttribute(new Uint16Array(index), 1));
  return g;
}

/** What stays with a car while it is on the map. Brake lamps grow and fade in a moment. */
type Kept = { look: number; paint: number; brake: number; radius: number };

/** The cars of the city: bodies near and far, what they throw on the road, and the glow of their lamps. */
export class TrafficView {
  readonly group = new Group();
  /** Place and direction; look, paint, engine and size; roll and turn of the wheels, pitch and speed. */
  private readonly buffers = [0, 1, 2].map(() => new InstancedBufferAttribute(new Float32Array(MOST * 4), 4));
  private readonly nearCount = uniform(0);
  private readonly meshes: Mesh[] = [];
  private readonly near: Mesh;
  private readonly pictures: readonly [Cars, Cars];
  private readonly lights: SignalLights;
  /** Metres along a lane where cars come out of the haze, or go into it. */
  private readonly veils = new Map<Lane | Way, { from: number; to: number }>();
  private readonly parked: readonly number[][];
  private readonly kept = new Map<number, Kept>();
  private readonly pose: Pose = { x: 0, z: 0, fx: 0, fz: 1, steer: 0, gone: 0 };

  constructor(
    private readonly traffic: Traffic,
    private readonly levels: Levels,
    private readonly shade: CityShade,
  ) {
    this.group.name = "Traffic";
    for (const buffer of this.buffers) buffer.setUsage(DynamicDrawUsage);
    this.parked = this.park();
    for (const lane of traffic.roads.lanes) if (lane.far) this.veils.set(lane, lane.entry ? { from: 0, to: -1 } : { from: -1, to: lane.length });

    const [near, far] = (this.pictures = [pictureOf(true), pictureOf(false)]);
    this.add("Shadows and light of cars", this.road(near.models), flat(6, corner2(1), 2), 1);
    this.near = this.add("Cars", this.body(near.models, true), solid(near), 2);
    this.add("Far cars", this.body(far.models, false), solid(far), 2);
    this.add("Lamps of cars", this.glow(near.models), flat(6 * LAMPS, corner2(LAMPS), 3), 3);
    this.lights = new SignalLights(levels, shade.clouds);
    this.group.add(this.lights.mesh);
  }

  private add(name: string, material: MeshBasicNodeMaterial, geometry: InstancedBufferGeometry, order: number): Mesh {
    material.name = name;
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.meshes.push(mesh);
    this.group.add(mesh);
    return mesh;
  }

  /** Cars that stand in the driveways, as numbers for the buffers. */
  private park(): number[][] {
    return drives().map(({ x, z, heading }, k) => {
      const h = (n: number): number => (((Math.sin(k * 12.9898 + n * 78.233) * 43758.5453) % 1) + 1) % 1;
      let dice = h(2);
      const [model] = AT_HOME.find(([, share]) => (dice -= share) < 0) ?? AT_HOME[0];
      const seed = h(6);
      const { look, paint } = lookOf(model, seed);
      const lean = (h(3) - 0.5) * 0.05;
      const [ax, az] = AHEAD[heading];
      const [fx, fz] = [ax * Math.cos(lean) - az * Math.sin(lean), az * Math.cos(lean) + ax * Math.sin(lean)];
      // Somebody left the wheels turned.
      const steer = h(7) < 0.4 ? (h(8) - 0.5) * 0.9 : 0;
      return [x + (h(4) - 0.5) * 0.24, z + (h(5) - 0.5) * 0.2, fx, fz, look + 0.5, paint + seed * 0.98, 0, 1, h(9) * 6, steer, 0, 0];
    });
  }

  private keep(id: number, kind: number, seed: number): Kept {
    const known = this.kept.get(id);
    if (known) return known;
    const { look, paint } = lookOf(KINDS[kind].model, seed);
    const { models, picture } = this.pictures[0];
    const radius = (picture.image.data as Float32Array)[(look * models.lines * LINE + PARTS.wheels) * 4 + 2];
    const kept = { look, paint, brake: 0, radius };
    this.kept.set(id, kept);
    return kept;
  }

  /**
   * Writes the cars that show in `sight`, `ahead` seconds after the traffic's last step, as `eye` sees them; null
   * shows all. `dt` moves the brake lamps.
   */
  update(ahead: number, dt: number, eye: Vector3, sight: Frustum | null): void {
    const { traffic, pose, buffers, parked, near, kept } = this;
    this.lights.show(traffic.time + ahead);
    let n = 0;
    const write = (own: readonly number[]): void => {
      if (n >= MOST) return;
      for (let q = 0; q < OWN; q++) buffers[q >> 2].array[n * 4 + (q & 3)] = own[q];
      n++;
    };
    const far: number[][] = [];
    const show = (own: number[]): void => {
      if (!carShows(sight, own[0], own[1], own[6] === 0 ? "parked" : "driving")) return;
      if (Math.hypot(own[0] - eye.x, own[1] - eye.z) < NEAR) write(own);
      else far.push(own);
    };
    parked.forEach(show);
    for (const car of traffic.cars) {
      traffic.pose(car, ahead, pose);
      const it = this.keep(car.id, car.kind, car.seed);
      it.brake += ((car.braking ? 1 : 0) - it.brake) * Math.min(1, dt * 14);
      // Far out a car grows out of the haze and shrinks into it, over a stretch where it is a few pixels long.
      const veil = this.veils.get(car.link);
      const shown = !veil ? 1 : veil.from >= 0 ? (car.s - car.long) / VEIL : (veil.to - car.s) / VEIL;
      show([
        ...[pose.x, pose.z, pose.fx, pose.fz],
        ...[it.look + traffic.indicator(car) * 0.25 + 0.5, it.paint + car.seed * 0.98, 1 + it.brake, Math.max(0, Math.min(1, shown))],
        ...[(pose.gone / it.radius) % (Math.PI * 2), pose.steer, car.a * 0.005, car.v],
      ]);
    }
    this.nearCount.value = n;
    far.forEach(write);
    if (kept.size > traffic.cars.length + 200) {
      const here = new Set(traffic.cars.map((car) => car.id));
      for (const id of kept.keys()) if (!here.has(id)) kept.delete(id);
    }
    for (const buffer of buffers) buffer.needsUpdate = true;
    for (const { geometry } of this.meshes) (geometry as InstancedBufferGeometry).instanceCount = n;
    (near.geometry as InstancedBufferGeometry).instanceCount = this.nearCount.value;
  }

  /** What each drawing knows of its car. `run` is 0 for a parked car, 1 with the engine on, 2 with the foot on the brake. */
  private car(): { at: V2; ahead: V2; look: F; paint: F; run: F; size: F; side: F; moves: V4 } {
    const [spot, state, moves] = this.buffers.map((buffer) => instancedBufferAttribute<"vec4">(buffer, "vec4") as unknown as V4);
    const look = state.x.floor();
    return { at: spot.xy, ahead: spot.zw, look, paint: state.y, run: state.z, size: state.w, side: state.x.sub(look).sub(0.5).mul(4), moves };
  }

  /** 1 while the indicator on this side of the car is lit: -1 left, 1 right. */
  private blinks(side: F, own: F, paint: F): F {
    const beat = step(0.45, fract(weatherOf(this.levels).clock.mul(1.45).add(paint.mul(0.37))));
    return beat.mul(step(0.5, side.mul(own)));
  }

  /** Bodies. What the houses, the lamps and the air do is smooth, so the corners carry it; the paint is up to the pixel. */
  private body(models: ModelPicture, detail: boolean): MeshBasicNodeMaterial {
    const { levels } = this;
    const weather = weatherOf(levels);
    const last = LOOK_NAMES.length * models.lines;
    const m = new MeshBasicNodeMaterial();
    const place4 = varying(vec4(0));
    const normal4 = varying(vec4(0));
    const world4 = varying(vec4(0));
    const color4 = varying(vec4(0));
    const lamps4 = varying(vec4(0));
    const own4 = varying(vec4(0));
    const state4 = varying(vec4(0));
    const air4 = varying(vec4(0));
    const clear = varying(float(0));
    m.vertexNode = Fn(() => {
      const { at, ahead, look, paint, run, size, side, moves } = this.car();
      const row = int(look).toVar();
      const texel = int(vertexIndex).mul(2).add(ROW_START);
      const place = textureLoad(models.picture, texelOf(models, texel, row)).toVar();
      const facing = textureLoad(models.picture, texelOf(models, texel.add(1), row)).toVar();
      const local = place.xyz.toVar();
      const n = facing.xyz.toVar();
      const shown = local.toVar();
      const turned = (v: V2, angle: F): V2 => vec2(v.x.mul(cos(angle)).add(v.y.mul(sin(angle))), v.y.mul(cos(angle)).sub(v.x.mul(sin(angle))));
      If(abs(place.w.sub(SKIN.wheel)).lessThan(0.5), () => {
        const wheels = textureLoad(models.picture, ivec2(PARTS.wheels, row.mul(models.lines))).toVar();
        const wide = textureLoad(models.picture, ivec2(PARTS.size, row.mul(models.lines))).y;
        const isFront = step(abs(local.z.sub(wheels.x)), abs(local.z.sub(wheels.y))).toVar();
        const hub = vec3(sign(local.x).mul(wide.sub(0.12)), wheels.z, mix(wheels.y, wheels.x, isFront)).toVar();
        const off = local.sub(hub).toVar();
        shown.assign(vec3(local.x, off.yz));
        // The top of a wheel rolls ahead, and the front ones turn to the left.
        const steer = moves.y.mul(isFront).toVar();
        const rolled = (v: V3): V3 => {
          const zy = turned(vec2(v.z, v.y), moves.x).toVar();
          const xz = turned(vec2(v.x, zy.x), steer).toVar();
          return vec3(xz.x, zy.y, xz.y);
        };
        local.assign(hub.add(rolled(off)));
        n.assign(rolled(n));
      }).Else(() => {
        // Under the brake the nose goes down.
        local.y.addAssign(local.z.mul(moves.z));
      });
      const turn = (v: V3): V3 => vec3(v.x.mul(ahead.y).add(v.z.mul(ahead.x)), v.y, v.z.mul(ahead.y).sub(v.x.mul(ahead.x)));
      n.assign(turn(n));
      // The near drawing takes the first cars and the far one the rest.
      const mine = detail ? float(1) : step(this.nearCount.sub(0.5), float(instanceIndex));
      const world = vec3(at.x, STREET_Y, at.y).add(turn(local).mul(size).mul(mine)).toVar();
      const high = world.y.sub(STREET_Y).max(0).toVar();
      const away = world.sub(cameraPosition).toVar();
      const distance = away.length().max(0.01).toVar();
      const { open, inSun } = lightAround(this.shade, world, n, high, weather.clock);
      const { haze, fog, glare } = airTo(levels, away.div(distance), distance, high, this.mist(world.xz));

      place4.assign(vec4(shown, place.w));
      normal4.assign(vec4(n, facing.w));
      world4.assign(vec4(world, open));
      color4.assign(vec4(textureLoad(models.picture, ivec2(int(paint), last)).rgb, fract(paint)));
      lamps4.assign(vec4(lampLight(world.xz), inSun));
      own4.assign(vec4(dragonLightAt(world, n), look));
      state4.assign(vec4(run, moves.w, this.blinks(side, float(-1), paint), this.blinks(side, float(1), paint)));
      air4.assign(vec4(haze, fog));
      clear.assign(glare);
      return cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(world, 1));
    })();
    m.fragmentNode = Fn(() => {
      const light = carLight(levels, this.shade, models, {
        look: int(own4.w.add(0.5)),
        color: color4.xyz,
        seed: color4.w,
        local: place4.xyz,
        skin: place4.w,
        round: normal4.w,
        world: world4.xyz,
        n: normal4.xyz,
        ray: world4.xyz.sub(cameraPosition).normalize(),
        open: world4.w,
        inSun: lamps4.w,
        lamps: lamps4.xyz,
        own: own4.xyz,
        run: state4.x,
        speed: state4.y,
        blinkLeft: state4.z,
        blinkRight: state4.w,
      });
      return vec4(mix(light, air4.xyz, air4.w).mul(clear), 1);
    })();
    return m;
  }

  /** The drifting mist near the ground, as the city's own surfaces have it. */
  private mist(at: V2): F {
    const { clock } = weatherOf(this.levels);
    return texture(this.shade.clouds, vec2(at.x.add(at.y).mul(0.0016).add(clock.mul(0.0012)), STREET_Y * 0.0052)).level(float(0)).r;
  }

  /** What a car does to the ground: its shadow, the light of its lamps on the road, and their images in it when it is wet. */
  private road(models: ModelPicture): MeshBasicNodeMaterial {
    const { levels } = this;
    const { night } = levels;
    const weather = weatherOf(levels);
    const last = LOOK_NAMES.length * models.lines;
    const m = new MeshBasicNodeMaterial();
    m.blending = CustomBlending;
    m.blendSrc = OneFactor;
    m.blendDst = OneMinusSrcAlphaFactor;
    m.depthWrite = false;
    m.side = DoubleSide;
    /** Metres to the left and ahead of the middle of the car, and the place in the world. */
    const p = varying(vec4(0));
    /** Half length and half width of the car, its height, and the engine. */
    const body = varying(vec4(0));
    const sun = varying(vec4(0));
    /** Lamps at the end that looks at the viewer: metres to the left and ahead, their height, and 1 for the front, -1 for the rear. */
    const lampAt = varying(vec4(0));
    /** Where the middle of the car is, and the direction ahead. */
    const pose = varying(vec4(0));
    /** The strength of the lamps' images, metres from the middle to a head lamp, and how clear the air is. */
    const more = varying(vec3(0));
    m.vertexNode = Fn(() => {
      const { at, ahead, look, paint, run, size, side } = this.car();
      const corner = attribute<"vec2">("own", "vec2");
      const row = int(look).mul(models.lines).toVar();
      const head = textureLoad(models.picture, ivec2(PARTS.head, row)).xyz.toVar();
      const tail = textureLoad(models.picture, ivec2(PARTS.tail, row)).xyz.toVar();
      const sizes = textureLoad(models.picture, ivec2(int(look).add(SIZES), last)).toVar();
      const running = min(run, 1).mul(night).toVar();
      const reach = mix(vec2(4.2, 4.6), vec2(REACH.back, REACH.front), running);
      const x = corner.x.mul(mix(4.4, REACH.side, running));
      const z = mix(sizes.x.negate().sub(reach.x), sizes.x.add(reach.y), corner.y.mul(0.5).add(0.5));
      const left = vec2(ahead.y, ahead.x.negate());
      const flat = at.add(left.mul(x)).add(ahead.mul(z));
      p.assign(vec4(x, z, flat));
      // A drive lies a little higher than the road.
      const world = vec3(flat.x, mix(STREET_Y + 0.07, STREET_Y + 0.02, min(run, 1)), flat.y).toVar();
      const toEye = cameraPosition.sub(world).toVar();
      const distance = toEye.length().max(0.01).toVar();

      const middle = vec3(at.x, STREET_Y, at.y);
      const from = cameraPosition.sub(middle).toVar();
      const { fog, glare } = airTo(levels, toEye.div(distance).negate(), distance, float(0), float(0.5));
      body.assign(vec4(sizes.xyz, run.mul(size)));
      // Only one end of the car looks at the viewer.
      const seen = dot(from.xz.normalize(), ahead).toVar();
      const isFront = step(0, seen).toVar();
      lampAt.assign(vec4(mix(tail, head, isFront).xzy, isFront.mul(2).sub(1)));
      pose.assign(vec4(at, ahead));
      const gloss = glossOf(from.y.div(from.length())).mul(filmOf(weather));
      more.assign(vec3(smoothstep(0, 0.4, abs(seen)).mul(gloss), head.x, float(1).sub(fog).mul(glare)));
      const { inSun } = lightAround(this.shade, middle, vec3(0, 1, 0), float(0.8), weather.clock);
      const slope = vec2(CITY_SUN[0], CITY_SUN[2]).div(-CITY_SUN[1]);
      const blink = this.blinks(side, float(-1), paint).sub(this.blinks(side, float(1), paint));
      sun.assign(vec4(dot(slope, left), dot(slope, ahead), inSun, blink));

      return beforeRoad(mix(cameraPosition.sub(vec3(0, 900, 0)), world, step(0.02, size)));
    })();

    m.fragmentNode = Fn(() => {
      const [half, wide, tall, run] = [body.x, body.y, body.z, body.w];
      const pixel = max(abs(dFdx(p.xy)).add(abs(dFdy(p.xy))), vec2(0.01)).toVar();
      /** A soft box around a place, 1 inside it. */
      const box = (q: V2, x: F, z: F, soft: F): F => {
        const d = abs(q).sub(vec2(x, z)).toVar();
        return smoothstep(soft, soft.negate(), d.x.add(pixel.x.mul(0.2))).mul(smoothstep(soft, soft.negate(), d.y.add(pixel.y.mul(0.2))));
      };
      const under = box(p.xy, wide.add(0.12), half.add(0.1), float(0.42)).toVar();
      // The sun draws the body out on the road, away from itself.
      const slope = sun.xy.mul(tall).toVar();
      const cast = max(box(p.xy.sub(slope.mul(0.32)), wide, half, float(0.16)), box(p.xy.sub(slope.mul(0.62)), wide.mul(0.95), half.mul(0.94), float(0.2)));
      const longest = max(cast, box(p.xy.sub(slope.mul(0.9)), wide.mul(0.78), half.mul(0.72), float(0.28))).toVar();
      const dayShade = max(longest.mul(sun.z).mul(0.8), under.mul(0.6));
      const alpha = mix(dayShade, under.mul(0.72), night).toVar();

      const color = vec3(0).toVar();
      const on = min(run, 1).mul(night).toVar();
      const brake = max(run.sub(1), 0);
      const [front, back] = [p.y.sub(half).toVar(), p.y.negate().sub(half).toVar()];
      // Two beams that widen and run together, low, so that they end before they blind anyone.
      const beamWide = max(front, 0).mul(0.17).add(0.42).toVar();
      const beam = (x: F): F => exp(p.x.sub(x).div(beamWide).pow2().negate());
      const ahead = smoothstep(-0.1, 2.4, front).mul(smoothstep(21, 7, front)).mul(exp(max(front, 0).mul(-0.115)));
      const beams = beam(more.y).add(beam(more.y.negate())).mul(ahead).mul(float(0.7).div(beamWide.add(0.5)));
      color.addAssign(HEAD.mul(beams).mul(mix(0.52, 0.3, weather.wet)));
      // The red behind, that jumps up under the brake.
      const behind = smoothstep(-1.3, 0.5, back).mul(exp(max(back, 0).mul(-0.75))).mul(exp(p.x.div(wide.mul(1.15)).pow2().negate())).mul(smoothstep(10, 6, back));
      color.addAssign(TAIL.mul(behind).mul(float(0.12).add(brake.mul(0.32))));
      const blinkAt = p.xy.sub(vec2(sun.w.mul(wide.add(0.4)), 0));
      const blinks = exp(vec2(blinkAt.x, abs(blinkAt.y).sub(half)).div(vec2(0.8, 1.1)).length().pow2().negate()).mul(abs(sun.w));
      color.addAssign(AMBER.mul(blinks).mul(0.3));

      const at = vec3(p.z, STREET_Y, p.w).toVar();
      const imageOf = (side: number): F => {
        const [x, z] = [lampAt.x.mul(side), lampAt.y];
        const lamp = vec3(pose.x.add(pose.w.mul(x)).add(pose.z.mul(z)), lampAt.z.add(STREET_Y), pose.y.sub(pose.z.mul(x)).add(pose.w.mul(z)));
        return mirrorOf(at, lamp, float(LAMP_SIZE));
      };
      // The car hides the water under itself, and a long image fades before its picture ends.
      const free = p.y.mul(lampAt.w).sub(half).toVar();
      const room = mix(REACH.back, REACH.front, step(0, lampAt.w)).toVar();
      const whole = smoothstep(-0.25, 0.1, free).mul(smoothstep(room, room.mul(0.55), free)).mul(smoothstep(REACH.side, REACH.side * 0.6, abs(p.x)));
      const lamps = mix(TAIL.mul(float(0.9).add(brake.mul(1.6))), HEAD.mul(1.5), step(0, lampAt.w));
      color.addAssign(lamps.mul(imageOf(1).add(imageOf(-1))).mul(whole).mul(more.x).mul(filmOn(this.shade.clouds, p.zw)));
      const soft = max(pixel.x, pixel.y).mul(0.5).add(0.06);
      return vec4(color.mul(on).mul(more.z).mul(asphaltAt(p.zw, soft)), alpha.mul(more.z.min(1)).mul(step(0.001, body.x)));
    })();
    return m;
  }

  /** The glow around the lamps. It never gets smaller than about a pixel, so far streets do not shimmer. */
  private glow(models: ModelPicture): MeshBasicNodeMaterial {
    const { levels } = this;
    const { night } = levels;
    const m = new MeshBasicNodeMaterial();
    m.blending = AdditiveBlending;
    m.depthWrite = false;
    m.side = DoubleSide;
    const q = varying(vec2(0));
    const light = varying(vec3(0));
    m.vertexNode = Fn(() => {
      const { at, ahead, look, paint, run, size, side } = this.car();
      const own = attribute<"vec3">("own", "vec3");
      const which = own.z;
      const row = int(look).mul(models.lines).toVar();
      const head = textureLoad(models.picture, ivec2(PARTS.head, row)).xyz.toVar();
      const tail = textureLoad(models.picture, ivec2(PARTS.tail, row)).xyz.toVar();
      // 0 and 1 are the head lamps, 2 and 3 the tail lamps, 4 and 5 the indicators, front and rear.
      const isTail = step(1.5, which).mul(step(which, 3.5)).add(step(4.5, which)).toVar();
      const isBlink = step(3.5, which).toVar();
      const hand = mix(fract(which.mul(0.5)).mul(4).sub(1).negate(), side.negate(), isBlink);
      const lamp = mix(head, tail, isTail).toVar();
      const out = isBlink.mul(0.22);
      const local = vec3(lamp.x.add(out).mul(hand), lamp.y, lamp.z);
      const facing = float(1).sub(isTail.mul(2));
      const left = vec2(ahead.y, ahead.x.negate());
      const flat = at.add(left.mul(local.x)).add(ahead.mul(local.z.add(facing.mul(0.05))));
      const world = vec3(flat.x, local.y.add(STREET_Y), flat.y).toVar();
      const toEye = cameraPosition.sub(world).toVar();
      const distance = toEye.length().max(0.01).toVar();
      toEye.divAssign(distance);
      const seen = dot(vec3(ahead.x, 0, ahead.y).mul(facing), toEye).toVar();
      // Lamps reach round the corner of the car, so one sees them from the side, but not from its other end.
      const around = smoothstep(-0.45, 0.05, seen).toVar();
      const brake = max(run.sub(1), 0);
      const on = min(run, 1).mul(size);

      const usual = mix(0.34, 0.3, isTail).add(isTail.mul(brake).mul(0.12));
      const drawn = max(usual, distance.mul(0.0017)).toVar();
      const strength = usual.div(drawn).pow(1.6);
      const white = HEAD.mul(smoothstep(-0.05, 0.75, seen).mul(3.4).add(step(-0.05, seen).mul(0.55)));
      const red = TAIL.mul(smoothstep(-0.05, 0.6, seen).mul(0.75).add(0.25)).mul(around).mul(float(1.5).add(brake.mul(3.4)));
      const amber = AMBER.mul(3).mul(around).mul(this.blinks(side, float(1), paint).add(this.blinks(side, float(-1), paint)));
      const glowing = mix(mix(white, red, isTail).mul(night), amber.mul(mix(0.35, 1, night)), isBlink);
      // By day only a brake lamp and an indicator glow.
      const daily = TAIL.mul(brake).mul(1.1).mul(isTail).mul(float(1).sub(isBlink)).mul(float(1).sub(night)).mul(smoothstep(-0.05, 0.5, seen));
      const { fog, glare } = airTo(levels, toEye.negate(), distance, float(1), float(0.5));
      light.assign(glowing.add(daily).mul(strength).mul(on).mul(float(1).sub(fog)).mul(glare));
      q.assign(own.xy);
      const view = cameraViewMatrix.mul(vec4(world.add(toEye.mul(min(distance.mul(0.004), 0.5))), 1)).toVar();
      const shows = step(0.004, max(light.x, light.y));
      return cameraProjectionMatrix.mul(vec4(view.xy.add(own.xy.mul(drawn).mul(shows)), view.z, 1));
    })();
    m.fragmentNode = Fn(() => {
      const r2 = dot(q, q).toVar();
      const core = exp(r2.mul(-9));
      const halo = float(1).sub(r2).max(0);
      return vec4(light.mul(core.add(halo.mul(halo).mul(0.09))), 1);
    })();
    return m;
  }

  dispose(): void {
    for (const { picture } of this.pictures) picture.dispose();
  }
}

const LAMPS = 6;
/** Corners of `count` quads, two triangles each, from -1 to 1, and the number of the quad when there are several. */
function corner2(count: number): Float32Array {
  const six = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, -1],
    [1, 1],
    [-1, 1],
  ];
  return Float32Array.from(Array.from({ length: count }, (_, k) => six.flatMap(([x, y]) => (count === 1 ? [x, y] : [x, y, k]))).flat());
}
