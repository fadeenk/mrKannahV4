// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { OPENING_VIEW, WINDOW } from "../../../data/office-world.ts";
import { HeightMap } from "./city-map.ts";
import { sideBySide } from "./floor.ts";
import { lightOf, NEAR_STREETS, type Lamp } from "./lamp-map.ts";
import { STREET_Y } from "./layout.ts";
import { inOpeningView } from "./opening-view.ts";
import { drives, EYES, GARAGE, LOW, PLOT, quarterLots } from "./quarter-lots.ts";
import { buildQuarter, SIGN_FREE } from "./quarter-plan.ts";
import { lotsInReach, roadSolids, solidsOf, type Shape } from "./quarter-solids.ts";
import { LIT, SURFACE } from "./quarter-writer.ts";
import { toIsland } from "./road-island.ts";
import { SIGN } from "./sign-plan.ts";
import { OPEN_AIR, SITES } from "./sites.ts";
import { STREET_LAMPS, streetPictures } from "./street-lamps.ts";
import { GRID, LAMP, LANES } from "./traffic-roads.ts";

const { plan, solid, plants, triangles } = buildQuarter(new HeightMap());
const position = solid.getAttribute("position").array as Float32Array;
const normal = solid.getAttribute("normal").array as Int8Array;
const tone = solid.getAttribute("tone").array as Uint8Array;
const info = solid.getAttribute("info").array as Float32Array;
const index = solid.getIndex()!.array as Uint32Array;
const lots = quarterLots();

/** Metres from a place to the nearest road's middle, less half its width: below zero on the asphalt. */
function toRoad(x: number, z: number): number {
  const [i, j] = [Math.round((x - GRID.x) / GRID.dx), Math.round((z - GRID.z) / GRID.dz)];
  const avenue = Math.abs(x - GRID.x - i * GRID.dx) - (i === 0 ? LANES.boulevard : LANES.avenue).half;
  return Math.min(avenue, Math.abs(z - GRID.z - j * GRID.dz) - LANES.street.half);
}

const onLot = (x: number, z: number): boolean => lots.some((lot) => Math.abs(x - lot.x) < lot.wide / 2 && (z - lot.z) * lot.into > 0 && (z - lot.z) * lot.into < lot.deep);

test("street lamps stand on the walk and hang over the road, never over a yard", () => {
  assert.ok(STREET_LAMPS.length > 100, `${STREET_LAMPS.length} lamps`);
  for (const { x, z, head } of STREET_LAMPS) {
    const where = `the lamp at ${x.toFixed(1)}, ${z.toFixed(1)}`;
    assert.ok(toRoad(x, z) > 0 && toRoad(x, z) < GRID.walk, `${where} stands beside the walk`);
    assert.ok(toRoad(head.x, head.z) < -1, `the head of ${where} hangs beside the road`);
    assert.ok(!onLot(x, z) && !onLot(head.x, head.z), `${where} reaches over a yard`);
  }
});

test("the light on the ground is brightest under the head of each street lamp", () => {
  const { data } = streetPictures().near.image as { data: Uint8Array };
  const { x0, z0, span, size } = NEAR_STREETS;
  const cell = span / size;
  let checked = 0;
  for (const { head } of STREET_LAMPS) {
    const [ci, ck] = [(head.x - x0) / cell - 0.5, (head.z - z0) / cell - 0.5];
    if (Math.min(ci, ck) < 20 || Math.max(ci, ck) > size - 20) continue;
    // Each place belongs to the lamp that hangs nearest.
    const others = STREET_LAMPS.filter((other) => other.head !== head && Math.hypot(other.head.x - head.x, other.head.z - head.z) < 40).map((other) => [(other.head.x - x0) / cell - 0.5, (other.head.z - z0) / cell - 0.5]);
    let best = { light: -1, away: 0 };
    for (let k = Math.round(ck) - 16; k <= ck + 16; k++)
      for (let i = Math.round(ci) - 16; i <= ci + 16; i++) {
        const light = data[(k * size + i) * 4];
        const away = Math.hypot(i - ci, k - ck) * cell;
        if (others.some(([a, b]) => Math.hypot(i - a, k - b) * cell < away)) continue;
        if (light > best.light || (light === best.light && away < best.away)) best = { light, away };
      }
    assert.ok(best.away <= 0.5, `the pool of the lamp over ${head.x.toFixed(1)}, ${head.z.toFixed(1)} lies ${best.away.toFixed(2)} m beside it`);
    assert.ok(best.light < 255, "the picture is full, so the pool has no top");
    checked++;
  }
  assert.ok(checked > 40, `${checked} lamps checked`);
});

