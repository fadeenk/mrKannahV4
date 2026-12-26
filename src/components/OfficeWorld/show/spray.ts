import { InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, type Texture } from "three";
import { Mesh, type Node } from "three/webgpu";
import {
  attribute,
  cameraPosition,
  cameraViewMatrix,
  cameraWorldMatrix,
  clamp,
  exp,
  float,
  floor,
  Fn,
  fract,
  max,
  mix,
  positionGeometry,
  sin,
  smoothstep,
  step,
  texture,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { fountainsOf } from "../outside/fountains";
import { WATER_Y, lakeMiddle } from "../outside/lake-plan.ts";
import { random } from "../outside/random.ts";
import type { Levels } from "../render/levels";
import { pixelAt } from "../render/pixel-size";
import { flight, launched, type Hands } from "./flight";
import { airTime, GROUPS, speedFor, type Jet, type JetGroup } from "./jets.ts";
import type { Roll } from "./roll.ts";
import { BODY } from "./streams";
import { litWater, waterMaterial } from "./water-light";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V4 = Node<"vec4">;

/** What one small square shows: a torn piece of falling water, a single drop, mist that drifts, a ring on the lake. */
const KIND = { veil: 0, drop: 1, mist: 2, ring: 3 } as const;

/** How many of each a jet of 240 has. */
const MANY: Record<JetGroup, readonly [veil: number, drop: number, mist: number, ring: number]> = {
  line: [12, 16, 0, 4],
  outer: [14, 18, 0, 5],
  inner: [22, 24, 1, 5],
  crown: [38, 34, 3, 8],
  centre: [72, 60, 6, 12],
  left: [22, 24, 1, 5],
  right: [22, 24, 1, 5],
};

const hash = (v: F): F => fract(sin(v).mul(43758.5453));

/** All loose water in one draw. Each square lives one flight after another, and the clock alone says where it is. */
export function buildSpray(levels: Levels, jets: readonly Jet[], roll: Roll, hands: Hands): Mesh {
  const { lamp, clouds } = fountainsOf(levels);
  const noise = clouds as Texture;
  const { x: ox, z: oz } = lakeMiddle();
  const rnd = random(97);
  const more = Math.sqrt(240 / jets.length);
  const nozzle: number[] = [];
  const make: number[] = [];
  jets.forEach(({ group, x, z }, row) => {
    const life = airTime(speedFor(BODY[group].most));
    MANY[group].forEach((many, kind) => {
      const count = Math.round(many * more);
      for (let k = 0; k < count; k++) {
        nozzle.push(ox + x, oz + z, (row + 0.5) / jets.length, kind === KIND.mist ? life + 3 : life);
        // High water comes apart into bigger pieces.
        make.push(kind + GROUPS.indexOf(group) * 4, (k + rnd()) / count, rnd() * 6 + 0.1, more * Math.sqrt(BODY[group].most / 22));
      }
    });
  });
  const quad = new PlaneGeometry(2, 2);
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.getAttribute("position"));
  geometry.setAttribute("nozzle", new InstancedBufferAttribute(new Float32Array(nozzle), 4));
  geometry.setAttribute("make", new InstancedBufferAttribute(new Float32Array(make), 4));
  geometry.instanceCount = nozzle.length / 4;

  const place = attribute<"vec4">("nozzle", "vec4") as V4;
  const own = attribute<"vec4">("make", "vec4") as V4;
  const cell = varying(positionGeometry.xy) as unknown as V2;
  /** How much it covers, its kind, a number of its own, its age from 0 to 1. */
  const look = varying(vec4(0)) as unknown as V4;
  const light = varying(vec4(0)) as unknown as V4;
  const at = varying(vec3(0)) as unknown as Node<"vec3">;

  const m = waterMaterial("FountainSpray");
  m.positionNode = Fn(() => {
    const group = floor(own.x.div(4)).toVar();
    const kind = own.x.sub(group.mul(4)).toVar();
    const [isDrop, isMist, isRing] = [KIND.drop, KIND.mist, KIND.ring].map((k) => step(kind.sub(k).abs(), 0.5).toVar());
    const life = place.w;
    const turn = hands.now.div(life).add(own.y).toVar();
    const flightNo = floor(turn).toVar();
    const one = hash(flightNo.mul(12.9898).add(own.z.mul(78.233))).toVar();
    const two = hash(flightNo.mul(39.346).add(own.z.mul(11.135)).add(one.mul(3))).toVar();
    const three = hash(two.mul(91.7).add(one.mul(47.3)).add(own.z)).toVar();
    const old = fract(turn).mul(life).toVar();
    const moment = hands.now.sub(old).toVar();
    const launch = launched(roll.texture, roll.width, hands, place.z, moment).toVar();

    // Water peels off all the way up, so some of it turns over far below the top.
    const weaker = mix(float(1), one.mul(one).mul(0.4).oneMinus(), mix(1, 0, isRing)).toVar();
    launch.x.mulAssign(weaker);
    const drop = flight(launch, old);
    const { climb, down } = drop;
    const angle = two.mul(Math.PI * 2).toVar();
    const aside = vec2(sin(angle.add(Math.PI / 2)), sin(angle)).toVar();
    // It spreads with the time in the air, and the light wind of the evening takes it along.
    const loose = old.mul(mix(0.1, 0.24, isDrop)).add(down.mul(0.36)).mul(three.mul(0.9).add(0.25));
    const wind = down.mul(down).mul(0.07).add(down.mul(0.12)).mul(isRing.oneMinus());
    const centre = drop.at.add(vec3(place.x, WATER_Y, place.y)).add(vec3(aside.x.mul(loose).add(wind), 0, aside.y.mul(loose))).toVar();

    // Mist leaves the falling water, sinks slowly and grows.
    const fog = smoothstep(climb.mul(0.7), climb.add(1.2), old).mul(smoothstep(life, life.sub(3), old)).mul(isMist).toVar();
    centre.y.addAssign(isMist.mul(down.mul(down).mul(0.35).min(down.mul(4))));
    centre.x.addAssign(isMist.mul(down).mul(0.75));

    // A ring starts when its water is back on the lake.
    const fall = launch.x.mul(launch.x).div(12 * 7.5).add(0.9).toVar();
    const lies = old.sub(climb).sub(fall).toVar();
    const spreads = clamp(lies.div(1.5), 0, 1).toVar();
    const landed = drop.at.xz.add(vec2(place.x, place.y)).add(aside.mul(three.mul(2.4)));
    const lake = vec3(landed.x, WATER_Y + 0.12, landed.y);
    const showsRing = step(0, lies).mul(step(lies, 1.5)).mul(spreads.oneMinus()).mul(isRing);

    const toEye = centre.sub(cameraPosition).toVar();
    const distance = toEye.length().toVar();
    const pixel = pixelAt(distance).toVar();
    const falls = smoothstep(0, 0.8, down).toVar();
    const veil = mix(0.3, 0.85, falls).add(down.mul(0.26)).mul(three.mul(0.7).add(0.65)).mul(own.w);
    const wide = mix(mix(veil, three.mul(0.035).add(0.03), isDrop), fog.mul(2.2).add(2).add(down.mul(0.45)), isMist).toVar();
    const least = pixel.mul(mix(0.8, 0.62, isDrop));
    const drawn = max(wide, least).toVar();
    // A drop is drawn as long as it flies in one picture, so it reads as a streak of light.
    const viewSpeed = cameraViewMatrix.mul(vec4(drop.speed, 0)).xy.toVar();
    const fast = viewSpeed.length().toVar();
    const ahead = viewSpeed.div(max(fast, 0.01)).toVar();
    const long = mix(drawn.mul(mix(1.25, 1.7, falls)), max(fast.mul(0.02), drawn), isDrop).toVar();
    const flies = mix(ahead, vec2(0, 1), mix(smoothstep(4, 0.5, fast), 1, isMist)).normalize().toVar();
    const corner = positionGeometry.xy.toVar();
    const onScreen = flies.mul(corner.y.mul(mix(long, drawn, isMist))).add(vec2(flies.y, flies.x.negate()).mul(corner.x.mul(drawn))).toVar();
    // From the axes of the picture back into the world.
    const right = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz;
    const above = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    const flat = lake.add(vec3(corner.x, 0, corner.y).mul(spreads.mul(1.5).add(0.25)));
    const upright = centre.add(right.mul(onScreen.x)).add(above.mul(onScreen.y));

    const over = smoothstep(-0.2, 0.7, centre.y.sub(WATER_Y));
    const young = smoothstep(0.3, 0.8, old.div(max(climb, 0.1)));
    const covers = wide.div(drawn);
    const veilShows = young.mul(exp(down.mul(-0.36))).mul(0.42).mul(covers.mul(covers));
    const dropShows = young.mul(exp(down.mul(-0.16))).mul(covers).mul(0.95);
    const shows = mix(mix(mix(veilShows, dropShows, isDrop).mul(over), fog.mul(0.04), isMist), showsRing.mul(0.5), isRing).mul(launch.w).toVar();
    look.assign(vec4(shows, kind, three.add(one), spreads));
    light.assign(vec4(lamp(group).rgb, two));
    at.assign(mix(upright, flat, isRing));
    // A square that shows nothing shrinks to a point and costs no pixels.
    return mix(mix(centre, lake, isRing), at, step(0.004, shows));
  })();

  m.fragmentNode = Fn(() => {
    const [isDrop, isMist, isRing] = [KIND.drop, KIND.mist, KIND.ring].map((k) => step(look.y.sub(k).abs(), 0.5));
    const d = cell.length().toVar();
    const torn = texture(noise, cell.mul(vec2(0.055, 0.035)).add(vec2(look.z.mul(7), light.w.mul(5)))).g.toVar();
    const round = smoothstep(1, 0.1, d).toVar();
    const veil = round.mul(smoothstep(0.3, 0.75, torn.add(round.mul(0.22)))).mul(1.3);
    const drop = smoothstep(1, 0.35, d);
    const mist = round.mul(round).mul(torn.add(0.35));
    const ring = smoothstep(0.22, 0.04, d.sub(0.82).abs()).add(smoothstep(0.2, 0.02, d.sub(0.45).abs()).mul(0.5)).mul(torn.mul(0.8).add(0.5));
    const alpha = clamp(mix(mix(mix(veil, drop, isDrop), mist, isMist), ring, isRing).mul(look.x), 0, 1).toVar();
    const share = mix(mix(torn.mul(1.1).add(0.22), light.w.mul(light.w).mul(1.1).add(0.75), isDrop), float(0.7), isMist);
    return litWater(levels, at, light.rgb, share, isDrop.mul(0.8), alpha);
  })();

  const mesh = new Mesh(geometry, m);
  mesh.name = "FountainSpray";
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return mesh;
}
