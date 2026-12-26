import { MathUtils, Vector3 } from "three";
import { BALCONY } from "../../../data/office-world.ts";
import type { WorldObject } from "../objects/types";
import { tallIn, type LensCamera } from "../render/lens.ts";
import { outdoors } from "../sim/airspace.ts";
import type { AirRoutes } from "./air-route.ts";
import type { Spot } from "./autopilot.ts";
import { sees, type Cast } from "./boxes.ts";
import type { OnScreen, Overlay } from "./overlay.ts";

/** Metres the camera stays behind the drone in the room, and farther outdoors with the longer lens (scene/follow-camera.ts). */
const CAMERA_BEHIND = 0.36;
/** Share of the free part of the window that an object may fill. */
const FILL = 0.78;
const MAX_BACK = 1.1;
/** Room to keep behind the drone when it backs off. */
const BACK_ROOM = 0.14;
/** Distance to an object that comes without a view. */
const STAND_OFF = 0.4;
/** The camera stays on its side of the window: beyond this outdoors, clear of the house and its corners, and before that in the room. */
const OUTSIDE_FROM = BALCONY.min[2] + 0.12;
const INSIDE_TO = 0;

/** In a window lower than this, CSS pixels, the drone would hang behind the places bar, which takes this much. */
const LOW_WINDOW = 480;
const DOCK = 68;
const docked = { right: 0, bottom: 0 };
/** The part of the picture, -1..1, where a thing that the page chose for the visitor is found at once. */
const SEEN = { across: 0.84, up: 0.86, down: -0.5 } as const;

/** The part of a low window that the places bar takes. */
export function dock(): Overlay["covered"] {
  docked.bottom = window.innerHeight < LOW_WINDOW ? DOCK / window.innerHeight : 0;
  return docked;
}

const direction = new Vector3();
const across = new Vector3();
const upward = new Vector3();
const middle = new Vector3();
const point = new Vector3();

/** Moves the picture aside so that what the camera looks at is in the middle of what the page leaves free. */
export class ViewShift {
  private right = 0;
  private down = 0;
  private readonly camera: LensCamera;

  constructor(camera: LensCamera) {
    this.camera = camera;
  }

  update(dt: number, covered: Overlay["covered"], calm: boolean): void {
    const right = covered.right / 2;
    const down = covered.bottom / 2;
    if (this.right === right && this.down === down) return;
    const settle = (from: number, to: number): number =>
      calm || Math.abs(to - from) < 0.0008 ? to : MathUtils.damp(from, to, 5, dt);
    this.right = settle(this.right, right);
    this.down = settle(this.down, down);
    this.apply();
  }

  private apply(): void {
    const { camera, right, down } = this;
    // Set by hand: setViewOffset also sets the aspect, which belongs to the stage.
    camera.view =
      right === 0 && down === 0
        ? null
        : { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: right, offsetY: down, width: 1, height: 1 };
    camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.right = this.down = 0;
    this.apply();
  }
}

function look(yaw: number, pitch: number): void {
  direction.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  across.set(Math.cos(yaw), 0, -Math.sin(yaw));
  upward.crossVectors(across, direction);
}

/** Half the size of an object's box along a direction. */
function extent({ half }: WorldObject, along: Vector3): number {
  return Math.abs(along.x) * half[0] + Math.abs(along.y) * half[1] + Math.abs(along.z) * half[2];
}

/** A place to hover for an object whose author gave none: in free air, in sight of it, near where `from` is. */
function findView(object: WorldObject, from: Vector3, air: AirRoutes, cast: Cast): Spot {
  middle.set(...object.at);
  const wanted = new Vector3().subVectors(from, middle).normalize();
  let best: Spot | null = null;
  let bestScore = Infinity;
  for (const lift of [0.12, 0.45, -0.25, 0.9]) {
    for (let turn = 0; turn < 16; turn++) {
      const around = (turn / 16) * Math.PI * 2;
      point.set(Math.cos(around) * Math.cos(lift), Math.sin(lift), Math.sin(around) * Math.cos(lift));
      const score = 1 - point.dot(wanted) + Math.abs(lift - 0.12) * 0.3;
      if (score >= bestScore) continue;
      const at = middle.clone().addScaledVector(point, STAND_OFF + extent(object, point));
      if (!air.fits(at) || !sees(object, at, cast)) continue;
      bestScore = score;
      best = { at, yaw: Math.atan2(point.x, point.z), pitch: -Math.asin(point.y) - 0.05 };
    }
  }
  return best ?? { at: from.clone(), yaw: Math.atan2(from.x - middle.x, from.z - middle.z), pitch: 0 };
}