test("a lamp is drawn at each place of the list, at the height of the heads", () => {
  const heads: [number, number][] = [];
  for (let i = 0; i < position.length / 3; i++)
    if (info[i * 4] === SURFACE.lamp && Math.abs(position[i * 3 + 1] - STREET_Y - LAMP.high) < 0.2) heads.push([position[i * 3], position[i * 3 + 2]]);
  for (const { head } of STREET_LAMPS) assert.ok(heads.some(([x, z]) => Math.hypot(x - head.x, z - head.z) < 0.5), `nothing shines over ${head.x.toFixed(1)}, ${head.z.toFixed(1)}`);
});

/** Place of the brightest point of a lamp's light, metres from the lamp. */
function brightest(lamp: Lamp): [number, number] {
  let best = { light: 0, x: 0, z: 0 };
  for (let x = -1.5; x <= 1.5; x += 0.05)
    for (let z = -1.5; z <= 1.5; z += 0.05) {
      const light = lightOf(lamp, x, z);
      if (light > best.light + 1e-6 || (light > best.light - 1e-6 && Math.hypot(x, z) < Math.hypot(best.x, best.z))) best = { light, x, z };
    }
  return [best.x, best.z];
}

test("the light of porches, lit windows, pools and garden lamps lies at the thing that shines", () => {
  /** What shines, from above: x from and to, z from and to. */
  const shining: number[][] = [];
  for (let t = 0; t < index.length; t += 3) {
    const i = index[t];
    const kind = info[i * 4];
    const shines = kind === SURFACE.lamp || (kind === SURFACE.water && info[i * 4 + 3] === 1) || (kind === SURFACE.opening && info[i * 4 + 3] % 4 !== LIT.dark);
    if (!shines) continue;
    const corners = [index[t], index[t + 1], index[t + 2]];
    const [xs, zs] = [corners.map((c) => position[c * 3]), corners.map((c) => position[c * 3 + 2])];
    shining.push([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]);
  }
  assert.ok(plan.lamps.length > 150, `${plan.lamps.length} lamps at the houses`);
  for (const lamp of plan.lamps) {
    // Lamps on strings light a wide field; its middle is what counts.
    if (lamp.halfX && lamp.halfZ && lamp.high > 0.5) continue;
    // What hangs on the far side of a house shines on the ground there, but is not drawn.
    const { nx = 0, nz = 0 } = lamp;
    if ((nz > 0.5 && lamp.z > EYES.z1) || (nz < -0.5 && lamp.z < EYES.z0) || (nx > 0.5 && lamp.x > EYES.x1) || (nx < -0.5 && lamp.x < EYES.x0)) continue;
    const [dx, dz] = brightest(lamp);
    const [x, z] = [lamp.x + dx, lamp.z + dz];
    const away = Math.min(...shining.map(([a, b, c, d]) => Math.hypot(Math.max(a - x, 0, x - b), Math.max(c - z, 0, z - d))));
    assert.ok(away <= 0.5, `the light at ${x.toFixed(1)}, ${z.toFixed(1)} lies ${away.toFixed(2)} m from anything that shines`);
  }
});

