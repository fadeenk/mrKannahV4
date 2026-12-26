import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

/** Distance between the posts of the curtain, and its height, metres. */
const STEP = 4;
const HEIGHT = 19;
const ROWS = 3;

/** The curtain of light along the way, from the street on. `lane` holds metres along the way and height 0 to 1. */
export function trailGeometry(way: { point: (distance: number, out: Vector3) => unknown; street: number; length: number }): BufferGeometry {
  const position: number[] = [];
  const lane: number[] = [];
  const index: number[] = [];
  const p = new Vector3();
  // Past the first round of the slow circles the light would only lie on itself.
  const from = way.street + 40;
  const posts = Math.floor((way.length - 230 - from) / STEP);
  for (let i = 0; i <= posts; i++) {
    const s = from + i * STEP;
    way.point(s, p);
    for (let r = 0; r <= ROWS; r++) {
      const v = r / ROWS;
      position.push(p.x + v * v * 4, p.y - 2 + v * HEIGHT, p.z + v * 3);
      lane.push(s, v);
    }
  }
  for (let i = 0; i < posts; i++)
    for (let r = 0; r < ROWS; r++) {
      const a = i * (ROWS + 1) + r;
      const b = a + ROWS + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(position, 3));
  g.setAttribute("lane", new Float32BufferAttribute(lane, 2));
  g.setIndex(index);
  return g;
}
