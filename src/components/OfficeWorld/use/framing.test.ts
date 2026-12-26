// Run with: npm run test:office
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { Vector2, Vector3 } from "three";
import { BALCONY } from "../../../data/office-world.ts";
import { loadObjects } from "../objects/load-registry.ts";
import { PLACES } from "../objects/places.ts";
import type { WorldObject } from "../objects/types.ts";
import { LensCamera } from "../render/lens.ts";
import { FollowCamera } from "../scene/follow-camera.ts";
import { outdoors } from "../sim/airspace.ts";
import { createBall } from "../sim/ball.ts";
import { createDrone } from "../sim/drone.ts";
import { kickView } from "../sim/shot.ts";
import type { Solids } from "../sim/solids.ts";
import { AirRoutes } from "./air-route.ts";
import type { Spot } from "./autopilot.ts";
import { clearOfHouse, hoverSpot } from "./framing.ts";
import { wholeWorld } from "./test-quarter.ts";

const FRAME = 1 / 60;
/** CSS pixels: nearly square, wide, a tablet and a phone in both positions, and the widest screens, up to four times as wide as high. */
const WINDOWS = [
  [1280, 1250],
  [1600, 900],
  [2560, 1300],
  [1024, 768],
  [768, 1024],
  [412, 915],
  [360, 640],
  [915, 412],
  [3440, 1300],
  [3840, 1080],
  [3840, 950],
] as const;
type Window = (typeof WINDOWS)[number];

let world: Solids;
let air: AirRoutes;
let objects: readonly WorldObject[];
let city: WorldObject;

before(async () => {
  [world, objects] = await Promise.all([wholeWorld(), loadObjects()]);
  air = new AirRoutes(world);
  city = objects.find(({ id }) => id === "city") as WorldObject;
});

/** What an open panel covers, as ui/object-panel.tsx says before it opens. */
function coveredIn([width, height]: Window, { Panel }: WorldObject): { right: number; bottom: number } {
  if (!Panel) return { right: 0, bottom: 0 };
  return width <= 760 && height >= width ? { right: 0, bottom: 0.56 } : { right: Math.min(0.55, 456 / width), bottom: 0 };
}

/** The camera when it has come to rest behind a drone at a spot. */
function behind(spot: Spot, camera: LensCamera): LensCamera {
  const follow = new FollowCamera(camera);
  const drone = createDrone(spot.at, spot.yaw);
  drone.pitch = spot.pitch;
  follow.cut();
  for (let t = 0; t < 3; t += FRAME) follow.update(drone, FRAME, world.forDrone, true);
  return camera;
}

const spotFor = (object: WorldObject, window: Window, camera: LensCamera): Spot =>
  hoverSpot(object, new Vector3(...PLACES[0].view.at), camera, coveredIn(window, object), air, (origin, direction, far) => world.cast(origin, direction, far));

const lens = ([width, height]: Window): LensCamera => new LensCamera(60, width / height);
const named = (p: Vector3): string => p.toArray().map((v) => v.toFixed(2)).join(", ");

test("the drone and the camera stay on the side of the window from which a thing or a place is looked at", () => {
  const wrong: string[] = [];
  const look = (id: string, window: Window, out: boolean, spot: Spot, camera: LensCamera): void => {
    behind(spot, camera);
    const cameraIsRight = out ? camera.position.z > BALCONY.min[2] : !outdoors(camera.position);
    if (outdoors(spot.at) !== out || !cameraIsRight || !air.fits(spot.at))
      wrong.push(`${id} at ${window.join("x")}: drone ${named(spot.at)}, camera ${named(camera.position)}`);
  };
  // To be shown whole, these two need more way back than there is before the window.
  const wide: WorldObject = { ...city, id: "a wide thing outdoors", allAround: undefined };
  const inRoom: WorldObject = { ...wide, id: "a wide thing in the room", at: [1.5, 1.1, -1], view: { at: [1.5, 1.2, -0.45], yaw: 0, pitch: 0 } };
  for (const window of WINDOWS) {
    for (const object of [...objects, wide, inRoom]) {
      if (!object.view) continue;
      const camera = lens(window);
      look(object.id, window, outdoors(new Vector3(...object.view.at)), spotFor(object, window, camera), camera);
    }
    for (const { id, view } of PLACES) {
      const camera = lens(window);
      const at = new Vector3(...view.at);
      look(`the stop ${id}`, window, outdoors(at), clearOfHouse({ ...view, at }, camera), camera);
    }
  }
  assert.deepEqual(wrong, []);
});

test("at a ball on the balcony the drone hovers where the kick needs it", () => {
  const ball = objects.find(({ id }) => id === "ball") as WorldObject;
  let places = 0;
  for (const calm of [false, true])
    for (let x = 0.6; x < 2.8; x += 0.1)
      for (let z = 0.4; z < 1.4; z += 0.1) {
        const view = kickView(createBall(new Vector3(x, 0.09, z), 0.11), calm, world);
        if (!view) continue;
        places++;
        for (const window of WINDOWS) {
          const spot = spotFor({ ...ball, at: [x, 0.09, z], view }, window, lens(window));
          assert.deepEqual(spot.at.toArray(), view.at, `a ball at ${x.toFixed(1)}, ${z.toFixed(1)}, ${window.join("x")}`);
        }
      }
  assert.ok(places > 100, `${places} places`);
});

test("the city view hovers over the balcony, and nothing stands near before the Strip", () => {
  const line = new Vector3();
  const place = new Vector2();
  for (const window of WINDOWS) {
    const camera = lens(window);
    const covered = coveredIn(window, city);
    const spot = spotFor(city, window, camera);
    camera.view = { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: covered.right / 2, offsetY: covered.bottom / 2, width: 1, height: 1 };
    behind(spot, camera);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const name = `${window.join("x")}: drone ${named(spot.at)}, camera ${named(camera.position)}`;
    assert.ok(spot.at.z > 0.8 && spot.at.z <= BALCONY.max[2], name);
    // The part of the picture that the panel leaves free, from its middle up to where the lights hang.
    const [right, bottom] = [1 - 2 * covered.right, -1 + 2 * covered.bottom];
    for (let x = 0.05; x < 1; x += 0.1) {
      for (let y = 0.5; y < 0.8; y += 0.05) {
        place.set(-1 + (right + 1) * x, bottom + (1 - bottom) * y);
        line.set(...camera.toFlat(place).toArray(), 0.5).unproject(camera).sub(camera.position).normalize();
        const near = world.cast(camera.position, line, 1.2);
        assert.ok(near >= 1.2, `${name}: something stands ${near.toFixed(2)} m before the camera at ${x.toFixed(2)}, ${y.toFixed(2)}`);
      }
    }
  }
});
