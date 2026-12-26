import { BufferAttribute, CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, OneFactor, OneMinusSrcAlphaFactor, type Texture } from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  abs,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  dot,
  exp,
  float,
  Fn,
  fract,
  fwidth,
  If,
  max,
  min,
  mix,
  mod,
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
import { pixelAt } from "../render/pixel-size";
import { airTo, cloudShade, dayGlow, ROW_SUN, STREET_WARMTH, SUNLIGHT } from "./city-light";
import { LAKE_WEDGE, standOf, STREET_Y } from "./layout.ts";
import { filmOf } from "./road-light";
import { BODIES, BOULEVARD, FLAT, FLYOVERS, LAKE_DRIVE, RISE, ROADS, STREAM_LAMPS, STREAM_LANES, streamCars, streamLamps, SWAY, type Body } from "./stream-plan.ts";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V3 = Node<"vec3">;

/** What one instance is. A car's kind is one of the last three. */
const KIND = { deck: 0, lamp: 1, car: 2, bus: 3, stretched: 4 } as const;
/** Quads of one instance: flat on the road, two boxes of four faces that a viewer before the row can see, four lamps, and two of them in the water. */
const PART = { flat: 0, low: 1, high: 5, glow: 9, mirror: 13 } as const;
/** How the fragment paints a quad. */
const PAINT = { glow: 0, side: 1, panes: 2, plain: 3, road: 4, wall: 5, under: 6, water: 7 } as const;
/** The lake's water over the street, as in fountains.ts. */
const WATER = 1;
/** Drawn metres of the road in one instance. */
const PIECE = 10;

/** Paints that the sun of the desert leaves bright, and how often one sees them. */
const TINTS: readonly (readonly [number, number, number, number])[] = [
  [0.78, 0.78, 0.76, 30],
  [0.52, 0.53, 0.54, 17],
  [0.46, 0.4, 0.31, 9],
  [0.2, 0.21, 0.23, 11],
  [0.03, 0.032, 0.036, 15],
  [0.5, 0.03, 0.025, 8],
  [0.04, 0.12, 0.36, 7],
  [0.8, 0.42, 0.03, 3],
];
const BUSES: readonly (readonly [number, number, number])[] = [
  [0.72, 0.7, 0.66],
  [0.5, 0.06, 0.2],
  [0.05, 0.28, 0.34],
];

function tintOf(body: Body, seed: number): readonly number[] {
  if (body === "bus") return BUSES[Math.floor(seed * BUSES.length)];
  if (body === "stretched") return seed < 0.6 ? TINTS[4] : TINTS[0];
  let left = seed * TINTS.reduce((sum, [, , , often]) => sum + often, 0);
  return TINTS.find(([, , , often]) => (left -= often) < 0) ?? TINTS[0];
}

/** Corners of the quads in the axes of the world: -1 or 1 along X, 0 or 1 up, -1 or 1 along Z, and the quad's number. */
function corners(): { own: Float32Array; index: number[] } {
  const own: number[] = [];
  const index: number[] = [];
  const quad = (part: number, four: readonly (readonly [number, number, number])[]): void => {
    const k = own.length / 4;
    for (const [x, y, z] of four) own.push(x, y, z, part);
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const flat = [[-1, 0, 1], [1, 0, 1], [1, 0, -1], [-1, 0, -1]] as const;
  quad(PART.flat, flat);
  for (const from of [PART.low, PART.high]) {
    quad(from, [[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]]);
    quad(from + 1, [[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]]);
    quad(from + 2, [[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]]);
    quad(from + 3, [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]);
  }
  for (let k = 0; k < 6; k++) quad(PART.glow + k, [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]]);
  return { own: new Float32Array(own), index };
}

