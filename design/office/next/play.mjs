// Plays /office-next in a real browser with real keys and a real mouse, and checks what happens.
//
//   node design/office/next/play.mjs [--base http://localhost:3120] [--backend webgpu|webgl2]
// open-world.mjs says how to point it at Playwright. Exits 1 when a check fails or the console has a problem.

import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    query: { type: "string", default: "" },
  },
});

const { browser, page, problems } = await openWorld({
  base: opt.base,
  backend: opt.backend,
  query: opt.query,
  viewport: { width: 1280, height: 720 },
  lateLight: 4000,
});

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const n = (v) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
const at = (p) => p.map(n).join(", ");

const read = () =>
  page.evaluate(() => {
    const { drone, ball, goals, levels } = window.officeWorld.state;
    return {
      drone: drone.position.toArray(),
      yaw: drone.yaw,
      pitch: drone.pitch,
      speed: drone.velocity.length(),
      velocity: drone.velocity.toArray(),
      ball: ball.position.toArray(),
      ballSpeed: ball.velocity.length(),
      goals,
      night: levels.night.value,
    };
  });
const place = (position, yaw, pitch = 0) =>
  page.evaluate(
    ([position, yaw, pitch]) => window.officeWorld.place(position, yaw, pitch),
    [position, yaw, pitch],
  );
const hold = async (keys, ms) => {
  for (const k of keys) await page.keyboard.down(k);
  await page.waitForTimeout(ms);
  const during = await read();
  for (const k of [...keys].reverse()) await page.keyboard.up(k);
  return during;
};
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

// Before Enter the keys do nothing.
const waiting = await read();
await hold(["w"], 300);
check("keys wait for Enter", dist((await read()).drone, waiting.drone) < 0.01);
await page.getByRole("button", { name: "Enter" }).click();
await page.waitForTimeout(400);

// Flight.
let from = await read();
// The first pictures after Enter can be slow, so this waits for the way and not for a time.
await page.keyboard.down("w");
await page.waitForFunction((x) => window.officeWorld.state.drone.position.x < x - 0.2, from.drone[0], { timeout: 4000 }).catch(() => undefined);
let now = await read();
await page.keyboard.up("w");
check("W flies forward", now.drone[0] < from.drone[0] - 0.15, `${at(from.drone)} to ${at(now.drone)}`);
await page.keyboard.press("r");
await page.waitForTimeout(150);
now = await read();
check("R goes back to the start", dist(now.drone, waiting.drone) < 0.05, at(now.drone));
now = await hold(["d"], 400);
check("D flies right", now.drone[2] < waiting.drone[2] - 0.08, at(now.drone));
now = await hold(["Space"], 400);
check("Space climbs", now.drone[1] > waiting.drone[1] + 0.06, at(now.drone));
const high = now.drone[1];
now = await hold(["c"], 700);
check("C sinks", now.drone[1] < high - 0.06, at(now.drone));

// Looking with the held mouse, then with a drag.
const locked = await page.evaluate(() => document.pointerLockElement !== null);
check("Enter takes the mouse", locked);
from = await read();
await page.mouse.move(640, 360);
await page.mouse.move(840, 330, { steps: 5 });
await page.waitForTimeout(100);
now = await read();
check("the mouse turns the drone", Math.abs(now.yaw - from.yaw) > 0.2 && now.pitch > from.pitch, `${n(from.yaw)} to ${n(now.yaw)}`);
await page.evaluate(() => document.exitPointerLock());
await page.waitForTimeout(200);
from = await read();
await page.mouse.move(400, 300);
await page.mouse.down();
await page.mouse.move(560, 300, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(100);
now = await read();
check("a drag turns the drone", Math.abs(now.yaw - from.yaw) > 0.3, `${n(from.yaw)} to ${n(now.yaw)}`);

// The room holds the drone, at boost, in every direction.
let out = 0;
for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
  await place([2.6, 1.4, -1.4], yaw);
  const { drone } = await hold(["w", "Shift"], 1600);
  const [x, y, z] = drone;
  if (!(x > 0.03 && x < 4.46 && y > 0 && y < 2.7 && z > -2.9 && z < 0.12)) out++;
}
check("the walls hold a boosting drone", out === 0, `${out} of 4 directions got out`);
await place([1.5, 0.35, -1.4], Math.PI / 2);
now = await hold(["w"], 1100);
check("the drone flies under the desk", now.drone[0] < 0.95 && now.drone[1] < 0.6, at(now.drone));