test("a floor of layers becomes one surface where the last layer wins", () => {
  const layers = [
    { rect: { u: [0, 10], v: [0, 10] }, paint: "gravel" },
    { rect: { u: [2, 5], v: [-1, 6] }, paint: "drive" },
    { rect: { u: [4, 8], v: [5, 6.5] }, paint: "path" },
  ] as const;
  const pieces = sideBySide<string>(layers);
  const area = (paint: string): number => pieces.filter((p) => p.paint === paint).reduce((sum, { rect: { u, v } }) => sum + (u[1] - u[0]) * (v[1] - v[0]), 0);
  assert.equal(area("path"), 6);
  assert.equal(area("drive"), 21 - 1);
  assert.equal(area("gravel"), 100 - (18 - 1) - 6);
  for (const [i, { rect: a }] of pieces.entries())
    for (const { rect: b } of pieces.slice(i + 1)) assert.ok(a.u[1] <= b.u[0] || b.u[1] <= a.u[0] || a.v[1] <= b.v[0] || b.v[1] <= a.v[0], "two pieces lie on each other");
});

test("no face lies so close on another that the picture cannot tell them apart", () => {
  type Face = { first: number; plane: number; a0: number; a1: number; b0: number; b1: number; look: string; lift: number };
  /** Less than this, metres, is under the steps of depth at 60 m; `lift` moves a face out by its share of a step. */
  const CLOSE = 0.06;
  const LIFTED = 15;
  const seen = new Map<string, Face[]>();
  for (let t = 0; t + 5 < index.length; t += 3) {
    const corners = Array.from(index.subarray(t, t + 6));
    if (corners[0] !== corners[3] || !(corners[2] === corners[4] || corners[1] === corners[5])) continue;
    const i = corners[0];
    const axis = [0, 1, 2].findIndex((k) => Math.abs(normal[i * 4 + k]) > 126);
    if (axis < 0) continue;
    const along = (k: number): number[] => corners.map((c) => position[c * 3 + (k % 3)]);
    const [us, vs] = [along(axis + 1), along(axis + 2)];
    const plane = position[i * 3 + axis];
    const face: Face = { first: i, plane, a0: Math.min(...us), a1: Math.max(...us), b0: Math.min(...vs), b1: Math.max(...vs), look: `${info[i * 4]} ${info[i * 4 + 3]} ${tone.subarray(i * 4, i * 4 + 3)}`, lift: normal[i * 4 + 3] };
    const slot = Math.round(plane / 0.5);
    const key = (n: number): string => `${axis} ${Math.sign(normal[i * 4 + axis])} ${n} `;
    for (const n of [slot - 1, slot, slot + 1])
      for (const other of seen.get(key(n)) ?? []) {
        const [apart, ahead] = [(other.plane - plane) * Math.sign(normal[i * 4 + axis]), other.lift - face.lift];
        // The one in front needs the greater lift too, or the two change places at some distance.
        const clear = Math.abs(ahead) >= LIFTED && (Math.abs(apart) < 0.004 || apart * ahead > 0);
        if (other.first === i || other.look === face.look || clear || Math.abs(apart) > CLOSE) continue;
        const shared = Math.max(0, Math.min(face.a1, other.a1) - Math.max(face.a0, other.a0)) * Math.max(0, Math.min(face.b1, other.b1) - Math.max(face.b0, other.b0));
        assert.ok(shared < 0.1, `${face.look} lies on ${other.look} at ${position.subarray(i * 3, i * 3 + 3)}: ${shared.toFixed(2)} m2`);
      }
    seen.set(key(slot), [...(seen.get(key(slot)) ?? []), face]);
  }
});

test("plants on the island stay inside its kerb and leave the welcome sign free", () => {
  assert.ok(plan.beds.length > 40, `${plan.beds.length} plants`);
  for (const signZ of [SIGN.z, SIGN.z - 6, SIGN.z + 6]) {
    const { plan: other } = buildQuarter(new HeightMap(), { signZ });
    for (const { x, z, wide } of other.beds) {
      assert.ok(toIsland(x, z) < -wide, `a plant at ${x.toFixed(1)}, ${z.toFixed(1)} hangs over the road`);
      assert.ok(Math.abs(z - signZ) - wide > SIGN_FREE, `a plant at ${z.toFixed(1)} stands at the sign at ${signZ}`);
    }
    // Low things alone before the sign: a palm there would stand in its picture.
    for (const { x, z } of other.palms) assert.ok(Math.abs(x - GRID.x) > LANES.boulevard.half || z > signZ + 20 || z < 0, `a palm at ${z.toFixed(1)} stands before the sign`);
  }
});

