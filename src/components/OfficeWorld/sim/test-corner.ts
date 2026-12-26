import { BoxGeometry, CylinderGeometry, Vector3, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ROOM, TABLE_TOPS } from "../../../data/office-world.ts";
import { createBall, updateBall, wake, type Ball } from "./ball.ts";
import { Collider } from "./collider.ts";
import { GOAL, netSheets } from "./goal.ts";
import { Solids } from "./solids.ts";

/** For tests: the goal in its corner, and a ball to throw at it. */

export const R = 0.11;
export const FRAME = 1 / 60;
/** Where the ball starts, on the rug. */
export const HOME = new Vector3(1.48, 0.11, -1.38);
export const LEFT = GOAL.x - GOAL.width / 2;
export const RIGHT = GOAL.x + GOAL.width / 2;

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): BufferGeometry =>
  new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** Simplified: the closed room, the low shelf, the riser with its table and curtain. */
export function corner(net = netSheets()): Solids {
  const [w, h, d] = [ROOM.max[0], ROOM.max[1], -ROOM.min[2]];
  const shelf = TABLE_TOPS[1];
  const post = (x: number): BufferGeometry =>
    new CylinderGeometry(GOAL.bar, GOAL.bar, GOAL.height).translate(x, GOAL.height / 2, GOAL.mouthZ);
  const solids = new Solids();
  solids.add(
    new Collider(
      mergeGeometries([
        box(-0.1, w + 0.1, -0.1, 0, -d - 0.1, 0.1),
        box(-0.1, w + 0.1, 0, h, 0, 0.1),
        box(-0.1, w + 0.1, 0, h, -d - 0.1, -d),
        box(-0.1, 0, 0, h, -d, 0),
        box(w, w + 0.1, 0, h, -d, 0),
        box(0, w, 0, 0.085, -0.016, 0),
        box(shelf.x0, shelf.x1, 0, shelf.y, shelf.z0, 0),
        box(3.28, w, 0, 0.124, -1.32, 0),
        box(3.341, 3.869, 0.124, 0.645, -0.412, -0.128),
        box(3.305, 4.43, 0.124, 2.37, -0.1, 0),
        post(LEFT),
        post(RIGHT),
        new CylinderGeometry(GOAL.bar, GOAL.bar, GOAL.width)
          .rotateZ(Math.PI / 2)
          .translate(GOAL.x, GOAL.height, GOAL.mouthZ),
      ]),
      0.52,
    ),
  );
  solids.add(new Collider(net, 0.06), "ball");
  return solids;
}

export function roll(ball: Ball, seconds: number, among: Solids, each: () => void = () => undefined): void {
  for (let t = 0; t < seconds && !ball.resting; t += FRAME) {
    updateBall(ball, FRAME, among.forBall);
    each();
  }
}

export function thrown(at: [number, number, number], velocity: [number, number, number]): Ball {
  const ball = createBall(new Vector3(...at), R);
  ball.velocity.set(...velocity);
  wake(ball);
  return ball;
}

/** On the goal, or in a gap beside it. */
export const onTop = ({ position: { x, y, z } }: Ball): boolean => x > 2.09 && x < 3.27 && z > GOAL.mouthZ - R && y > 0.13;

/** The same numbers in every run. */
export function dice(seed: number): (from: number, to: number) => number {
  let state = seed;
  return (from, to) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return from + ((to - from) * state) / 2 ** 32;
  };
}
