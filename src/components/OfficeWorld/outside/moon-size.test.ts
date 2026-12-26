// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { CubeCamera, MathUtils, Vector3, Vector4, WebGLCoordinateSystem, type PerspectiveCamera, type WebGLCubeRenderTarget } from "three";
import { LensCamera, tallIn } from "../render/lens.ts";
import { FollowCamera } from "../scene/follow-camera.ts";
import { createDrone, updateDrone } from "../sim/drone.ts";
import { RAIL_EYE } from "./layout.ts";
import { MOON, MOON_RADIUS, moonIn } from "./moon-size.ts";

/** Pixels from top to bottom. */
const HIGH = 1080;
const WINDOWS = { wide: 16 / 9, "his window": 3840 / 1950, "very wide": 21 / 9, square: 1, "upright phone": 412 / 915, "phone on its side": 915 / 412 } as const;
const BOOST = Math.tan(MathUtils.degToRad(36)) / Math.tan(MathUtils.degToRad(30));
const PLACES: readonly (readonly [number, number, number])[] = [RAIL_EYE, [0.6, 1.4, -2], [4, 12, 45], [-28, 6, 25], [64, 8, 20], [-80, 7, 60]];

type Shot = { aspect: number; open?: number; boost?: number };

function cameraAt(at: readonly [number, number, number], left: number, up: number, { aspect, open = 0, boost = 1 }: Shot): LensCamera {
  const camera = new LensCamera(60, aspect, 0.012, 720);
  camera.lens.set(camera, open, boost);
  camera.updateProjectionMatrix();
  const [a, u] = [left, up].map(MathUtils.degToRad);
  camera.position.set(...at);
  camera.lookAt(at[0] + Math.sin(a) * Math.cos(u), at[1] + Math.sin(u), at[2] + Math.cos(a) * Math.cos(u));
  camera.updateMatrixWorld(true);
  return camera;
}

/** Pixels: how wide the disc is, and where its middle stands from the middle of the picture, to the right and up. */
function seen(camera: LensCamera): { wide: number; x: number; y: number; share: number } {
  const { x, y, z, w } = moonIn(camera, new Vector4());
  const focal = HIGH / 2 / camera.lens.tall;
  return { wide: 2 * z * focal, x: x * focal, y: y * focal, share: w };
}

/** Whether the whole disc is in the picture. */
function whole(camera: LensCamera): boolean {
  const { x, y, wide } = seen(camera);
  const before = camera.getWorldDirection(new Vector3()).dot(MOON) > 0.05;
  return before && Math.abs(x) + wide / 2 < (HIGH / 2) * camera.aspect && Math.abs(y) + wide / 2 < HIGH / 2;
}

/** The size that was picked, in a window of this shape. */
const picked = (aspect: number, open = 0): number => (MOON_RADIUS * HIGH) / tallIn(aspect, open);

test("the moon is the one that was picked, seen from the rail through the lens of the room", () => {
  assert.ok(Math.abs(seen(cameraAt(RAIL_EYE, 0, 0, { aspect: 16 / 9 })).wide - 282.9) < 0.1);
});

test("in the room the moon has one width in pixels, wherever it stands in the picture and through every lens", () => {
  for (const [name, aspect] of Object.entries(WINDOWS)) {
    let views = 0;
    const last = { left: Infinity, right: -Infinity, low: Infinity, high: -Infinity };
    for (const boost of [1, 1.1, BOOST])
      for (const at of PLACES)
        for (let up = -10; up <= 60; up += 5)
          for (let left = -80; left <= 40; left += 4) {
            const camera = cameraAt(at, left, up, { aspect, boost });
            if (!whole(camera)) continue;
            const { wide, x, y } = seen(camera);
            views++;
            last.left = Math.min(last.left, x);
            last.right = Math.max(last.right, x);
            last.low = Math.min(last.low, y);
            last.high = Math.max(last.high, y);
            assert.ok(Math.abs(wide / picked(aspect) - 1) < 0.001, `${name}, boost ${boost}, ${left} left, ${up} up, from ${at}: ${wide.toFixed(0)} px, not ${picked(aspect).toFixed(0)}`);
          }
    // The views reach to all four edges.
    const [side, top] = [(HIGH / 2) * aspect - picked(aspect) / 2, HIGH / 2 - picked(aspect) / 2];
    assert.ok(views > 100, `${name}: only ${views} views`);
    assert.ok(last.left < -side * 0.8 && last.right > side * 0.8 && last.low < -top * 0.8 && last.high > top * 0.8, `${name}: ${JSON.stringify(last)}`);
  }
});

/** Pixels: how wide a dome under the moon shows, 400 m away and as wide as `degrees`. */
function dome(camera: LensCamera, degrees: number): number {
  const flat = MathUtils.degToRad(degrees / 2);
  const edge = (side: number): number => {
    const way = new Vector3(MOON.x, 0, MOON.z).normalize().applyAxisAngle(new Vector3(0, 1, 0), side * flat);
    return camera.toWindow(way.multiplyScalar(400).add(camera.position).project(camera)).x;
  };
  return Math.abs(edge(1) - edge(-1)) * (HIGH / 2) * camera.aspect;
}