/** Everything of the stream in the order in which it is painted: from the farthest thing to the nearest. */
function streamGeometry(share: number): InstancedBufferGeometry {
  const place: number[] = [];
  const flow: number[] = [];
  const size: number[] = [];
  const tint: number[] = [];
  const cars = streamCars(share);
  ROADS.forEach((road, k) => {
    const count = Math.ceil((road.x1 - road.x0) / PIECE);
    const half = (road.x1 - road.x0) / count / 2;
    for (let i = 0; i < count; i++) {
      place.push(road.x0 + half * (i * 2 + 1), road.z, 1, KIND.deck);
      flow.push(half, 1, 1, k);
      size.push(0, road.half, 0, 0);
      tint.push(0, 0, 0, 0);
    }
    const lamps = (side: 1 | -1): void => {
      for (const { x, z } of streamLamps(road, side)) {
        place.push(x, z, side, KIND.lamp);
        flow.push(0, 1, 1, k);
        size.push(0, 0, STREAM_LAMPS.high, 0);
        tint.push(0, 0, 0, 0);
      }
    };
    lamps(1);
    for (const lane of STREAM_LANES)
      for (const car of cars) {
        if (car.lane !== lane || lane.road !== k) continue;
        const { long, wide, tall, belt } = BODIES[car.body];
        place.push(car.start, lane.z, lane.way, KIND[car.body]);
        flow.push(lane.speed, lane.wave, lane.beat, k);
        size.push(long, wide, tall, belt);
        const [r, g, b] = tintOf(car.body, car.seed);
        tint.push(r, g, b, car.seed);
      }
    if (road === BOULEVARD) lamps(-1);
  });
  const g = new InstancedBufferGeometry();
  const { own, index } = corners();
  g.setIndex(index);
  g.setAttribute("position", new BufferAttribute(new Float32Array((own.length / 4) * 3), 3));
  g.setAttribute("own", new BufferAttribute(own, 4));
  for (const [name, data] of Object.entries({ place, flow, size, tint })) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(data), 4));
  g.instanceCount = place.length / 4;
  return g;
}

const HEAD = vec3(1, 0.93, 0.8);
const TAIL = vec3(1, 0.025, 0.012);

/** Half the width of a lamp's image in the lake, so many metres toward the viewer: never less than a pixel. */
const imageWide = (along: F, pixel: F): F => max(along.mul(0.035).add(0.16), pixel);

/** Metres of the roadway over the street, as highAt() in stream-plan.ts. */
function deckHigh(x: F, road: F): F {
  const up = FLYOVERS.map((f) => smoothstep(0, 1, float(1).sub(abs(x.sub(f.x)).div(f.half)).div(1 - FLAT)));
  return mix(ROADS[0].high, ROADS[1].high, road).add(up.reduce((sum, one) => sum.add(one)).mul(RISE).mul(road));
}

/** Light of the lamps along a road at a place on it: they stand by turns on the two sides. */
const pools = (x: F, off: F): F => {
  const { gap } = STREAM_LAMPS;
  const next = (shift: number): F => abs(mod(x.div(gap).add(shift), 1).sub(0.5)).mul(gap);
  const pool = (side: number, shift: number): F => exp(next(shift).div(6.2).pow2().add(off.sub(side).div(4.4).pow2()).negate());
  return pool(2.4, 0).add(pool(-2.4, 0.5));
};

