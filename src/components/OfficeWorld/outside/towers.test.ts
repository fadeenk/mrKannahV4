// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Color, Vector3, type BufferGeometry } from "three";
import { FacadeWriter } from "./facade-writer.ts";
import { DIRECTION, RAIL_EYE, SCALE, standOf, STREET_Y } from "./layout.ts";
import { RowShade, SHADE } from "./row-shade.ts";
import { ShapeWriter } from "./shape-writer.ts";
import { tallPlan } from "./tall-plan.ts";
import { TowersPlan, turned } from "./towers-plan.ts";
import { MODE, SIGNS, STYLE_NAMES, styleOf, styleTable, ROWS } from "./towers-styles.ts";
import { FLOORS, windowPicture, WINDOWS } from "./towers-windows.ts";

const plan = new TowersPlan();
const built = plan.build();
const [EX, EY, EZ] = RAIL_EYE;

/** Real metres that a hotel's walls reach. Published heights, or measured on pictures that are scaled on one. */
const REACH: Record<string, number> = {
  "gold-hotel": 146,
  // The teeth of its wall stand on the 72 m of the slab.
  castle: 72 + 1.1 / SCALE,
  "little-manhattan": 137,
  "green-slab": 89,
  "curved-pair": 182.9,
  "twin-glass": 186,
  "lake-hotel": 125 + 1.4 / SCALE,
  "roman-hotel": 133 - 5 / SCALE,
  "campanile-hotel": 145,
  "bronze-pair": 192,
  "red-glass": 205,
  "blue-glass": 224,
  "tall-tower": 68,
};

/** Each corner of a geometry, as degrees to the viewer's left with the pyramid on the left, and metres over the street. */
function* corners(g: BufferGeometry): Generator<{ az: number; high: number; x: number; z: number }> {
  const at = g.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const [x, z] = [at.getX(i), at.getZ(i)];
    yield { az: (Math.atan2(DIRECTION * (x - EX), z - EZ) * 180) / Math.PI, high: at.getY(i) - STREET_Y, x, z };
  }
}

test("each hotel is as high as its source says, and stands where the layout has it", () => {
  assert.deepEqual([...plan.parts.keys()], Object.keys(REACH));
  for (const [id, { from, to }] of plan.parts) {
    const own = built.standing.slice(from, to);
    const top = Math.max(...own.map(({ high }) => high));
    assert.ok(Math.abs(top - REACH[id] * SCALE) < 0.8, `the walls of ${id} reach ${(top / SCALE).toFixed(1)} real metres`);
    const { x, wide } = standOf(id);
    // The temples stand beside the lake hotel, and the hotel of the tall tower is wider than the tower.
    const room = wide / 2 + (id === "roman-hotel" ? 30 : id === "tall-tower" ? 30 : 10);
    for (const { corners: spots } of own)
      for (const [px] of spots) assert.ok(Math.abs(turned(px) - x) < room, `${id} has a wall ${Math.abs(turned(px) - x).toFixed(0)} m beside its place`);
  }
});

test("nothing low stands before the ball or the pyramid", () => {
  for (const id of ["sphere", "pyramid"]) {
    const { x, z, wide } = standOf(id);
    const middle = (Math.atan2(DIRECTION * (x - EX), z - EZ) * 180) / Math.PI;
    const half = id === "sphere" ? (Math.asin(wide / 2 / Math.hypot(x - EX, z - EZ)) * 180) / Math.PI : 0;
    // The pyramid is widest at its two near corners and at the far one on the right.
    const [from, to] =
      id === "sphere"
        ? [middle - half, middle + half]
        : [Math.atan2(DIRECTION * (x - EX) - wide / 2, z + wide / 2 - EZ), Math.atan2(DIRECTION * (x - EX) + wide / 2, z - wide / 2 - EZ)].map((a) => (a * 180) / Math.PI);
    for (const g of [built.blocks, built.shapes])
      for (const spot of corners(g)) {
        if (spot.z > z - (id === "sphere" ? 0 : wide / 2) || spot.high < 1) continue;
        assert.ok(spot.az < from + 0.15 || spot.az > to - 0.15, `${spot.high.toFixed(0)} m high at ${spot.az.toFixed(1)} degrees, z ${spot.z.toFixed(0)}, hides the ${id}`);
      }
  }
});

