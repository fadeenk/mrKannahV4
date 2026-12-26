import { Vector2, Vector3, Vector4 } from "three";
import type { Node } from "three/webgpu";
import { abs, clamp, dot, float, Fn, If, max, min, mix, select, smoothstep, uniform, vec2, vec3 } from "three/tsl";
import { BENCH, DOOR, LAMP, SPRING } from "./tiny-door-plan.ts";

/**
 * The light that falls out of the tiny door, worked out at any point outdoors. It stands alone, because the light
 * of the whole balcony adds it (outside/balcony-light.ts, outside/balcony-dress.ts). The unit is that of the light
 * maps, in which a point lamp of P watts gives a white surface P / (2 pi d)^2.
 */

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** What stands open and shines. tiny-door.ts writes it each frame; with no power it costs one comparison. */
export const doorLight = {
  /** Watts of the lamp in the little room; 0 while the door is shut. */
  power: uniform(0),
  /** How far the door stands open, 0 to 1. */
  open: uniform(0),
  /** How much more the lamp counts outdoors, at a hand's width from it. */
  outside: uniform(1),
  /** Where the edge of the leaf ends the light: an x on the plane of the lip. Light passes right of it. */
  from: uniform(0),
  /** Where the robot stands, x and z, for its shadow. */
  robot: uniform(new Vector2(0, -10)),
  /** Shoulder and hand of the arm that waves, as `inShadowPlane` gives them. */
  arm: uniform(new Vector4()),
};

const watts = 1 / (4 * Math.PI * Math.PI);
const LAMP_RADIUS = 0.0035;
/** Linear colour of the lamp, and of what the lit room sends back. */
export const LAMPLIGHT = [1, 0.6, 0.27] as const;
const ROOMLIGHT = [1, 0.52, 0.2] as const;
/** Light of the whole bright doorway, as a share of the lamp's: more than the walls really give back. */
const DOORWAY = 0.011;
/** The light ends this far from the door, metres. */
const REACH = 1.7;

const lamp = vec3(...LAMP);

/** Metres to the edge of the doorway in its own plane, below 0 in the clear. */
const toFrame = (x: F, y: F): F => {
  const over = max(y.sub(DOOR.sill + SPRING), 0);
  return max(vec2(x.sub(DOOR.x), over).length().sub(DOOR.half), float(DOOR.sill).sub(y));
};

const toBox = (p: V2, x: number, y: number, halfX: number, halfY: number, round: number): F => {
  const q = abs(p.sub(vec2(x, y))).sub(vec2(halfX - round, halfY - round)).toVar();
  return max(q, vec2(0)).length().add(min(max(q.x, q.y), 0)).sub(round);
};

const toLimb = (p: V2, a: V2, b: V2, radius: number): F => {
  const way = b.sub(a).toVar();
  const from = p.sub(a).toVar();
  const along = clamp(dot(from, way).div(max(dot(way, way), 1e-9)), 0, 1);
  return from.sub(way.mul(along)).length().sub(radius);
};

/** Metres to the outline of the robot as the lamp sees it: across, and up from the sill (tiny-robot.ts). */
const toRobot = (p: V2): F => {
  const { arm } = doorLight;
  const body = min(toBox(p, 0, 0.022, 0.0155, 0.014, 0.007), toBox(p, 0, 0.008, 0.0185, 0.008, 0.003));
  const head = min(toBox(p, 0, 0.0535, 0.0195, 0.0125, 0.009), toLimb(p, vec2(0, 0.065), vec2(0, 0.0775), 0.0014));
  return min(min(body, head), toLimb(p, vec2(arm.xy), vec2(arm.zw), 0.003));
};

