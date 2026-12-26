// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { BULBS, RAIL, SLAB } from "../outside/balcony-layout.ts";
import { HeightMap } from "../outside/city-map.ts";
import { LAKE, lakeMiddle, shoreAt, WATER_Y } from "../outside/lake-plan.ts";
import { LAKE_WEDGE, STREET_Y } from "../outside/layout.ts";
import { buildQuarter } from "../outside/quarter-plan.ts";
import { jetsFor } from "./jets.ts";
import { secondsOf } from "./programme.ts";
import { TALLEST } from "./show-score.ts";
import { distanceFor, GOING, showEye, stillEye, type Eye } from "./show-eye.ts";

/** Half the picture as tangents, as follow-camera.ts sets it: 60 degrees up and down, and at least 22 to each side. */
const shape = (width: number, height: number): { across: number; up: number } => {
  const up = Math.max(Math.tan(Math.PI / 6), (Math.tan((22 * Math.PI) / 180) * height) / width);
  return { across: (up * width) / height, up };
};
const DESK = shape(1920, 1080);
const PHONE = shape(390, 844);
const WINDOWS = { desk: DESK, phone: PHONE, tablet: shape(820, 1180), square: shape(1024, 768), lying: shape(844, 390) };

/** Eyes behind a drone that can press the button, from every side, and one that looks back at the house. */
const STARTS: Eye[] = [
  { x: 2.55, y: 1.3, z: 0.95, yaw: Math.PI, pitch: -0.1 },
  { x: 2.1, y: 0.8, z: 0.8, yaw: -2.6, pitch: 0.3 },
  { x: 2.9, y: 1.75, z: 1.1, yaw: 2.4, pitch: -0.7 },
  { x: 1.62, y: 1.62, z: 0.75, yaw: Math.PI, pitch: -0.12 },
  { x: 2.55, y: 1.25, z: 2.4, yaw: 0, pitch: 0 },
  { x: 1.2, y: 1.6, z: -0.6, yaw: Math.PI, pitch: 0 },
];
const FRAME = 1 / 60;
const LONG = secondsOf("show");
const inHall = (from: Eye): boolean => from.z < 0;

/** Where a point is in the picture, -1 to 1 across and up. */
function seen(eye: Eye, { across, up }: { across: number; up: number }, p: { x: number; y: number; z: number }): { x: number; y: number } {
  const [dx, dy, dz] = [p.x - eye.x, p.y - eye.y, p.z - eye.z];
  const [sy, cy, sp, cp] = [Math.sin(eye.yaw), Math.cos(eye.yaw), Math.sin(eye.pitch), Math.cos(eye.pitch)];
  const flat = -sy * dx - cy * dz;
  const ahead = flat * cp + dy * sp;
  if (ahead <= 0) return { x: Infinity, y: Infinity };
  return { x: (cy * dx - sy * dz) / ahead / across, y: (dy * cp - flat * sp) / ahead / up };
}

test("it begins where the visitor's eye is and ends before the middle of the lake", () => {
  for (const { across } of Object.values(WINDOWS))
    for (const from of STARTS) {
      const first = showEye(from, 0, across);
      if (!inHall(from)) for (const k of ["x", "y", "z", "yaw", "pitch"] as const) assert.ok(Math.abs(first[k] - from[k]) < 1e-9, k);
      const last = showEye(from, LONG, across);
      const lake = lakeMiddle();
      assert.ok(Math.abs(last.x - lake.x) < 1e-6);
      assert.ok(Math.abs(lake.z - last.z - distanceFor(across)) < 1e-6);
    }
});

