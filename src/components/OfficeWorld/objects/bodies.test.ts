// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Mesh, Vector3 } from "three";
import { partOf } from "../render/body.ts";
import { loadScene } from "../use/test-room.ts";
import { loadObjects } from "./load-registry.ts";

/** The hint finds a thing by the names in the model files, so a new export that changes them must not lose it. */

const OBJECTS = await loadObjects();
const files = await Promise.all(["world", "back", "balcony", "bonsai"].map((name) => loadScene(`static/models/world/${name}.glb`)));
const meshes: Mesh[] = [];
for (const file of files) file.traverse((node) => void (node instanceof Mesh && meshes.push(node)));

/** Code makes these: the light in the pad, the card on its strap and the button on the rail. */
const MADE_BY_CODE = new Set(["landing_pad", "badge", "show"]);

const boxOf = ({ at, half }: { at: readonly number[]; half: readonly number[] }) =>
  new Box3().setFromCenterAndSize(new Vector3(...at), new Vector3(...half).multiplyScalar(2));

test("every object says which meshes it is made of, and they are in the model files", () => {
  assert.ok(OBJECTS.length > 40);
  const lost: string[] = [];
  for (const { id, body } of OBJECTS) if (!body?.own && !body?.shared) lost.push(`${id}: no body`);
  for (const { id, body } of OBJECTS) {
    if (body.own && !MADE_BY_CODE.has(id) && !meshes.some((m) => partOf(body, m) === "own")) lost.push(`${id}: ${body.own}`);
    if (body.shared && !meshes.some((m) => partOf(body, m) === "shared")) lost.push(`${id}: ${body.shared}`);
  }
  assert.deepEqual(lost, []);
});

test("a mesh belongs to its object by its own name, whatever node code hangs it on", () => {
  const lost = OBJECTS.flatMap(({ id, body }) =>
    meshes.filter((m) => partOf(body, m) === "own" && !body.own?.test(m.name)).map((m) => `${id}: ${m.name}`),
  );
  assert.deepEqual(lost, []);
});

test("no mesh is all of two objects", () => {
  const twice = meshes.flatMap((m) => {
    const owners = OBJECTS.filter(({ body }) => partOf(body, m) === "own").map(({ id }) => id);
    return owners.length > 1 ? [`${m.name}: ${owners.join(", ")}`] : [];
  });
  assert.deepEqual(twice, []);
});

test("the meshes of an object touch the box one points at", () => {
  const away: string[] = [];
  for (const it of OBJECTS) {
    const near = boxOf(it).expandByScalar(0.03);
    for (const m of meshes) {
      if (partOf(it.body, m) === "own" && !new Box3().setFromObject(m, true).intersectsBox(near)) away.push(`${it.id}: ${m.name}`);
    }
  }
  assert.deepEqual(away, []);
});

/** The light behind the monitor and the stand of the dragon ball stay as they are. */
const LEFT_OUT = new Set(["S_apps_MonitorBacklight", "S_playground_FrameBlack"]);

test("no mesh in the box of an object is forgotten", () => {
  const forgotten: string[] = [];
  for (const it of OBJECTS) {
    const box = boxOf(it).expandByScalar(0.02);
    for (const m of meshes) {
      if (LEFT_OUT.has(m.name) || !box.containsBox(new Box3().setFromObject(m, true))) continue;
      if (!OBJECTS.some(({ body }) => partOf(body, m))) forgotten.push(`${it.id}: ${m.name}`);
    }
  }
  assert.deepEqual(forgotten, []);
});

test("shared meshes have something in the box that is lit", () => {
  const empty: string[] = [];
  const p = new Vector3();
  for (const it of OBJECTS) {
    if (!it.body.shared) continue;
    const box = boxOf(it.body.box ?? it).expandByScalar(0.001);
    const inBox = meshes.some((m) => {
      if (partOf(it.body, m) !== "shared") return false;
      const position = m.geometry.getAttribute("position");
      for (let i = 0; i < position.count; i++) if (box.containsPoint(p.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld))) return true;
      return false;
    });
    if (!inBox) empty.push(it.id);
  }
  assert.deepEqual(empty, []);
});