/** How much of the lamp gets past the robot to a point, 0 to 1. */
export const pastRobot = (at: V3): F => {
  const toIt = doorLight.robot.sub(lamp.xz).toVar();
  const away = max(toIt.length(), 1e-3).toVar();
  const ahead = toIt.div(away).toVar();
  const way = at.sub(lamp).toVar();
  // The outline stands upright through the middle of the robot and faces the lamp.
  const forward = dot(way.xz, ahead).toVar();
  const share = away.div(max(forward, 1e-4)).toVar();
  const hit = way.mul(share).toVar();
  const seen = vec2(ahead.x.mul(hit.z).sub(ahead.y.mul(hit.x)), hit.y.add(LAMP[1] - DOOR.sill));
  const soft = share.oneMinus().max(0).mul(LAMP_RADIUS).add(0.0005).toVar();
  const shade = smoothstep(soft, soft.negate(), toRobot(seen)).mul(smoothstep(1, 0.94, share)).mul(smoothstep(0, 0.02, forward));
  return shade.mul(0.97).oneMinus();
};

/** Where a point is on the plane of the robot's outline: the same sum as in `pastRobot`. */
export function inShadowPlane(point: Vector3, robot: { x: number; z: number }, out: Vector2): Vector2 {
  const [x, y, z] = LAMP;
  const away = Math.hypot(robot.x - x, robot.z - z);
  const [aheadX, aheadZ] = [(robot.x - x) / away, (robot.z - z) / away];
  const [wayX, wayY, wayZ] = [point.x - x, point.y - y, point.z - z];
  const share = away / Math.max(wayX * aheadX + wayZ * aheadZ, 1e-4);
  return out.set((aheadX * wayZ - aheadZ * wayX) * share, wayY * share + y - DOOR.sill);
}

/** Where the edge of the leaf ends the light at this angle, for `from`. */
export function leafEnds(angle: number): number {
  const z = DOOR.hingeZ - DOOR.leaf * Math.sin(angle);
  const x = DOOR.hingeX + DOOR.leaf * Math.cos(angle);
  // Once the edge is level with the lamp, no light passes left of the leaf any more, and all of it right.
  if (z <= LAMP[2] + 0.002) return -10;
  return LAMP[0] + ((x - LAMP[0]) * (DOOR.lip - LAMP[2])) / (z - LAMP[2]);
}

/** Straight light of the lamp on a surface at `at` that faces `n`, with nothing in its way. */
export const lampLight = (at: V3, n: V3): V3 => {
  const to = lamp.sub(at).toVar();
  const d2 = dot(to, to).toVar();
  const facing = clamp(dot(n, to).div(max(d2, 1e-6).sqrt()).add(0.04).div(1.04), 0, 1);
  return vec3(...LAMPLIGHT).mul(doorLight.power.mul(watts)).mul(facing).div(d2.add(1.5e-4));
};

/** How much of the lamp comes through the doorway to a point, 0 to 1. */
const through = (at: V3): F => {
  const share = clamp(float(DOOR.lip - LAMP[2]).div(max(at.z.sub(LAMP[2]), 1e-4)), 0, 1).toVar();
  const hit = mix(lamp, at, share).toVar();
  const soft = share.oneMinus().mul(LAMP_RADIUS).add(0.0004).toVar();
  const clear = smoothstep(soft, soft.negate(), toFrame(hit.x, hit.y).sub(0.0006));
  const past = smoothstep(soft.negate(), soft, hit.x.sub(doorLight.from));
  // The step ends before the deck begins, which lies a little lower.
  const edge = clamp(float(DOOR.edge - LAMP[2]).div(max(at.z.sub(LAMP[2]), 1e-4)), 0, 1);
  const over = select(at.z.greaterThan(DOOR.edge), smoothstep(-0.0008, 0.0008, mix(lamp.y, at.y, edge).sub(DOOR.sill)), float(1));
  return clear.mul(past).mul(over);
};