test("no two neighbours look alike, and every kind of house stands both ways round", () => {
  const ways = new Map<string, Set<boolean>>();
  for (const { kind, mirror } of lots) ways.set(kind, (ways.get(kind) ?? new Set()).add(mirror));
  assert.ok(ways.size >= 4, `${ways.size} kinds`);
  for (const [kind, both] of ways) assert.equal(both.size, 2, `${kind} stands one way round only`);
  for (const lot of lots)
    for (const other of lots) {
      if (other === lot || other.z !== lot.z || other.into !== lot.into || Math.abs(Math.abs(other.x - lot.x) - lot.wide) > 0.1) continue;
      assert.ok(other.kind !== lot.kind && other.wall !== lot.wall && other.roof !== lot.roof, `two alike at ${lot.x.toFixed(0)}, ${lot.z.toFixed(0)}`);
    }
});

test("about six of ten houses have light, and one near pool of three", () => {
  const share = plan.houses.filter(({ lit }) => lit > 0).length / plan.houses.length;
  assert.ok(share > 0.52 && share < 0.7, `${(share * 100).toFixed(0)} of 100 houses have light`);
  const pools = new Map<number, boolean>();
  for (let i = 0; i < position.length / 3; i++) if (info[i * 4] === SURFACE.water && Math.hypot(position[i * 3], position[i * 3 + 2]) < 160) pools.set(info[i * 4 + 1], info[i * 4 + 3] === 1);
  const lit = [...pools.values()].filter(Boolean).length / pools.size;
  assert.ok(pools.size > 12 && lit > 0.2 && lit < 0.48, `${(lit * 100).toFixed(0)} of 100 pools of ${pools.size} have light`);
});

test("palms come in three kinds and many heights, and all of it stays cheap", () => {
  const kinds = new Set(plan.palms.map(({ kind }) => kind));
  assert.equal(kinds.size, 3);
  const heights = plan.palms.map(({ high }) => high);
  assert.ok(Math.max(...heights) - Math.min(...heights) > 12);
  assert.ok(triangles <= 280_000, `${triangles} triangles`);
});

test("cars stand on the drives of their houses", () => {
  const bays = drives();
  assert.ok(bays.length > 100, `${bays.length} cars`);
  for (const { x, z } of bays) {
    const lot = lots.find((one) => Math.abs(x - one.x) < one.wide / 2 && (z - one.z) * one.into > 0 && (z - one.z) * one.into < one.deep);
    assert.ok(lot, `a car at ${x.toFixed(1)}, ${z.toFixed(1)} stands beside every lot`);
    const [u, v] = [(x - lot.x) * (lot.mirror ? -1 : 1), (z - lot.z) * lot.into];
    assert.ok(Math.abs(u + GARAGE.off) <= 2.8 - 0.9, `a car stands ${u.toFixed(1)} m beside its drive`);
    assert.ok(v > 2 && v < GARAGE.from - 2, `a car stands ${v.toFixed(1)} m from the walk`);
  }
});

