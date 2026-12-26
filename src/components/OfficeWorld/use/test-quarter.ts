import { Vector3 } from "three";
import { WORLD_PARTS } from "../../../data/office-world.ts";
import { airSolids } from "../outside/air-solids.ts";
import { solidGeometry } from "../outside/court-geometry.ts";
import { AXIS, CourtPlan } from "../outside/court-plan.ts";
import { HousePlan } from "../outside/house-plan.ts";
import { STREET_Y } from "../outside/layout.ts";
import { BASE_Y, CANOPY, FAR_WING, POOL, ROOM, SIDE_WING, SITE, STAIR, STOREY, TALL } from "../outside/motel-layout.ts";
import { MotelPlan } from "../outside/motel-plan.ts";
import { random } from "../outside/random.ts";
import { reachable } from "../outside/reach.ts";
import { DISCS, STAR, worldOf } from "../outside/sign-plan.ts";
import { OPEN_AIR } from "../outside/sites.ts";
import { Blocks } from "../sim/blocks.ts";
import { Collider } from "../sim/collider.ts";
import { DRONE_RADIUS } from "../sim/drone.ts";
import { Solids } from "../sim/solids.ts";
import { loadSolid } from "./test-room.ts";

/** The buildings that bring a collider of their own, as outside/index.ts adds them. */
function* buildings(): Generator<Collider> {
  const motel = new MotelPlan();
  for (const _ of motel.build());
  yield new Collider(motel.w.solids(), 0.52);
  yield new Collider(reachable(solidGeometry(new CourtPlan().build().w.solids)), 0.52);
  const house = new HousePlan();
  for (const _ of house.steps());
  yield new Collider(reachable(house.hardFaces()), 0.52);
}

/** For tests: everything the drone can bump into, in the room and over the quarter, read without a browser. */
export async function wholeWorld(): Promise<Solids> {
  const solids = new Solids();
  for (const file of ["world", "bonsai", ...WORLD_PARTS]) solids.add(await loadSolid(`static/models/world/${file}.glb`));
  const pieces = [...airSolids()];
  solids.add(new Blocks(pieces.flatMap(({ blocks }) => blocks)));
  solids.crowns.push(...pieces.flatMap(({ crowns }) => crowns));
  for (const building of buildings()) solids.add(building);
  return solids;
}

const gallery = ROOM.gallery / 2;
/** Places in the buildings and around the sign where a flight can end, each with little air around it. */
export const TIGHT_PLACES: Readonly<Record<string, Vector3>> = {
  "over the pool": new Vector3(POOL.middle.x, STREET_Y + 0.6, POOL.middle.z),
  "under the canopy": new Vector3((CANOPY.x0 + CANOPY.x1) / 2, STREET_Y + 1.6, CANOPY.z0 + 3),
  "deep under the canopy, before the lobby": new Vector3(CANOPY.x1 - 2, STREET_Y + 1.4, 32),
  "in the lower gallery behind the pool": new Vector3(FAR_WING.x0 + 9, BASE_Y + 1.3, FAR_WING.front - gallery),
  "in the upper gallery behind the pool": new Vector3(FAR_WING.x0 + 15, BASE_Y + STOREY + 1.3, FAR_WING.front - gallery),
  "in the lower gallery of the side wing": new Vector3(SIDE_WING.front - gallery, BASE_Y + 1.3, SIDE_WING.z0 + 12),
  "in the upper gallery of the side wing": new Vector3(SIDE_WING.front - gallery, BASE_Y + STOREY + 1.3, SIDE_WING.z0 + 21),
  "in the corner of the two wings": new Vector3(SIDE_WING.front - gallery, BASE_Y + 1.3, FAR_WING.front - gallery),
  "beside the stairs": new Vector3((TALL.x1 + STAIR.x0) / 2, BASE_Y + 1.2, STAIR.z0 + 2),
  "behind the side wing": new Vector3(SITE.x1 - 1.6, STREET_Y + 0.7, 37),
  "in the arcade of the court": new Vector3(AXIS.x, STREET_Y + 1.4, 72.2),
  "in the gallery over the arcade": new Vector3(AXIS.x - 5, STREET_Y + 4.7, 72.2),
  "in the way through the court's wing": new Vector3(-27, STREET_Y + 1.3, AXIS.z),
  "in the tower of the court": new Vector3(-33.7, STREET_Y + 11.4, 72.9),
  "under the olive tree": new Vector3(-36, STREET_Y + 1.5, 62.2),
  "in the yard behind the garden house": new Vector3(-72, STREET_Y + 0.9, 81.2),
  "before a disc of the sign": new Vector3(...worldOf(DISCS[3].u, DISCS[3].v, 0.7)),
  "behind the star of the sign": new Vector3(...worldOf(STAR.u, STAR.v, -0.6)),
};

const UP = new Vector3(0, 1, 0);
const way = new Vector3();
const beside = new Vector3();

/** Whether a place is out of doors, not in a closed room of a building: it sees the sky, or a place that does. */
export function isOutOfDoors(solids: Solids, at: Vector3): boolean {
  const seesSky = (p: Vector3): boolean => solids.cast(p, UP, 40) >= 40;
  if (seesSky(at)) return true;
  for (let turn = 0; turn < 16; turn++) {
    way.set(Math.cos((turn / 8) * Math.PI), 0, Math.sin((turn / 8) * Math.PI));
    const free = solids.cast(at, way, 9);
    for (let off = 0.4; off < free; off += 0.4) if (seesSky(beside.copy(at).addScaledVector(way, off))) return true;
  }
  return false;
}

/** Places all over the open air where a drone has room, the two sites counted as often as the wide air over them. */
export function placesInAir(solids: Solids, many: number, seed: number, room = DRONE_RADIUS + 0.02): Vector3[] {
  const rnd = random(seed);
  const found: Vector3[] = [];
  while (found.length < many) {
    const { min, max } = OPEN_AIR[Math.floor(rnd() * OPEN_AIR.length)];
    const at = new Vector3(...[0, 1, 2].map((axis) => min[axis] + rnd() * (max[axis] - min[axis])));
    if (solids.room(at, room, true) >= room && isOutOfDoors(solids, at)) found.push(at);
  }
  return found;
}