test("nothing jumps, and it never flies faster than 120 m/s", () => {
  for (const { across } of Object.values(WINDOWS))
    for (const from of STARTS.filter((s) => !inHall(s))) {
      let was = showEye(from, 0, across);
      let fast = 0;
      for (let t = FRAME; t < LONG; t += FRAME) {
        const now = showEye(from, t, across);
        const speed = Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z) / FRAME;
        // The time constant of a push at the start is felt as a jerk over 60 m/s².
        assert.ok(speed - fast < 60 * FRAME + 0.3, `${(speed - fast).toFixed(2)} m/s more at ${t.toFixed(2)} s`);
        assert.ok(speed < 120, `${speed.toFixed(0)} m/s at ${t.toFixed(2)} s`);
        assert.ok(Math.abs(now.yaw - was.yaw) / FRAME < 1.7, `turns ${((now.yaw - was.yaw) / FRAME).toFixed(2)} rad/s`);
        assert.ok(Math.abs(now.pitch - was.pitch) / FRAME < 0.8);
        fast = speed;
        was = now;
      }
    }
});

test("it leaves between the handrail and the bulbs, and touches no roof and no palm", () => {
  const heights = new HeightMap();
  const { palms } = buildQuarter(heights).plan;
  assert.ok(palms.length > 100, `${palms.length} palms`);
  const bulbs = BULBS.y - BULBS.sag - 0.06;
  for (const { across } of Object.values(WINDOWS))
    for (const from of STARTS) {
      for (let t = 0; t < LONG; t += FRAME / 2) {
        const { x, y, z } = showEye(from, t, across);
        if (from.z < RAIL.z && Math.abs(z - RAIL.z) < 0.09) assert.ok(y > RAIL.y + 0.12, `${y.toFixed(2)} m over the floor at the rail`);
        if (z < SLAB.edge + 0.05 && z > 0.2 && from.z < RAIL.z) assert.ok(y < bulbs, `${y.toFixed(2)} m under the bulbs`);
        if (z < 30) continue;
        const over = y - STREET_Y;
        if (z < LAKE_WEDGE.z0) assert.ok(over >= 24.8, `${over.toFixed(1)} m over the street at z ${z.toFixed(0)}`);
        assert.ok(over > heights.heightAt(x, z) + 6, `${over.toFixed(1)} m over a roof`);
        for (const palm of palms)
          if (Math.hypot(palm.x - x, palm.z - z) < 4) assert.ok(over > palm.high + 3, `a palm of ${palm.high.toFixed(1)} m`);
      }
    }
});

test("a phone held upright shows the whole lake, and every window all of its water", () => {
  const { x, z } = lakeMiddle();
  for (const [name, window] of Object.entries(WINDOWS))
    for (let t = GOING; t <= LONG; t += 0.5) {
      const eye = showEye(STARTS[0], t, window.across);
      for (const jet of jetsFor(240)) {
        const foot = seen(eye, window, { x: x + jet.x, y: WATER_Y, z: z + jet.z });
        // The nearest jets of a wide window may stand at its lower edge.
        assert.ok(Math.abs(foot.x) < 1, `${name}: a jet of ${jet.group} at ${foot.x.toFixed(2)} after ${t} s`);
        assert.ok(Math.abs(foot.y) < 1, `${name}: a jet of ${jet.group} at ${foot.y.toFixed(2)} up after ${t} s`);
      }
    }
  for (const eye of [showEye(STARTS[0], 32.5, PHONE.across), showEye(STARTS[0], GOING, PHONE.across), stillEye(PHONE.across)])
    for (let across = -LAKE.half; across <= LAKE.half; across += 1) {
      const { near, far } = shoreAt(across);
      for (const edge of [near, far]) {
        const at = seen(eye, PHONE, { x: x + across, y: WATER_Y, z: z + edge });
        assert.ok(Math.abs(at.x) < 1 && Math.abs(at.y) < 1, `the shore at ${across} is at ${at.x.toFixed(2)}, ${at.y.toFixed(2)}`);
      }
    }
});

test("the top of the tallest water stays in the picture", () => {
  const { x, z } = lakeMiddle();
  for (const [name, window] of Object.entries(WINDOWS)) {
    for (let t = 32; t <= LONG; t += 0.25) {
      const top = seen(showEye(STARTS[0], t, window.across), window, { x, y: WATER_Y + TALLEST, z: z - 5 });
      assert.ok(top.y < 0.985, `${name}: ${top.y.toFixed(2)} at ${t} s`);
    }
    assert.ok(seen(stillEye(window.across), window, { x, y: WATER_Y + 44, z }).y < 0.95);
  }
});