test("a wider plot takes the lots that it covers, and every other house stays as it is", () => {
  const narrow = { x0: -9.5, x1: 13.5, z0: -17 };
  const all = quarterLots(narrow);
  const first = buildQuarter(new HeightMap(), { plot: narrow });
  const cars = new Set(drives(narrow).map((bay) => JSON.stringify(bay)));
  const spots = (at: ArrayLike<number>): string[] => Array.from({ length: at.length / 3 }, (_, i) => `${at[i * 3]} ${at[i * 3 + 1]} ${at[i * 3 + 2]}`);
  const leaves = new Set(spots(first.plants.getAttribute("position").array));
  for (const plot of [PLOT, { x0: -40, x1: 40, z0: -40 }]) {
    const others = quarterLots(plot);
    const known = new Map(all.map((lot) => [lot.rank, lot]));
    for (const lot of others) assert.deepEqual({ ...lot, first: false, last: false }, { ...known.get(lot.rank), first: false, last: false });
    const left = new Set(others.map(({ rank }) => rank));
    const gone = all.filter(({ rank }) => !left.has(rank));
    assert.ok(gone.length >= 2 && gone.length <= 8, `${gone.length} lots are gone`);
    for (const { x, wide, z } of gone) assert.ok(Math.abs(z) < 60 && x + wide / 2 > plot.x0 && x - wide / 2 < plot.x1, `the lot at ${x.toFixed(0)}, ${z.toFixed(0)} is gone`);
    for (const bay of drives(plot)) assert.ok(cars.has(JSON.stringify(bay)), "a car moved");

    const drawn = buildQuarter(new HeightMap(), { plot });
    const wider = drawn.plan;
    const [houses, palms] = [first.plan.houses, first.plan.palms].map((list) => new Set(list.map((one) => JSON.stringify(one))));
    for (const house of wider.houses) assert.ok(houses.has(JSON.stringify(house)), "a house changed");
    for (const palm of wider.palms) assert.ok(palms.has(JSON.stringify(palm)), "a palm changed");
    const moved = spots(drawn.plants.getAttribute("position").array).filter((spot) => !leaves.has(spot)).length;
    assert.equal(moved, 0, `${moved} corners of plants moved`);
    // Our own house has this ground for itself, up to the walk.
    for (const at of [drawn.solid, drawn.plants].map((one) => one.getAttribute("position").array))
      for (let i = 0; i < at.length; i += 3)
        if (at[i + 1] > STREET_Y + 0.05 && at[i + 1] < 0 && at[i] > plot.x0 + 2.5 && at[i] < plot.x1 - 2.5 && at[i + 2] > plot.z0 + 1 && at[i + 2] < 5.2) assert.fail(`something stands on our plot at ${at[i].toFixed(1)}, ${at[i + 2].toFixed(1)}`);
  }
});

test("the sites of the motel and the court are empty", () => {
  for (const [name, { x0, x1, z0, z1 }] of Object.entries(SITES)) {
    const on = (x: number, z: number): boolean => x > x0 + 0.01 && x < x1 - 0.01 && z > z0 + 0.01 && z < z1 - 0.01;
    /** The poles of the traffic lights stand on the corners of the walk, and their feet reach this far over the border. */
    const isPole = (x: number, z: number): boolean => [x0, x1].some((edge) => Math.abs(x - edge) < 0.25) && [z0, z1].some((edge) => Math.abs(z - edge) < 0.25);
    for (let i = 0; i < position.length / 3; i++) {
      // The ground goes on under both, and only leaves of a neighbour may hang over the border.
      if (info[i * 4] === SURFACE.ground) continue;
      const [x, y, z] = position.subarray(i * 3, i * 3 + 3);
      assert.ok(!on(x, z) || isPole(x, z), `something stands on the ground of the ${name} at ${x.toFixed(1)}, ${(y - STREET_Y).toFixed(1)}, ${z.toFixed(1)}`);
    }
    for (const { x, z } of [...plan.palms, ...plan.trees, ...drives()]) assert.ok(!on(x, z), `a palm or a car stands on the ground of the ${name}`);
  }
});

test("the lots before the court stay under the eye's line to it", () => {
  const { x0, x1, z0, z1, high } = LOW;
  for (const at of [position, plants.getAttribute("position").array])
    for (let i = 0; i < at.length; i += 3)
      if (at[i] > x0 && at[i] < x1 && at[i + 2] > z0 + 2 && at[i + 2] < z1) assert.ok(at[i + 1] - STREET_Y <= high + 1.2, `something ${(at[i + 1] - STREET_Y).toFixed(1)} m high stands at ${at[i].toFixed(1)}, ${at[i + 2].toFixed(1)}`);
});

/** Whether a point lies in a shape, or less than `room` metres beside it. */
function touches(shape: Shape, x: number, y: number, z: number, room: number): boolean {
  if (shape.form === "crown") return Math.hypot(x - shape.x, y - shape.y, z - shape.z) < shape.r + room;
  const { y: [low, high] } = shape;
  if (y < low - room || y > high + room) return false;
  if (shape.form === "post") return Math.hypot(x - shape.x, z - shape.z) < shape.r + room;
  if (x < shape.x[0] - room || x > shape.x[1] + room || z < shape.z[0] - room || z > shape.z[1] + room) return false;
  if (shape.form === "box") return true;
  const [ridge, side] = shape.along === "x" ? [shape.x, shape.z] : [shape.z, shape.x];
  const [a, b] = shape.along === "x" ? [x, z] : [z, x];
  const rise = (from: number, run: number): number => (run === 0 ? Infinity : low + ((high - low) * from) / run);
  const roof = Math.min(rise(Math.min(b - side[0], side[1] - b), (side[1] - side[0]) / 2), rise(Math.min(a - ridge[0], ridge[1] - a), shape.hip));
  return y < roof + room;
}