/** Metres from the drone to the camera behind it. */
const cameraBehind = (aspect: number, out: boolean): number => (CAMERA_BEHIND * tallIn(aspect)) / tallIn(aspect, out ? 1 : 0);

/**
 * Moves a place that looks out from the balcony toward the rail, until the camera behind the drone is clear of the house.
 * The balcony is deep enough for windows up to about 4.8 times as wide as high.
 */
export function clearOfHouse(spot: Spot, camera: LensCamera): Spot {
  const outward = -Math.cos(spot.yaw) * Math.cos(spot.pitch);
  const least = OUTSIDE_FROM + outward * cameraBehind(camera.aspect, true);
  if (!outdoors(spot.at) || spot.at.z >= least) return spot;
  return { ...spot, at: spot.at.clone().setZ(Math.min(least, BALCONY.max[2])) };
}

/** Where the drone hovers for an object: its view, further back when the free part of the window is narrow. */
export function hoverSpot(
  object: WorldObject,
  from: Vector3,
  camera: LensCamera,
  covered: Overlay["covered"],
  air: AirRoutes,
  cast: Cast,
): Spot {
  const { view } = object;
  const found = view ? { ...view, at: new Vector3(...view.at) } : findView(object, from, air, cast);
  // The ball can lie on the balcony too, but its place is the one for the kick.
  const spot = object.place === "balcony" ? clearOfHouse(found, camera) : found;
  // Its box is only where one points at it, and does not have to fit into the picture.
  if (object.allAround) return spot;
  look(spot.yaw, spot.pitch);
  const out = outdoors(spot.at);
  const shows = tallIn(camera.aspect, out ? 1 : 0);
  const tan = shows * FILL;
  const needed =
    extent(object, direction) +
    Math.max(
      extent(object, across) / (tan * camera.aspect * (1 - covered.right)),
      extent(object, upward) / (tan * (1 - covered.bottom)),
    );
  middle.set(...object.at).sub(spot.at);
  const behind = cameraBehind(camera.aspect, out);
  const back = Math.min(MAX_BACK, needed - behind - middle.dot(direction));
  if (back <= 0.02) return spot;
  direction.negate();
  // Whatever stands behind the drone ends the way back, and the camera does not go through the open window.
  let free = Math.min(back, cast(spot.at, direction, back + BACK_ROOM) - BACK_ROOM);
  for (; free > 0.03; free -= 0.05) {
    point.copy(spot.at).addScaledVector(direction, free);
    const cameraZ = point.z + direction.z * behind;
    if (air.fits(point) && (out ? cameraZ > OUTSIDE_FROM : cameraZ < INSIDE_TO)) return { ...spot, at: point.clone() };
  }
  return spot;
}

type Edges = NonNullable<OnScreen>;
type Box = Pick<WorldObject, "at" | "half">;

const edges: Edges = { left: 0, right: 0, top: 0, bottom: 0 };

/** Where the box of an object is on the screen. The result is overwritten by the next call. */
export function onScreen({ at, half }: Box, camera: LensCamera): OnScreen {
  edges.left = edges.bottom = Infinity;
  edges.right = edges.top = -Infinity;
  for (let corner = 0; corner < 8; corner++) {
    point.set(
      at[0] + (corner & 1 ? half[0] : -half[0]),
      at[1] + (corner & 2 ? half[1] : -half[1]),
      at[2] + (corner & 4 ? half[2] : -half[2]),
    );
    point.applyMatrix4(camera.matrixWorldInverse);
    if (point.z > -camera.near) continue;
    camera.toWindow(point.applyMatrix4(camera.projectionMatrix));
    edges.left = Math.min(edges.left, point.x);
    edges.right = Math.max(edges.right, point.x);
    edges.bottom = Math.min(edges.bottom, point.y);
    edges.top = Math.max(edges.top, point.y);
  }
  return edges.left < Infinity ? edges : null;
}

/** Whether an object is where the visitor sees it well: not at the rim of the picture, and over the places bar. */
export function inPicture(object: WorldObject, camera: LensCamera): boolean {
  const seen = onScreen(object, camera);
  if (!seen) return false;
  const [x, y] = [(seen.left + seen.right) / 2, (seen.top + seen.bottom) / 2];
  return Math.abs(x) < SEEN.across && y > SEEN.down && y < SEEN.up;
}
