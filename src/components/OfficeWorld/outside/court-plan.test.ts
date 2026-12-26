// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { drawnGeometry, solidGeometry } from "./court-geometry.ts";
import { sortLamps } from "./court-lamps.ts";
import { CourtPlan, INDOORS, MASSES } from "./court-plan.ts";
import { PART } from "./court-writer.ts";
import { STREET_Y } from "./layout.ts";
import { random } from "./random.ts";
import { reachable } from "./reach.ts";
import { SITES } from "./sites.ts";

const site = SITES.court;
const plan = new CourtPlan().build();
const drawn = drawnGeometry(plan.w.drawn);
const [at, info, index] = [drawn.getAttribute("position"), drawn.getAttribute("info"), drawn.index!];
const partOf = (vertex: number): number => Math.round(info.getX(vertex) * 255);

test("the court stays on its site, with only a few leaves over the wall", () => {
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i) - STREET_Y, at.getZ(i)];
    const spare = partOf(i) === PART.leaves ? 0.25 : 0.001;
    assert.ok(x > site.x0 - spare && x < site.x1 + spare && z > site.z0 - spare && z < site.z1 + spare, `part ${partOf(i)} at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`);
    assert.ok(y > -0.3 && y <= site.high, `part ${partOf(i)} is ${y.toFixed(2)} m high`);
  }
});

test("it keeps to its share of triangles, for the eye and for the drone", () => {
  assert.ok(index.count / 3 <= 70000, `${index.count / 3} drawn`);
  const solid = reachable(solidGeometry(plan.w.solids)).index!.count / 3;
  assert.ok(solid <= 10000, `${solid} solid`);
});

test("no place asks for many more lamps than it can hold", () => {
  assert.ok(sortLamps(plan.lamps).most <= 9);
});

test("the masses that shade the quarter stand inside the building", () => {
  for (const { x, z, high } of MASSES) assert.ok(x[0] >= site.x0 && x[1] <= site.x1 && z[0] >= site.z0 && z[1] <= site.z1 && high <= site.high);
});

test("each face winds the way its light points, so that no side of it is lit inside out", () => {
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new Vector3());
  const normal = drawn.getAttribute("normal");
  for (let i = 0; i < index.count; i += 3) {
    const [p, q, r] = [0, 1, 2].map((k) => index.getX(i + k));
    if (partOf(p) === PART.wire) continue;
    a.fromBufferAttribute(at, p);
    b.fromBufferAttribute(at, q).sub(a);
    b.cross(c.fromBufferAttribute(at, r).sub(a));
    if (b.length() < 1e-5) continue;
    n.set(0, 0, 0);
    for (const v of [p, q, r]) n.add(c.fromBufferAttribute(normal, v));
    assert.ok(b.dot(n) > 0, `part ${partOf(p)} at ${a.x.toFixed(2)}, ${(a.y - STREET_Y).toFixed(2)}, ${a.z.toFixed(2)}`);
  }
});

test("from nowhere in the air one sees into a wall or under a roof", () => {
  // Rooms without the thickness of their walls and the depth of their windows, and what lies under the slopes.
  const rooms = INDOORS.flatMap(({ x, z, y, roof }) => {
    const inner = (by: number, low: number, high: number): Box3 => new Box3(new Vector3(x[0] + by, low + STREET_Y, z[0] + by), new Vector3(x[1] - by, high + STREET_Y, z[1] - by));
    return [inner(0.4, y[0] + 0.1, y[1] - 0.12), ...(roof ? [inner(1.2, y[1] - 0.12, y[1] + 0.4)] : [])];
  });
  const tree = new MeshBVH(drawn);
  const rnd = random(77);
  const [from, to, enters] = [0, 1, 2].map(() => new Vector3());
  const ray = new Ray();
  const seen: string[] = [];
  const say = (p: Vector3): string => `${p.x.toFixed(2)} ${(p.y - STREET_Y).toFixed(2)} ${p.z.toFixed(2)}`;
  for (let n = 0; n < 60000; n++) {
    // Around the site and over it, and in the patio.
    if (n % 4 === 0) from.set(-57 + rnd() * 25, STREET_Y + 0.6 + rnd() * 11, 57.8 + rnd() * 12);
    else {
      const a = rnd() * Math.PI * 2;
      from.set((site.x0 + site.x1) / 2 + Math.cos(a) * 42, STREET_Y + 0.6 + rnd() ** 1.5 * 24, (site.z0 + site.z1) / 2 + Math.sin(a) * 28);
    }
    const { min, max } = rooms[n % rooms.length];
    to.set(...(["x", "y", "z"] as const).map((k) => min[k] + rnd() * (max[k] - min[k])) as [number, number, number]);
    ray.set(from, to.sub(from).normalize());
    let inside = Infinity;
    for (const room of rooms) if (!room.containsPoint(from) && ray.intersectBox(room, enters)) inside = Math.min(inside, enters.distanceTo(from));
    const hit = tree.raycastFirst(ray, 2);
    if (inside < (hit?.distance ?? Infinity)) seen.push(`${say(ray.at(inside, enters))} from ${say(from)}`);
  }
  if (process.env.COURT_HOLES) console.log(seen.length, seen.join("\n"));
  assert.ok(seen.length === 0, `${seen.length}: ${seen.slice(0, 5).join("; ")}`);
});