test("the hotel of the tall tower stands behind its legs, and no hall or plain tower stands in it", () => {
  const { from, to } = plan.parts.get("tall-tower")!;
  const own = built.standing.slice(from, to).flatMap(({ corners: c }) => c);
  const [xs, zs] = [own.map(([x]) => x), own.map(([, z]) => z)];
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const inside = built.standing.filter(({ corners: c }, i) => {
    if ([...plan.parts.values()].some((part) => i >= part.from && i < part.to)) return false;
    const [ax, az] = [c.map(([px]) => px), c.map(([, pz]) => pz)];
    return Math.max(...ax) > x0 && Math.min(...ax) < x1 && Math.max(...az) > z0 && Math.min(...az) < z1;
  });
  assert.equal(inside.length, 0);

  const { x, z } = standOf("tall-tower");
  const legs = tallPlan().geometry.getAttribute("position");
  for (let i = 0; i < legs.count; i++) {
    if (legs.getY(i) - STREET_Y > 68 * SCALE) continue;
    const [px, pz] = [turned(legs.getX(i)), legs.getZ(i)];
    for (const { corners: [a, b] } of built.standing.slice(from, to)) {
      if (px > a[0] || px < b[0]) continue;
      const wall = a[1] + ((b[1] - a[1]) * (px - a[0])) / (b[0] - a[0]);
      assert.ok(wall - pz > 1.5, `a leg at ${(px - x).toFixed(1)}, ${(pz - z).toFixed(1)} stands ${(wall - pz).toFixed(1)} m before the wall`);
    }
  }
});