test("while the view turns outdoors, neither the moon nor its size beside the towers changes by a tenth", () => {
  for (const [name, aspect] of Object.entries(WINDOWS))
    for (const up of [0, 6, 12]) {
      const shots = [];
      for (let left = -100; left <= 60; left += 0.5) {
        const camera = cameraAt(RAIL_EYE, left, up, { aspect, open: 1 });
        const { x, wide } = seen(camera);
        if (Math.abs(x) > 0.8 * (HIGH / 2) * aspect || camera.getWorldDirection(new Vector3()).dot(MOON) < 0.3) continue;
        shots.push({ x, wide, beside: wide / dome(camera, 4) });
      }
      assert.ok(Math.max(...shots.map(({ x }) => Math.abs(x))) > 0.77 * (HIGH / 2) * aspect, `${name}: the moon never comes near the edge`);
      for (const key of ["wide", "beside"] as const) {
        const all = shots.map((shot) => shot[key]);
        const change = Math.max(...all) / Math.min(...all) - 1;
        assert.ok(change < 0.1, `${name}, ${up} up: ${key} changes by ${(change * 100).toFixed(1)} %`);
      }
    }
});

test("outdoors the middle shows the moon and the towers through the same lens", () => {
  for (const [name, aspect] of Object.entries(WINDOWS)) {
    const [room, out] = [0, 1].map((open) => cameraAt(RAIL_EYE, -23, 0, { aspect, open }));
    const [before, after] = [room, out].map((camera) => seen(camera).wide / dome(camera, 2));
    assert.ok(Math.abs(after / before - 1) < 0.002, `${name}: ${before.toFixed(3)} to ${after.toFixed(3)}`);
  }
});

test("a real boost does not change it, neither in the room nor outdoors", () => {
  for (const [name, from, open, most] of [["room", new Vector3(1.5, 1.2, -0.4), 0, BOOST], ["outdoors", new Vector3(4, 9, 8), 1, 1]] as const) {
    const drone = createDrone(from, Math.PI + MathUtils.degToRad(-23));
    drone.pitch = MathUtils.degToRad(12);
    const camera = new LensCamera(60, 16 / 9);
    const follow = new FollowCamera(camera);
    let [narrow, wideOpen] = [Infinity, 0];
    for (let t = 0; t < 4; t += 1 / 60) {
      updateDrone(drone, { forward: 1, right: 0, up: 0, boost: t > 1 && t < 3 }, 1 / 60, []);
      drone.position.copy(from);
      follow.update(drone, 1 / 60, [], false);
      narrow = Math.min(narrow, camera.lens.tall);
      wideOpen = Math.max(wideOpen, camera.lens.tall);
      const { wide } = seen(camera);
      assert.ok(Math.abs(wide / picked(16 / 9, open) - 1) < 0.002, `${name}: ${wide.toFixed(1)} px`);
    }
    assert.ok(Math.abs(wideOpen / narrow - most) < 0.001, `${name}: the lens opens by ${(wideOpen / narrow).toFixed(3)}`);
  }
});

test("the disc stands where the moon is", () => {
  for (let left = -60; left <= 10; left += 10) {
    for (const open of [0, 0.5, 1]) {
      const camera = cameraAt(RAIL_EYE, left, 15, { aspect: 16 / 9, open });
      const { x, y } = seen(camera);
      const at = camera.toWindow(MOON.clone().multiplyScalar(1e5).add(camera.position).project(camera));
      assert.ok(Math.abs(x - at.x * (HIGH / 2) * camera.aspect) < 0.1 && Math.abs(y - (at.y * HIGH) / 2) < 0.1, `${left}, open ${open}`);
    }
  }
});

test("the light around the moon goes by the picture while the disc shows, and by the real angle before the moon is behind", () => {
  for (const [name, aspect] of Object.entries(WINDOWS))
    for (const up of [-20, 0, 21.5, 45, 70])
      for (const lens of [{}, { boost: BOOST }, { open: 1 }]) {
        let before: number | null = null;
        for (let left = -23; left <= 157; left += 0.25) {
          const camera = cameraAt(RAIL_EYE, left, up, { aspect, ...lens });
          const { share } = seen(camera);
          const off = MathUtils.radToDeg(camera.getWorldDirection(new Vector3()).angleTo(MOON));
          if (whole(camera)) assert.equal(share, 1, `${name} at ${left}, ${up}`);
          if (off > 88) assert.equal(share, 0, `${name}: ${share} with the moon ${off.toFixed(0)} degrees off the middle`);
          assert.ok(before === null || Math.abs(share - before) < 0.03, `${name}: from ${before} to ${share} at ${left}, ${up}`);
          before = share;
        }
      }
});

test("a reflection of the room keeps the moon that was picked, and the real angle around it", () => {
  const cube = new CubeCamera(0.02, 400, { texture: {} } as unknown as WebGLCubeRenderTarget);
  cube.coordinateSystem = WebGLCoordinateSystem;
  cube.updateCoordinateSystem();
  cube.updateMatrixWorld(true);
  let shows = 0;
  for (const face of cube.children) {
    const { x, y, z, w } = moonIn(face as PerspectiveCamera, new Vector4());
    assert.equal(z, MOON_RADIUS);
    assert.equal(w, 0);
    if (Math.hypot(x, y) < 1) shows++;
  }
  assert.equal(shows, 1);
});