/** Slow, dense traffic at the foot of the row, all in one drawing. */
export function buildStream(levels: Levels, clouds: Texture, share: number): Mesh {
  const { night } = levels;
  const weather = weatherOf(levels);
  const { clock } = weather;
  const m = new MeshBasicNodeMaterial();
  m.name = "Stream";
  // Painted from far to near without depth: the light of the lamps is added, the bodies cover.
  m.blending = CustomBlending;
  m.blendSrc = OneFactor;
  m.blendDst = OneMinusSrcAlphaFactor;
  m.depthWrite = false;

  /** Place on the quad in metres, how it is painted, and a number that depends on it. */
  const face = varying(vec4(0));
  /** The colour of the surface in its light, and its share of the picture. */
  const shown = varying(vec4(0));
  const air = varying(vec4(0));
  /** Metres in a pixel, the glare of the day, the light of the lamps, the length of the car. */
  const more = varying(vec4(0));

  m.vertexNode = Fn(() => {
    const own = attribute<"vec4">("own", "vec4");
    const place = attribute<"vec4">("place", "vec4");
    const flow = attribute<"vec4">("flow", "vec4");
    const size = attribute<"vec4">("size", "vec4");
    const tint = attribute<"vec4">("tint", "vec4");
    const [part, kind, road, way] = [own.w, place.w, flow.w, place.z];
    const world = vec3(0).toVar();
    const n = vec3(0, 1, 0).toVar();
    const paint = float(-1).toVar();
    const spot = vec3(0).toVar();
    const light = vec3(0).toVar();
    const albedo = vec3(0.1).toVar();
    const alpha = float(1).toVar();
    const [x0, x1] = [mix(ROADS[0].x0, ROADS[1].x0, road), mix(ROADS[0].x1, ROADS[1].x1, road)];
    const isGlow = step(PART.glow - 0.5, part);
    const isMirror = step(PART.mirror - 0.5, part);
    /** Half of the size of a glowing lamp in metres. */
    const glow = float(0).toVar();

    If(kind.lessThan(KIND.deck + 0.5), () => {
      world.assign(vec3(place.x.add(own.x.mul(flow.x)), 0, place.y.add(own.z.mul(size.y))));
      const top = deckHigh(world.x, road).toVar();
      If(part.lessThan(0.5), () => {
        world.y.assign(top);
        paint.assign(PAINT.road);
        spot.assign(vec3(world.x, world.z.sub(place.y), size.y));
      }).ElseIf(abs(part.sub(PART.low + 2)).lessThan(0.5), () => {
        world.y.assign(top.mul(own.y));
        paint.assign(PAINT.wall);
        n.assign(vec3(0, 0, -1));
        albedo.assign(vec3(0.3, 0.275, 0.24));
        spot.assign(vec3(world.x, world.y, top));
      });
    })
      .ElseIf(kind.lessThan(KIND.lamp + 0.5), () => {
        const foot = deckHigh(place.x, road);
        world.assign(vec3(place.x, foot, place.y));
        If(abs(part.sub(PART.low + 2)).lessThan(0.5), () => {
          world.y.addAssign(own.y.mul(size.z));
          paint.assign(PAINT.plain);
          n.assign(vec3(0, 0, -1));
          albedo.assign(vec3(0.05));
        }).ElseIf(abs(part.sub(PART.glow)).lessThan(0.5).or(abs(part.sub(PART.mirror)).lessThan(0.5)), () => {
          world.addAssign(vec3(0, size.z, way.mul(-0.7)));
          light.assign(STREET_WARMTH.mul(vec3(1, 1.08, 1.2)).mul(6));
          glow.assign(0.26);
        });
      })
      .Else(() => {
        const s = place.x.add(flow.x.mul(clock)).toVar();
        const at = mod(s.add(sin(s.div(flow.y).add(clock.div(flow.z)).mul(Math.PI * 2)).mul(SWAY)), x1.sub(x0)).toVar();
        const x = mix(x1.sub(at), x0.add(at), step(0, way)).toVar();
        const isBus = step(abs(kind.sub(KIND.bus)), 0.5);
        const isLong = step(abs(kind.sub(KIND.stretched)), 0.5);
        const half = size.x.mul(0.5);
        // A car comes and goes at the ends of the road without a jump.
        alpha.assign(smoothstep(1, 14, at).mul(smoothstep(1, 14, x1.sub(x0).sub(at))));
        const ahead = own.x.mul(way);
        const front = step(0, ahead);
        If(part.lessThan(0.5), () => {
          const u = mix(half.negate().sub(2.2), half.add(6.5), front);
          const middle = mix(ROADS[0].z, ROADS[1].z, road);
          const edge = mix(ROADS[0].half, ROADS[1].half, road);
          const z = place.y.add(own.z.mul(1.35)).clamp(middle.sub(edge), middle.add(edge));
          world.assign(vec3(x.add(way.mul(u)), 0, z));
          world.y.assign(deckHigh(world.x, road));
          paint.assign(PAINT.under);
          spot.assign(vec3(u, z.sub(place.y), size.y));
        })
          .ElseIf(isGlow.lessThan(0.5), () => {
            const isHigh = step(PART.high - 0.5, part);
            const which = part.sub(mix(PART.low, PART.high, isHigh)).toVar();
            // The cabin: short and set back on a car, long on a stretched one, the whole body on a bus.
            const [nose, tail] = [mix(mix(0.2, 0.34, isLong), 0.5, isBus), mix(0.43, 0.5, isBus)];
            const slim = own.y.mul(float(1).sub(isBus)).mul(isHigh);
            const long = mix(half, mix(size.x.mul(tail).sub(slim.mul(0.34)), size.x.mul(nose).sub(slim.mul(0.46)), front), isHigh);
            const wide = size.y.mul(0.5).mul(float(1).sub(slim.mul(0.2)).sub(isHigh.mul(float(1).sub(isBus)).mul(0.05)));
            world.assign(vec3(x.add(own.x.mul(long)), 0, place.y.add(own.z.mul(wide))));
            const y = mix(mix(0.09, size.w, own.y), mix(size.w, size.z, own.y), isHigh);
            world.y.assign(deckHigh(world.x, road).add(y));
            n.assign(mix(mix(mix(vec3(-1, 0, 0), vec3(1, 0, 0), step(0.5, which)), vec3(0, 0, -1), step(1.5, which)), vec3(0, 1, 0), step(2.5, which)));
            n.assign(n.add(vec3(0, isHigh.mul(float(1).sub(isBus)).mul(0.5), 0)).normalize());
            const isTop = step(2.5, which);
            paint.assign(mix(mix(float(PAINT.side), float(PAINT.panes), isHigh), float(PAINT.plain), isTop));
            // On an end face there are no wheels to paint.
            const isEnd = step(which, 1.5);
            paint.assign(mix(paint, float(PAINT.plain), isEnd.mul(float(1).sub(isHigh))));
            albedo.assign(tint.rgb);
            spot.assign(vec3(mix(ahead.mul(long), own.z.mul(0.2), isEnd), y, isBus.add(isLong.mul(0.5))));
          })
          .Else(() => {
            const which = mix(part.sub(PART.glow), part.sub(PART.mirror).mul(2), isMirror).toVar();
            const isTail = step(1.5, which).toVar();
            const hand = mix(fract(which.mul(0.5)).mul(4).sub(1), 0, isMirror);
            const facing = way.mul(float(1).sub(isTail.mul(2)));
            world.assign(vec3(x.add(facing.mul(half.add(0.03))), 0, place.y.add(hand.mul(size.y).mul(0.37))));
            world.y.assign(deckHigh(world.x, road).add(mix(0.34, 0.4, isTail)).add(isBus.mul(0.1)));
            const seen = dot(vec3(facing, 0, 0), cameraPosition.sub(world).normalize());
            // From the side the light on the road and in the air still shows.
            light.assign(mix(HEAD.mul(smoothstep(-0.1, 0.9, seen).mul(8).add(2)), TAIL.mul(smoothstep(-0.1, 0.7, seen).mul(2.6).add(1.7)), isTail));
            // A slow wave of brake lights where the lane gets denser.
            const dense = sin(s.div(flow.y).add(clock.div(flow.z)).mul(Math.PI * 2).add(0.9)).negate().max(0);
            light.mulAssign(isTail.mul(dense).mul(0.6).add(1));
            glow.assign(0.2);
          });
      });

    const toEye = cameraPosition.sub(world.add(vec3(0, STREET_Y, 0))).toVar();
    const distance = toEye.length().max(0.01).toVar();
    const ray = toEye.div(distance).negate().toVar();
    const pixel = pixelAt(distance).toVar();
    const { haze, fog, glare } = airTo(levels, ray, distance, world.y.max(0), float(0.5));
    air.assign(vec4(haze, fog));
    more.assign(vec4(pixel, glare, pools(world.x, float(0)), size.x));

    const day = albedo.mul(SUNLIGHT.mul(max(dot(n, ROW_SUN), 0)).mul(cloudShade(clouds, world.xz, clock)).add(dayGlow(n, float(1))));
    const lamps = STREET_WARMTH.mul(more.z.mul(0.85).add(0.22)).mul(n.y.mul(0.5).add(0.5));
    shown.assign(vec4(mix(day, albedo.mul(lamps.add(vec3(0.03, 0.03, 0.045))), night), alpha));

    const clip = vec4(2, 2, 2, 1).toVar();
    const view = cameraViewMatrix.mul(vec4(world.x, world.y.add(STREET_Y), world.z, 1)).toVar();
    If(isMirror.greaterThan(0.5), () => {
      // The lamp once more in the lake: where the water sends it to the eye, drawn out toward it by the ripples.
      const up = world.y.sub(WATER).max(0.1);
      const flat = toEye.xz.length().toVar();
      const toward = toEye.xz.div(flat).toVar();
      const here = flat.mul(up).div(up.add(cameraPosition.y.sub(STREET_Y + WATER))).toVar();
      const along = own.y.mul(0.5).add(0.5).mul(here.mul(2.6).add(4)).toVar();
      const aside = own.x.mul(imageWide(along, pixel)).mul(2).toVar();
      const at = world.xz.add(toward.mul(along)).add(vec2(toward.y.negate(), toward.x).mul(aside)).toVar();
      const seen = vec3(at.x, WATER + STREET_Y, at.y);
      const slant = float(1).sub(ray.y.negate()).max(0);
      const power = glow.mul(slant.pow(5).mul(0.9).add(0.04)).mul(night).mul(alpha).mul(float(1).sub(road));
      shown.assign(vec4(light.mul(power), 0));
      // Metres, which run evenly over the quad. The shape follows in each pixel: seen from low, an image is 100 m long.
      face.assign(vec4(aside, along, PAINT.water, here));
      more.assign(vec4(pixel, glare, at));
      If(power.greaterThan(0.0001), () => {
        clip.assign(cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(seen.add(cameraPosition.sub(seen).mul(0.008)), 1)));
      });
    }).ElseIf(isGlow.greaterThan(0.5), () => {
      const drawn = max(glow, pixel.mul(1.6)).toVar();
      // Less than a pixel of light spreads over the smallest spot that moves without a flicker.
      const power = glow.div(drawn).pow(1.15).mul(night).mul(alpha);
      shown.assign(vec4(light.mul(power), 0));
      face.assign(vec4(own.xy, PAINT.glow, 0));
      const nearer = view.xyz.mul(float(1).sub(min(float(0.6).div(distance), 0.5)));
      If(power.greaterThan(0.001), () => {
        clip.assign(cameraProjectionMatrix.mul(vec4(nearer.xy.add(own.xy.mul(drawn).mul(2.2)), nearer.z, 1)));
      });
    }).Else(() => {
      face.assign(vec4(spot.xy, paint, spot.z));
      // A lamp post is thinner than a pixel: it gets one, and as much less weight.
      const post = step(abs(kind.sub(KIND.lamp)), 0.5);
      const slim = max(float(0.05), pixel.mul(0.5)).toVar();
      view.x.addAssign(own.x.mul(slim).mul(post).negate());
      shown.w.mulAssign(mix(1, float(0.05).div(slim), post));
      If(paint.greaterThan(-0.5), () => {
        clip.assign(cameraProjectionMatrix.mul(view));
      });
    });
    return clip;
  })();

  m.fragmentNode = Fn(() => {
    const [u, v, paint, extra] = [face.x, face.y, face.z, face.w];
    const [pixel, glare, lamp, long] = [more.x, more.y, more.z, more.w];
    const color = shown.rgb.toVar();
    const alpha = shown.a.toVar();
    const light = vec3(0).toVar();
    const is = (one: number): Node<"bool"> => abs(paint.sub(one)).lessThan(0.5);
    const lake = standOf("fountains").x;
    const box = (d: F, half: F | number, soft: F): F => smoothstep(soft, soft.negate(), abs(d).sub(half));

    If(is(PAINT.glow), () => {
      const r2 = u.mul(u).add(v.mul(v)).mul(4.84);
      light.assign(color.mul(exp(r2.mul(-1.5)).add(exp(r2.mul(-0.55)).mul(0.1))).mul(smoothstep(4.84, 3, r2)));
      alpha.assign(0);
      color.assign(vec3(0));
    })
      .ElseIf(is(PAINT.water), () => {
        const [x, z] = [more.z, more.w];
        const inLake = smoothstep(LAKE_WEDGE.half + 5, LAKE_WEDGE.half + 3, abs(x.sub(lake))).mul(step(z, LAKE_DRIVE.z - LAKE_DRIVE.half)).mul(step(LAKE_WEDGE.z0, z));
        const ripples = smoothstep(0.25, 0.75, texture(clouds, vec2(x.mul(0.04), z.mul(0.11).add(clock.mul(0.012)))).g).mul(1.2).add(0.4);
        const [here, wide] = [extra, imageWide(v, pixel).toVar()];
        const spread = mix(here.mul(0.5).add(0.4), here.mul(0.9).add(1.2), step(here, v));
        const shape = exp(u.div(wide).pow2().add(v.sub(here).div(spread).pow2()).negate());
        light.assign(color.mul(shape.div(wide)).mul(ripples).mul(inLake));
        alpha.assign(0);
        color.assign(vec3(0));
      })
      .ElseIf(is(PAINT.side), () => {
        // Wheels and the dark under the doors: their mean where they are smaller than a pixel.
        const fine = smoothstep(0.24, 0.09, pixel);
        const isBus = step(0.75, extra);
        const wheel = vec2(abs(u).sub(long.mul(mix(0.31, 0.3, isBus))), v.sub(0.17)).length();
        const round = smoothstep(pixel.mul(0.6).add(0.02), pixel.mul(-0.6).sub(0.02), wheel.sub(0.18));
        const sill = smoothstep(0.2, 0.12, v);
        color.mulAssign(float(1).sub(mix(float(0.24), round.mul(0.93), fine)).mul(float(1).sub(sill.mul(0.5))));
      })
      .ElseIf(is(PAINT.panes), () => {
        const isBus = step(0.75, extra);
        const isLong = step(0.25, extra).mul(float(1).sub(isBus));
        const fine = smoothstep(0.3, 0.1, pixel);
        const pitch = mix(mix(0.62, 0.42, isLong), 0.74, isBus);
        const post = mix(float(0.86), smoothstep(0.42, 0.36, abs(fract(u.div(pitch)).sub(0.5))), fine);
        const [low, high] = [mix(0.45, 0.72, isBus), mix(0.69, 1.55, isBus)];
        const soft = pixel.mul(0.5).add(0.01);
        const pane = post.mul(smoothstep(low.sub(soft), low.add(soft), v)).mul(smoothstep(high.add(soft), high.sub(soft), v)).toVar();
        const glass = mix(vec3(0.16, 0.24, 0.34), mix(vec3(0.035, 0.032, 0.035).mul(lamp.add(0.5)), vec3(1.05, 0.84, 0.58), isBus), night);
        color.assign(mix(color, glass, pane.mul(0.94)));
      })
      .ElseIf(is(PAINT.road), () => {
        const half = extra;
        const soft = fwidth(v).mul(0.6).add(0.02).toVar();
        const line = (at: number): F => box(abs(v).sub(at), 0.05, soft).mul(float(0.05).div(soft.max(0.05)));
        const dashes = step(fract(u.div(4.5)), 0.42);
        const marks = line(1.35).mul(dashes).mul(step(2, half)).mul(0.5);
        const middle = line(0.09).mul(vec3(0.6, 0.4, 0.09));
        const kerb = smoothstep(half.sub(0.24).sub(soft), half.sub(0.24).add(soft), abs(v));
        const base = mix(vec3(0.052, 0.054, 0.058).add(marks).add(middle), vec3(0.36, 0.34, 0.31), kerb).toVar();
        const dry = base.add(0.03).mul(SUNLIGHT.mul(ROW_SUN.y).mul(0.9).add(vec3(0.36, 0.52, 0.86)));
        const pool = pools(u, v).toVar();
        const wet = mix(0.03, 0.1, weather.wet);
        color.assign(mix(dry, base.mul(STREET_WARMTH).mul(pool.mul(2.1).add(0.16)).add(STREET_WARMTH.mul(pool).mul(wet)), night));
        alpha.assign(1);
      })
      .ElseIf(is(PAINT.wall), () => {
        const top = extra;
        // Under a flyover the wall opens between its piers.
        const pier = abs(mod(u.div(STREAM_LAMPS.gap / 2), 1).sub(0.5)).mul(STREAM_LAMPS.gap / 2);
        const soft = pixel.mul(0.6).add(0.03);
        const open = box(pier, 5, soft).mul(smoothstep(soft.negate(), soft, top.sub(0.6).sub(v))).mul(smoothstep(1.9, 2.5, top));
        alpha.assign(float(1).sub(open.mul(0.94)));
        const edge = smoothstep(top.sub(0.24).sub(soft), top.sub(0.24).add(soft), v);
        const wash = exp(top.sub(v).mul(-0.8)).mul(0.3).add(0.12);
        color.assign(mix(color.mul(edge.mul(0.5).add(0.75)), vec3(0.3, 0.275, 0.24).mul(vec3(1, 0.8, 0.58)).mul(wash).mul(edge.mul(0.6).add(0.6)), night));
      })
      .ElseIf(is(PAINT.under), () => {
        const half = long.mul(0.5);
        const shade = box(u, half, float(0.3)).mul(box(v, extra.mul(0.5), float(0.24))).mul(0.62);
        alpha.assign(shade.mul(shown.a));
        color.assign(vec3(0));
        const on = night.mul(shown.a);
        const [front, back] = [u.sub(half).toVar(), u.negate().sub(half).toVar()];
        const beams = smoothstep(-0.1, 0.5, front).mul(exp(front.max(0).mul(-0.42))).mul(exp(v.div(front.max(0).mul(0.12).add(0.42)).pow2().negate())).mul(smoothstep(6.4, 4, front));
        const red = smoothstep(-0.1, 0.2, back).mul(exp(back.max(0).mul(-1.5))).mul(exp(v.div(0.62).pow2().negate())).mul(smoothstep(2.1, 1.3, back));
        // On a wet road each lamp stands once more below itself, drawn out toward the viewer.
        const under = exp(v.min(0).mul(1.3)).mul(smoothstep(0.35, 0, v)).mul(smoothstep(-1.35, -0.8, v)).mul(filmOf(weather));
        const streak = (d: F): F => exp(d.div(max(float(0.14), pixel.mul(0.7))).pow2().negate());
        light.assign(HEAD.mul(beams.mul(0.5).add(streak(front).mul(under).mul(0.6))).add(TAIL.mul(red.mul(0.5).add(streak(back).mul(under).mul(0.7)))).mul(on));
      });
    const seen = mix(color, air.rgb, air.a).mul(alpha).add(light.mul(float(1).sub(air.a))).mul(glare);
    return vec4(seen, alpha);
  })();

  const mesh = new Mesh(streamGeometry(share), m);
  mesh.name = "Stream";
  mesh.frustumCulled = false;
  mesh.renderOrder = 1.5;
  return mesh;
}
