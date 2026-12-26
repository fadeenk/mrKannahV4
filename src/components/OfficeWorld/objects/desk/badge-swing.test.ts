// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { MathUtils, Vector3 } from "three";
import { HOOK, STRAP, Swing } from "./badge-swing.ts";

/** Frame times of a real display: never twice the same. */
const frames = [0.0167, 0.0171, 0.0163, 0.0125000001, 0.0334, 0.0167];

/** How far the card is from straight down, degrees. */
const angle = ({ card }: Swing): number =>
  MathUtils.radToDeg(Math.acos((HOOK.y - card.at.y) / card.at.distanceTo(HOOK)));

/** Runs for some seconds and returns the widest angle. */
function run(swing: Swing, seconds: number, each: (time: number, dt: number) => number): number {
  let widest = 0;
  let time = 0;
  for (let i = 0; time < seconds; i++) {
    const dt = frames[i % frames.length];
    time += dt;
    swing.step(dt, each(time, dt));
    widest = Math.max(widest, angle(swing));
  }
  return widest;
}

test("a badge that nobody touches hangs still", () => {
  const swing = new Swing();
  assert.ok(run(swing, 3, () => 0) < 0.2);
});

test("held up and let down, it comes to rest on the wall without a wild swing", () => {
  const swing = new Swing();
  const heldCard = new Vector3(0.34, 1.24, -2.47);
  const heldEnd = new Vector3(0.34, 1.33, -2.47);
  run(swing, 1.5, () => {
    swing.wantedEnd.copy(heldEnd);
    swing.wantedCard.copy(heldCard);
    return 1;
  });
  assert.ok(swing.card.at.distanceTo(heldCard) < 0.02, "it is where the drone wants it");
  assert.ok(swing.end.at.distanceTo(HOOK) < STRAP + 1e-3, "the strap does not stretch");
  run(swing, 0.8, (time) => {
    const share = MathUtils.smootherstep(1 - time / 0.8, 0, 1);
    swing.wantedEnd.lerpVectors(swing.restEnd, heldEnd, share);
    swing.wantedCard.lerpVectors(swing.restCard, heldCard, share);
    return share;
  });
  assert.ok(run(swing, 3, () => 0) < 25);
  assert.ok(swing.card.at.distanceTo(swing.restCard) < 0.004, "it is back at its place");
});

test("a drone that passes close makes it swing, and it stays under its hook", () => {
  const swing = new Swing();
  const drone = { position: new Vector3(0.22, 1.02, -3.4), velocity: new Vector3(0, 0, 1.5) };
  const widest = run(swing, 1.4, (time, dt) => {
    drone.position.addScaledVector(drone.velocity, dt);
    swing.blow(drone, time);
    return 0;
  });
  assert.ok(widest > 4 && widest < 45, `${widest} degrees`);
});

test("a drone that hovers beside it only stirs it", () => {
  const swing = new Swing();
  const drone = { position: new Vector3(0.2, 1.07, -2.47), velocity: new Vector3() };
  const widest = run(swing, 12, (time) => {
    swing.blow(drone, time);
    return 0;
  });
  assert.ok(widest > 0.5 && widest < 14, `${widest} degrees`);
});
