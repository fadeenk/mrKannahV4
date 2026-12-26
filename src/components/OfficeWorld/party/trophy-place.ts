import { BufferGeometry, Float32BufferAttribute, LatheGeometry, Vector2, type Vector3 } from "three";
import { BALL_RADIUS } from "../../../data/office-world.ts";
import { Collider } from "../sim/collider.ts";
import { DRONE_RADIUS } from "../sim/drone.ts";
import { GOAL, slopeTriangles, type Slope } from "../sim/goal.ts";
import type { Solids } from "../sim/solids.ts";

export const TROPHY = { x: 3.195, z: -0.265, height: 0.4 } as const;

export const HULL: readonly (readonly [number, number])[] = [
  [0.067, 0],
  [0.067, 0.066],
  [0.034, 0.1],
  [0.034, 0.17],
  [0.074, 0.27],
  [0.079, TROPHY.height],
];

const TABLE_X = 3.341;
export const LID: Slope = [
  GOAL.x + GOAL.width / 2,
  TABLE_X,
  [
    [0, 0.56],
    [-0.365, 0.415],
    [-0.365, 0],
  ],
];
const BOUNCE = 0.35;
const EYE = 0.035;
const AIR = 0.012;

let body: Collider | null = null;
let lid: Collider | null = null;

function bodyCollider(): Collider {
  if (body) return body;
  const top = HULL[HULL.length - 1][1];
  const outline = [...HULL, [0, top] as const].map(([r, y]) => new Vector2(r, y));
  body = new Collider(new LatheGeometry(outline, 16).translate(TROPHY.x, 0, TROPHY.z), BOUNCE);
  return body;
}

function lidCollider(): Collider {
  lid ??= new Collider(
    new BufferGeometry().setAttribute("position", new Float32BufferAttribute(slopeTriangles(LID), 3)),
    BOUNCE,
  );
  return lid;
}

export function standSolid(solids: Solids): () => void {
  const stops = [solids.add(bodyCollider(), "drone"), solids.add(lidCollider(), "ball")];
  return () => stops.forEach((stop) => stop());
}

function clearOfBody({ x, y, z }: Vector3, reach: number, high: number): boolean {
  const widest = Math.max(...HULL.map(([r]) => r));
  return y - high > TROPHY.height || Math.hypot(x - TROPHY.x, z - TROPHY.z) > widest + reach;
}

function clearOfLid({ x, y, z }: Vector3): boolean {
  const [x0, x1, [[backZ, backY], [frontZ, frontY]]] = LID;
  const reach = BALL_RADIUS + AIR;
  if (x < x0 && y + BALL_RADIUS < GOAL.height) return true;
  if (x < x0 - reach || x > x1 + reach || z < frontZ - reach) return true;
  const slope = (backY - frontY) / (backZ - frontZ);
  return (y - frontY - (z - frontZ) * slope) / Math.hypot(1, slope) > reach;
}

export function placeIsFree({ drone, eye, ball }: { drone?: Vector3; eye?: Vector3; ball?: Vector3 }): boolean {
  return (
    (!drone || clearOfBody(drone, DRONE_RADIUS + AIR, DRONE_RADIUS + AIR)) &&
    (!eye || clearOfBody(eye, EYE + AIR, EYE + AIR)) &&
    (!ball || clearOfLid(ball))
  );
}
