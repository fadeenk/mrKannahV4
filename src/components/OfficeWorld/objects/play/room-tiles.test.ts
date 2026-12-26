// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Quaternion, Vector3 } from "three";
import { DIE_HALF, levelled, poseAt, throwDie, type DiePose, type DieTable } from "./die-physics.ts";
import { ROOM_TILES } from "./room-tiles.ts";

const FLOOR = 0.105;
/** Radius of the rounded corners of the die. */
const ROUND = 0.0025;
const HOME = { x: 1.85, z: -0.35 };

/** The left bay of the shelf, with the Tsuro box behind the die and the room tiles beside it. */
const TABLE: DieTable = {
  floor: FLOOR,
  blocks: [
    {
      centre: new Vector3(1.84, 0.215, -0.28),
      half: new Vector3(0.11, 0.025, 0.11),
      turn: new Quaternion(-0.664, -0.242, -0.242, 0.664).normalize(),
    },
    ...ROOM_TILES,
  ],
  keep: { minX: HOME.x - 0.09, maxX: HOME.x + 0.1, minZ: HOME.z - 0.034, maxZ: HOME.z + 0.3 },
  home: HOME,
};

/** The same numbers on every run. */
function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const CORNERS = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => new Vector3(x, y, z))));

/** How deep a corner of the die is in one of the tiles, metres. */
function depthInTiles({ position, rotation }: DiePose): number {
  let deepest = 0;
  for (const corner of CORNERS) {
    const at = corner.clone().multiplyScalar(DIE_HALF - ROUND).applyQuaternion(rotation).add(position);
    for (const { centre, half, turn } of ROOM_TILES) {
      const inside = at.clone().sub(centre).applyQuaternion(turn.clone().invert());
      const room = Math.min(half.x - Math.abs(inside.x), half.y - Math.abs(inside.y), half.z - Math.abs(inside.z));
      deepest = Math.max(deepest, room);
    }
  }
  return deepest;
}

/** Air between the die and the top of the flat tile below it, metres; infinite when it is not above that tile. */
function airOverLarder({ position, rotation }: DiePose): number {
  const [{ centre, half, turn }] = ROOM_TILES;
  let least = Infinity;
  for (const corner of CORNERS) {
    const at = corner.clone().multiplyScalar(DIE_HALF - ROUND).applyQuaternion(rotation).add(position);
    const over = at.sub(centre).applyQuaternion(turn.clone().invert());
    // The leaning tile covers the part of it in front.
    if (Math.abs(over.x) < half.x && Math.abs(over.z) < half.z && at.z + centre.z > -0.3) least = Math.min(least, over.y - half.y - ROUND);
  }
  return least;
}

test("the die bounces off the room tiles themselves and never comes to rest on them", () => {
  const random = dice(21);
  const pose: DiePose = { position: new Vector3(HOME.x, FLOOR + DIE_HALF, HOME.z), rotation: new Quaternion() };
  const at: DiePose = { position: new Vector3(), rotation: new Quaternion() };
  let air = Infinity;
  for (let i = 0; i < 400; i++) {
    const thrown = throwDie(pose, TABLE, random);
    assert.ok(thrown, "it always finds a way here");
    for (let t = 0; t <= thrown.seconds; t += 1 / 240) {
      poseAt(thrown, t, at);
      assert.ok(depthInTiles(at) < 0.0005, `${depthInTiles(at)} m deep at throw ${i}, ${t} s`);
      air = Math.min(air, airOverLarder(at));
    }
    poseAt(thrown, thrown.seconds, at);
    assert.ok(Math.abs(at.position.y - FLOOR - DIE_HALF) < 0.0013, `lies at ${at.position.y}`);
    pose.position.copy(at.position);
    pose.rotation.copy(levelled(at.rotation));
  }
  assert.ok(air < 0.001, `the die turns back ${(air * 1000).toFixed(1)} mm above the tile`);
});

test("the tiles leave the die its place", () => {
  assert.equal(depthInTiles({ position: new Vector3(HOME.x, FLOOR + DIE_HALF, HOME.z), rotation: new Quaternion() }), 0);
});
