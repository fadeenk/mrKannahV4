// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector2, Vector3 } from "three";
import { bentOf, flatOf, growthAt, LensCamera, tallIn } from "./lens.ts";

const WINDOWS = { wide: 16 / 9, "his window": 3840 / 1950, "very wide": 21 / 9, laptop: 1.6, tablet: 3 / 4, "upright phone": 412 / 915, "phone on its side": 915 / 412 };

function cameraWith(aspect: number, open: number, boost = 1, view: { x: number; y: number } | null = null): LensCamera {
  const camera = new LensCamera(60, aspect, 0.012, 720);
  if (view) camera.view = { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: view.x, offsetY: view.y, width: 1, height: 1 };
  camera.lens.set(camera, open, boost);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera;
}

/** Where a direction, in radians to the right and up, shows in the window. */
function shown(camera: LensCamera, right: number, up = 0): Vector3 {
  const at = new Vector3(Math.sin(right) * Math.cos(up), Math.sin(up), -Math.cos(right) * Math.cos(up)).multiplyScalar(100);
  return camera.toWindow(at.project(camera));
}

test("the way from the bent picture to the flat one and back ends where it began", () => {
  for (const bend of [0, 0.3, 0.63, 1])
    for (let x = -1; x <= 1; x += 0.1) {
      const flat = x * flatOf(x, bend);
      assert.ok(Math.abs(flat * bentOf(flat, bend) - x) < 1e-9, `${x} at ${bend}`);
    }
});

test("a place in the window and in the flat picture are the same, also beside an open panel", () => {
  for (const [name, aspect] of Object.entries(WINDOWS))
    for (const open of [0, 0.4, 1])
      for (const view of [null, { x: 0.21, y: 0 }, { x: 0, y: 0.3 }]) {
        const camera = cameraWith(aspect, open, 1, view);
        for (let x = -1; x <= 1; x += 0.25)
          for (let y = -1; y <= 1; y += 0.5) {
            const back = camera.toWindow(camera.toFlat(new Vector2(x, y)));
            assert.ok(Math.hypot(back.x - x, back.y - y) < 1e-9, `${name}, ${x} ${y}`);
          }
      }
});

test("the flat picture reaches to every edge of the window, and no farther than it must", () => {
  for (const [name, aspect] of Object.entries(WINDOWS))
    for (const open of [0, 0.5, 1])
      for (const view of [null, { x: 0.21, y: 0 }, { x: 0, y: 0.3 }]) {
        const camera = cameraWith(aspect, open, 1, view);
        let most = 0;
        for (const x of [-1, 0, 1])
          for (const y of [-1, 1]) {
            const flat = camera.toFlat(new Vector2(x, y));
            most = Math.max(most, Math.abs(flat.x), Math.abs(flat.y));
          }
        assert.ok(most <= 1 + 1e-9 && most > 0.999, `${name}, open ${open}: ${most}`);
      }
});

test("in the room nothing is bent, and the view is 60 degrees high", () => {
  const camera = cameraWith(16 / 9, 0);
  assert.ok(Math.abs(camera.fov - 60) < 1e-6);
  assert.equal(camera.lens.over, 1);
  assert.deepEqual(camera.toFlat(new Vector2(0.7, -0.4)).toArray().map((n) => n.toFixed(9)), ["0.700000000", "-0.400000000"]);
});

test("the middle of the picture keeps its scale, and an upright line stays upright", () => {
  for (const aspect of Object.values(WINDOWS)) {
    const camera = cameraWith(aspect, 1);
    const { tall } = camera.lens;
    assert.ok(Math.abs(shown(camera, 0.001).x * tall * aspect - 0.001) < 1e-6);
    assert.ok(Math.abs(shown(camera, 0, 0.001).y * tall - 0.001) < 1e-6);
    const foot = shown(camera, 0.3, -0.1).x;
    assert.ok(Math.abs(shown(camera, 0.3, 0.25).x - foot) < 1e-9);
  }
});

test("outdoors nothing grows by more than a sixth on its way over the middle 80 % of the width", () => {
  for (const [name, aspect] of Object.entries(WINDOWS)) {
    const camera = cameraWith(aspect, 1);
    const wide = (right: number): number => shown(camera, right + 0.001).x - shown(camera, right - 0.001).x;
    let right = 0;
    while (shown(camera, right).x < 0.8) right += 0.002;
    const grows = wide(right) / wide(0);
    assert.ok(grows < 1.16, `${name}: ${grows.toFixed(3)}`);
    assert.ok(Math.abs(grows - growthAt(0.8 * camera.lens.tall * aspect, camera.lens.bend)) < 0.002, name);
  }
});

test("what the flat picture draws beside the window stays small", () => {
  for (const [name, aspect] of Object.entries(WINDOWS)) {
    const { lens } = cameraWith(aspect, 1);
    assert.ok(lens.over < 1.16, `${name}: ${lens.over.toFixed(3)}`);
    assert.equal(lens.over, lens.overOutdoors);
  }
});

test("with room to spare the flat picture reaches as far indoors, and the window shows the same", () => {
  for (const [name, aspect] of Object.entries(WINDOWS)) {
    const camera = cameraWith(aspect, 0);
    camera.lens.spare = true;
    camera.lens.set(camera, 0, 1);
    const { lens } = camera;
    assert.equal(lens.over, lens.overOutdoors, name);
    assert.ok(Math.abs(lens.seen * lens.over - 1) < 1e-9, name);
    assert.ok(Math.abs(shown(camera, 0.3, 0.2).x * lens.tall * aspect - Math.tan(0.3)) < 1e-6, name);
    for (let open = 0; open <= 1; open += 0.05) {
      lens.set(camera, open, 1);
      assert.ok(lens.over < lens.overOutdoors * 1.02, `${name}, open ${open.toFixed(2)}: the picture gets softer`);
    }
    lens.set(camera, 1, 1);
    assert.ok(Math.abs(lens.seen - 1) < 1e-9, name);
  }
});

test("an upright phone sees as much outdoors as in the room", () => {
  const aspect = 412 / 915;
  assert.equal(tallIn(aspect, 1), tallIn(aspect));
  assert.equal(cameraWith(aspect, 1).lens.bend, 0);
});

test("the lens changes without a jump", () => {
  let before = cameraWith(16 / 9, 0);
  for (let open = 0.02; open <= 1.0001; open += 0.02) {
    const now = cameraWith(16 / 9, Math.min(1, open));
    for (const right of [0, 0.2, 0.5]) assert.ok(Math.abs(shown(now, right).x - shown(before, right).x) < 0.012, `at ${open.toFixed(2)}`);
    before = now;
  }
});