// The ball: a slow push, a boosted hit into the goal, the recoil and the count.
await page.keyboard.press("r");
await page.waitForTimeout(200);
const rest = (await read()).ball;
const behind = [rest[0] + 0.45, 0.13, rest[2]];
await place(behind, Math.PI / 2);
await hold(["w"], 900);
now = await read();
check("flying into the ball rolls it", now.ball[0] < rest[0] - 0.05, `${at(rest)} to ${at(now.ball)}`);

// The goal stands against the window wall, between the low shelf and the riser: GOAL in sim/goal.ts. From the rug the
// near post hides a part of the mouth, so the shot goes a little to the left of its middle (aimFrom).
const GOAL = { mouthZ: -0.406, aimX: 2.637 };
const toGoal = [GOAL.aimX - rest[0], GOAL.mouthZ - rest[2]];
const run = 0.5 / Math.hypot(...toGoal);
await page.keyboard.press("r");
await page.waitForTimeout(200);
await place([rest[0] - toGoal[0] * run, 0.13, rest[2] - toGoal[1] * run], Math.atan2(-toGoal[0], -toGoal[1]));
await page.evaluate(() => {
  const w = window.officeWorld.state;
  window.fastest = 0;
  window.recoil = Infinity;
  const watch = () => {
    const s = w.ball.velocity.length();
    if (s > window.fastest) window.fastest = s;
    if (s > 0.5) window.recoil = Math.min(window.recoil, w.drone.velocity.x);
    window.watcher = requestAnimationFrame(watch);
  };
  watch();
});
const goalsBefore = (await read()).goals;
await hold(["Shift", "w"], 500);
await page.waitForFunction((g) => window.officeWorld.state.goals > g, goalsBefore, { timeout: 4000 }).catch(() => undefined);
const { fastest, recoil } = await page.evaluate(() => {
  cancelAnimationFrame(window.watcher);
  return { fastest: window.fastest, recoil: window.recoil };
});
now = await read();
check("a boosted hit sends it flying", fastest > 3, `${n(fastest)} m/s`);
check("the hit knocks the drone back", recoil < 0.9, `forward speed fell to ${n(recoil)} m/s`);
check("the goal counts", now.goals === goalsBefore + 1, `${goalsBefore} to ${now.goals}`);
const lines = await page.locator('[role="status"]').allTextContents();
check("the page shows the count", lines.some((line) => line.includes("1 goal")), lines.join(" | "));
await page.waitForTimeout(3600);
now = await read();
check("the ball rolls back out", now.ball[2] < GOAL.mouthZ, at(now.ball));

// The headlight: F switches all of its light, and the tail stays lit.
const lampLight = () =>
  page.evaluate(() => {
    const { lamp, levels } = window.officeWorld.state;
    return { lamp, beam: levels.lampPower.value, patch: levels.bounceLight.value.length() };
  });