test("no tower of the little skyline stands among the cones of the castle", () => {
  const part = (id: string) => {
    const { from, to } = plan.parts.get(id)!;
    return built.standing.slice(from, to);
  };
  const cones = part("castle").filter(({ corners: c, high }) => high > 12 && Math.max(...c.map(([, z]) => z)) < standOf("castle").z + 14);
  assert.ok(cones.length >= 7);
  for (const { corners: c, high } of part("little-manhattan")) {
    if (high < 12) continue;
    const [xs, zs] = [c.map(([x]) => x), c.map(([, z]) => z)];
    for (const { corners } of cones)
      for (const [x, z] of corners) assert.ok(x < Math.min(...xs) - 1 || x > Math.max(...xs) + 1 || z < Math.min(...zs) - 1.5 || z > Math.max(...zs) + 1, `a cone at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test("the temples cover no more of the lake hotel than the end of its wing", () => {
  const spots = (id: string): number[] => {
    const { from, to } = plan.parts.get(id)!;
    return built.standing.slice(from, to).flatMap(({ corners: c }) => c.map(([x, z]) => (Math.atan2(x - EX, z - EZ) * 180) / Math.PI));
  };
  assert.ok(Math.max(...spots("roman-hotel")) < Math.min(...spots("lake-hotel")) + 1.3);
});

test("the part stays inside its limits", () => {
  assert.ok(built.triangles < 60000, `${built.triangles} triangles`);
  assert.ok(built.triangles === (built.blocks.index!.count + built.shapes.index!.count) / 3);
});

test("a face looks the same way as its light, on both sides of the mirror", () => {
  const [a, b, c, n, m] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const faces = (g: BufferGeometry): number => {
    const [at, normal, index] = [g.getAttribute("position"), g.getAttribute("normal"), g.index!];
    let wrong = 0;
    for (let i = 0; i < index.count; i += 3) {
      const [p, q, r] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      a.fromBufferAttribute(at, p);
      n.subVectors(b.fromBufferAttribute(at, q), a).cross(c.subVectors(c.fromBufferAttribute(at, r), a));
      if (n.length() < 1e-4) continue;
      m.set(0, 0, 0);
      for (const k of [p, q, r]) m.add(new Vector3(normal.getX(k), normal.getY(k), normal.getZ(k)));
      if (n.normalize().dot(m.normalize()) < 0.2) wrong++;
    }
    return wrong;
  };
  assert.equal(faces(built.blocks), 0, "walls");
  const wrong = faces(built.shapes);
  assert.ok(wrong < built.shapes.index!.count / 300, `${wrong} faces of the shapes look the other way`);
  for (const mirror of [undefined, 1.5]) {
    const walls = new FacadeWriter();
    walls.quad([1, 0, 0, -1, 0, 0, -1, 1, 0, 1, 1, 0], [0, 0, -1], { style: "plain", color: new Color(1, 1, 1) }, [0, 0, 1, 0, 1, 1, 0, 1]);
    walls.quad([4, 0, 2, 4, 0, 0, 4, 1, 0, 4, 1, 2], [1, 0, 0], { style: "plain", color: new Color(1, 1, 1) }, [0, 0, 1, 0, 1, 1, 0, 1]);
    assert.equal(faces(walls.geometry(mirror)), 0, `walls, mirror ${mirror}`);
    const shapes = new ShapeWriter();
    shapes.box([0, 1], [0, 2], [0, 3], { color: new Color(1, 1, 1) });
    shapes.drum(5, 5, 0, 3, 1, 0.5, { color: new Color(1, 1, 1) });
    assert.equal(faces(shapes.geometry(mirror)), 0, `shapes, mirror ${mirror}`);
  }
});

test("every style has its rows, and its windows lie inside their cells", () => {
  assert.equal(styleTable().length, STYLE_NAMES.length * ROWS);
  for (const name of STYLE_NAMES) {
    const { pane, bay, floor, mode = "rooms" } = styleOf(name);
    assert.ok(mode in MODE && bay > 0 && floor > 0, name);
    if (!pane) continue;
    const [l, r, b, t] = pane;
    assert.ok(l >= 0 && l < r && r <= 1 && b >= 0 && b < t && t <= 1, `${name} has a window outside its cell`);
  }
  const kinds = built.blocks.getAttribute("kind");
  const used = new Set<string>();
  for (let i = 0; i < kinds.count; i++) used.add(STYLE_NAMES[Math.round(kinds.getX(i) * 255)]);
  for (const name of STYLE_NAMES) assert.ok(used.has(name) || name === "farGlass", `no wall uses the style ${name}`);
  assert.ok(SIGNS.length < 255);
});

test("most guests are out or asleep, and no window burns without a neighbour that differs little", () => {
  const { map, means } = windowPicture();
  const data = map.image.data as Uint8Array;
  let [bright, dark] = [0, 0];
  for (let i = 0; i < WINDOWS * FLOORS; i++) {
    if (data[i * 4] > 150) bright++;
    if (data[i * 4] < 26) dark++;
  }
  const all = WINDOWS * FLOORS;
  assert.ok(bright / all > 0.015 && bright / all < 0.08, `${((bright / all) * 100).toFixed(1)} % bright`);
  assert.ok(dark / all > 0.6 && dark / all < 0.9, `${((dark / all) * 100).toFixed(1)} % dark`);
  assert.ok(means.rooms > 0.03 && means.rooms < 0.12, `mean ${means.rooms}`);
  map.dispose();
});

test("a tower throws its shadow away from the sun, and no farther than its height allows", () => {
  const shade = new RowShade();
  shade.add([{ corners: [[10, 400], [-10, 400], [-10, 410], [10, 410]], high: 40 }], (x) => x);
  const shadow = shade.shadows();
  const at = (x: number, z: number): number => shadow[Math.floor((z - SHADE.z0) / SHADE.cell) * SHADE.wide + Math.floor((x - SHADE.x0) / SHADE.cell)];
  assert.equal(at(20, 405), 0, "the side to the sun lies in the light");
  assert.ok(at(-20, 408) > 28 && at(-20, 408) < 38, `ten metres behind the tower the shadow reaches ${at(-20, 408)}`);
  assert.ok(at(-85, 405) === 0, "the shadow ends");
});