/** The light of the open tiny door on a surface at `at` that faces `n`. */
export const tinyDoorLightAt = Fn(([at, n]: [V3, V3]) => {
  const light = vec3(0).toVar();
  const to = vec3(DOOR.x, DOOR.sill + 0.058, DOOR.lip).sub(at).toVar();
  const d2 = dot(to, to).toVar();
  If(doorLight.power.greaterThan(0).and(at.z.greaterThan(DOOR.hingeZ - 0.006)).and(d2.lessThan(REACH * REACH)), () => {
    const straight = lampLight(at, n).mul(through(at)).mul(pastRobot(at));
    // The bright room behind the doorway, as one soft source.
    const far = max(d2, 1e-6).sqrt().toVar();
    const facing = clamp(dot(n, to).div(far).add(0.12).div(1.12), 0, 1).mul(clamp(to.z.negate().div(far), 0, 1));
    const soft = vec3(...ROOMLIGHT).mul(doorLight.power.mul(doorLight.open).mul(DOORWAY)).mul(facing).div(d2.add(0.0028));
    // Beyond that it fades with the distance and not with its square, or nobody would see it lie on the deck.
    const lasts = lamp.sub(at).length().mul(10);
    light.assign(straight.add(soft).mul(doorLight.outside).mul(lasts).mul(smoothstep(REACH * REACH, REACH, d2)));
  });
  return light;
});

/** Metres from a wall over which its corner grows dark. */
const CORNER = 0.034;
const corner = (a: F, b: F, along: F): F => {
  const near = smoothstep(0, CORNER, min(a, b).max(0)).mul(0.62).add(0.38);
  // A wall is not in its own corner.
  return mix(near, float(1), smoothstep(0.5, 0.9, along.abs()));
};

type Walls = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };

/** Light inside the little room, which nothing else in the world lights. `sky` is what looks in at the door. */
export const roomLight = (at: V3, n: V3, walls: Walls, sky: V3): V3 =>
  Fn(() => {
    const { x0, x1, y0, y1, z0, z1 } = walls;
    const shut = corner(at.x.sub(x0), float(x1).sub(at.x), n.x)
      .mul(corner(at.y.sub(y0), float(y1).sub(at.y), n.y))
      .mul(corner(at.z.sub(z0), float(z1).sub(at.z), n.z));
    // The bench keeps the lamp off the floor below it.
    const way = lamp.sub(at).toVar();
    const top = DOOR.sill + BENCH.high;
    const cross = at.add(way.mul(clamp(float(top).sub(at.y).div(max(way.y, 1e-4)), 0, 1))).toVar();
    const onBench = smoothstep(-0.0012, 0.0012, cross.x.sub(BENCH.x0))
      .mul(smoothstep(-0.0012, 0.0012, cross.z.sub(BENCH.z0)))
      .mul(smoothstep(0.0012, -0.0012, cross.z.sub(BENCH.z1)))
      .mul(smoothstep(0.0004, 0.002, float(top).sub(at.y)));
    // The cap over the globe keeps the ceiling and the top of the walls darker.
    const up = way.y.negate().div(max(way.length(), 1e-4));
    const capped = smoothstep(0.75, 0.3, up).mul(0.9).add(0.1);
    const straight = lampLight(at, n).mul(onBench.mul(0.94).oneMinus()).mul(pastRobot(at)).mul(capped);
    const given = vec3(...ROOMLIGHT).mul(doorLight.power.mul(2.1)).mul(n.y.mul(-0.12).add(1)).mul(shut);

    const to = vec3(DOOR.x, DOOR.sill + 0.062, DOOR.lip).sub(at).toVar();
    const d2 = dot(to, to).toVar();
    const far = max(d2, 1e-6).sqrt().toVar();
    const facing = clamp(dot(n, to).div(far).add(0.1).div(1.1), 0, 1).mul(clamp(to.z.div(far), 0, 1));
    const day = sky.mul(doorLight.open).mul(facing.mul(0.0028).div(d2.add(0.0028)));
    return straight.add(given).add(day);
  })();