/** The mean colour of a part of the picture without the page's buttons: red, green, blue. */
const colorOf = async (clip) => {
  const style = "canvas ~ *, [class*=canvas] ~ * { visibility: hidden !important }";
  const picture = (await page.screenshot({ clip, style })).toString("base64");
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const paint = new OffscreenCanvas(image.width, image.height).getContext("2d");
    paint.drawImage(image, 0, 0);
    const { data: bytes } = paint.getImageData(0, 0, image.width, image.height);
    const sum = [0, 0, 0];
    for (let i = 0; i < bytes.length; i++) if (i % 4 < 3) sum[i % 4] += bytes[i];
    return sum.map((v) => Math.round((v * 4) / bytes.length));
  }, picture);
};
/** The middle of the light at the back of the drone, as the screen shows it. */
const tailColor = async () => {
  const spot = await page.evaluate(() => {
    const { scene, camera, drone } = window.officeWorld.context;
    const at = drone.position.clone().set(0, 0, 0);
    const one = at.clone();
    let count = 0;
    scene.getObjectByName("Drone").traverse((o) => {
      if (o.material?.name !== "DroneLamp") return;
      const points = o.geometry.getAttribute("position");
      for (let i = 0; i < points.count; i++) {
        if (one.fromBufferAttribute(points, i).z <= 0) continue;
        at.add(o.localToWorld(one));
        count++;
      }
    });
    const p = camera.toWindow(at.divideScalar(count).project(camera));
    const box = document.querySelector("canvas").getBoundingClientRect();
    return { x: box.left + ((p.x + 1) / 2) * box.width - 2, y: box.top + ((1 - p.y) / 2) * box.height - 2 };
  });
  return colorOf({ ...spot, width: 4, height: 4 });
};
const lampOn = await lampLight();
await page.keyboard.press("f");
await page.waitForTimeout(900);
const lampOff = await lampLight();
const tailOff = await tailColor();
await page.keyboard.press("f");
await page.waitForTimeout(900);
const lampBack = await lampLight();
check(
  "F switches the headlight off and on",
  lampOn.lamp && lampOn.beam > 0 && !lampOff.lamp && lampOff.beam === 0 && lampOff.patch === 0 && lampBack.beam > 0,
  `${n(lampOn.beam)}, ${n(lampOff.beam)}, ${n(lampBack.beam)}`,
);

const [red, green, blue] = tailOff;
check("the tail glows mint with the headlight off", green > 170 && green > red * 1.15 && green > blue, tailOff.join(", "));

// A click on the ball. Mouse free, so the click goes where the ball is on the screen.
await page.keyboard.press("r");
await page.waitForTimeout(200);
await place([rest[0] + 0.9, 0.5, rest[2]], Math.PI / 2, -0.35);
await page.waitForTimeout(700);
const spot = await page.evaluate(() => {
  const w = window.officeWorld;
  const p = w.state.camera.toWindow(w.state.ball.position.clone().project(w.state.camera));
  const box = document.querySelector("canvas").getBoundingClientRect();
  return { x: box.left + ((p.x + 1) / 2) * box.width, y: box.top + ((1 - p.y) / 2) * box.height };
});
await page.mouse.click(spot.x, spot.y);
await page.waitForTimeout(250);
now = await read();
check("a click kicks the ball", dist(now.ball, rest) > 0.05, `${n(dist(now.ball, rest))} m away`);

// The parts that stream in are solid before anything looks for a place on them.
await page.waitForFunction(() => window.officeWorld.features.get("hunt")?.orbs.every((orb) => orb.place), null, { timeout: 30_000 });
const heights = await page.evaluate(() => window.officeWorld.features.get("hunt").orbs.map((orb) => orb.place.y));
const wanted = [0.63, 0.76, 0.32, 0.6, 0.03, 2.02, 0.01];
check("the seven Dragon Balls lie in their places", heights.every((y, i) => Math.abs(y - wanted[i]) < 0.03), heights.map(n).join(", "));

// Day and night.
await page.waitForSelector('[data-day="here"]', { timeout: 15_000 });
await page.keyboard.press("n");
await page.waitForTimeout(3000);
check("N brings the day", (await read()).night === 0);
await page.getByRole("button", { name: /Night/ }).click();
await page.waitForTimeout(3000);
check("the button brings the night", (await read()).night === 1);

// Each light map stays in its own slot: the day's light on the window frame would make the whole picture white.
await place([1.52, 1.12, -0.75], Math.PI);
await page.waitForTimeout(700);
const byWindow = await colorOf({ x: 0, y: 0, width: 1280, height: 720 });
check("at night the window frame is lit by the night", Math.max(...byWindow) > 25 && Math.max(...byWindow) < 140, byWindow.join(", "));

check("the console is clean", problems.length === 0, problems.join(" | "));
await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
