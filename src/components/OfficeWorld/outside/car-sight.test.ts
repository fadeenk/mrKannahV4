// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Frustum, Matrix4, PerspectiveCamera, Vector3 } from "three";
import { carShows } from "./car-sight.ts";
import { drives } from "./quarter-lots.ts";
import { STREET_Y } from "./traffic-roads.ts";

/** Half a length of the longest car that stands at home, metres. */
const HALF = 3;

function view(at: readonly [number, number, number], yaw: number, pitch: number): { sight: Frustum; seen: (p: Vector3) => boolean } {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.012, 720);
  camera.position.set(...at);
  camera.rotation.set(pitch, yaw, 0, "YXZ");
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const both = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const sight = new Frustum().setFromProjectionMatrix(both, camera.coordinateSystem);
  return { sight, seen: (p) => sight.containsPoint(p) };
}

test("a car behind the camera costs nothing, and none that shows is missing", () => {
  const parked = drives();
  const drawn: Record<string, number> = {};
  for (const [name, at, yaw, pitch] of [
    ["rail", [1.6, 1.4, 1.2], Math.PI, -0.1],
    ["high over the quarter", [4, 22, 60], Math.PI, -0.5],
    ["home from the street", [2, -1, 40], 0, 0.05],
    ["along the street", [0, 0, 60], Math.PI / 2, -0.1],
  ] as const) {
    const { sight, seen } = view(at, yaw, pitch);
    const shown = parked.filter(({ x, z }) => carShows(sight, x, z, "parked"));
    drawn[name] = shown.length;
    for (const car of parked) {
      const corners = [-HALF, HALF].flatMap((dx) => [-HALF, HALF].flatMap((dz) => [0, 2].map((y) => new Vector3(car.x + dx, STREET_Y + y, car.z + dz))));
      if (corners.some(seen)) assert.ok(shown.includes(car), `${name}: the car at ${car.x}, ${car.z}`);
    }
  }
  assert.ok(parked.length > 400);
  for (const [name, count] of Object.entries(drawn)) assert.ok(count < parked.length * 0.45, `${name}: ${count} of ${parked.length}`);
});

test("a car with its lamps on counts from farther away, and without a view all count", () => {
  const { sight } = view([0, 0, 0], Math.PI, 0);
  assert.equal(carShows(sight, 0, -20, "parked"), false);
  assert.equal(carShows(sight, 0, -20, "driving"), true);
  assert.equal(carShows(null, 0, -500, "parked"), true);
});