test("the solids stand where the picture shows the houses, and the lots can be asked in pieces", () => {
  const reach = lotsInReach();
  const shapes = [...solidsOf(reach), ...roadSolids()];
  assert.deepEqual(solidsOf(reach.slice(0, 7)).concat(solidsOf(reach.slice(7))).map((one) => JSON.stringify(one)).sort(), solidsOf(reach).map((one) => JSON.stringify(one)).sort());
  const [{ min, max }] = OPEN_AIR;
  let checked = 0;
  for (let i = 0; i < position.length / 3; i++) {
    const [x, y, z] = position.subarray(i * 3, i * 3 + 3);
    if (info[i * 4] === SURFACE.carpet || x < min[0] || x > max[0] || y < min[1] || z < min[2] || z > max[2]) continue;
    checked++;
    assert.ok(shapes.some((shape) => touches(shape, x, y, z, 0.35)), `the drone flies through something at ${x.toFixed(2)}, ${(y - STREET_Y).toFixed(2)}, ${z.toFixed(2)}`);
  }
  assert.ok(checked > 500, `${checked} corners in the air`);
});

test("a lamp string hangs in one to three yards that the rail sees", () => {
  const strings = plan.lamps.filter(({ reach, halfX }) => reach === 4.6 && halfX === 2);
  assert.ok(strings.length >= 1 && strings.length <= 3, `${strings.length} yards: ${strings.map(({ x, z }) => `${x.toFixed(0)} ${z.toFixed(0)}`).join(", ")}`);
  assert.ok(strings.some(({ x, z }) => z > 20 && Math.abs(x) < z), "none in the middle of the picture");
});

test("the first picture holds every house that the window shows, as it stands in the whole quarter", () => {
  const first = buildQuarter(new HeightMap(), { shows: inOpeningView });
  assert.ok(first.triangles < triangles / 4, `${first.triangles} triangles before the first picture`);
  const [houses, palms] = [plan.houses, plan.palms].map((all) => new Set(all.map((one) => JSON.stringify(one))));
  for (const house of first.plan.houses) assert.ok(houses.has(JSON.stringify(house)), "a house changes");
  for (const palm of first.plan.palms) assert.ok(palms.has(JSON.stringify(palm)), "a palm changes");
  const drawn = new Set(first.plan.houses.map(({ x0, z0 }) => `${x0} ${z0}`));
  const [x, y, z] = OPENING_VIEW.position;
  let met = 0;
  for (let i = 0; i <= 60; i++)
    for (let k = 0; k <= 60; k++) {
      const way = [WINDOW.x0 + ((WINDOW.x1 - WINDOW.x0) * i) / 60 - x, WINDOW.y0 + ((WINDOW.y1 - WINDOW.y0) * k) / 60 - y, WINDOW.z - z];
      const seen = plan.houses.find(({ x0, x1, z0, z1, high }) => {
        const [from, to] = [(z0 - z) / way[2], (z1 - z) / way[2]];
        const [a, b] = [x + way[0] * from, x + way[0] * to];
        return from > 1 && Math.min(a, b) < x1 && Math.max(a, b) > x0 && y + way[1] * from > STREET_Y && Math.min(y + way[1] * from, y + way[1] * to) < STREET_Y + high;
      });
      if (!seen) continue;
      met++;
      assert.ok(drawn.has(`${seen.x0} ${seen.z0}`), `the house at ${seen.x0.toFixed(0)}, ${seen.z0.toFixed(0)} comes late`);
    }
  assert.ok(met > 300, `${met} looks meet a house`);
});
