// Knocks at the tiny door on the balcony and follows the whole visit: the leaf, the camera, the lamp and the drone.
//
//   node design/office/next/door.mjs [--base http://localhost:3120] [--backend webgpu|webgl2]
//       [--input keys|mouse|touch|calm|pad|away|late] [--query preview=balcony] [--shots <folder>]
// `calm` asks for less motion. `pad` lands on the landing pad first, which has a camera of its own as well. `away`
// knocks in passing. `late` gives the code of the door late, and needs the test server (dev.mjs) for that.
// Without --input the parts run side by side. open-world.mjs says how to point it at Playwright.
// Exits 1 when a part of the visit is missing or the console has a problem.

import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const INPUTS = ["keys", "mouse", "touch", "calm", "pad", "away", "late"];
const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    input: { type: "string" },
    query: { type: "string", default: "" },
    shots: { type: "string" },
  },
});

if (!opt.input) {
  const parts = INPUTS.map(
    (input) =>
      new Promise((done) => {
        const part = spawn(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2), "--input", input]);
        let said = "";
        for (const out of [part.stdout, part.stderr]) out.on("data", (text) => (said += text));
        part.on("close", (code) => {
          console.log(`---- ${input}\n${said.trimEnd()}`);
          done(code);
        });
      }),
  );
  process.exit((await Promise.all(parts)).some((code) => code !== 0) ? 1 : 0);
}

const NEAR = [[2.3, 0.16, 0.5], -0.62, -0.2];
const FAR = [[2.05, 0.4, 0.85], -0.75, -0.35];
/** The top of the door frame in the scene's picture, and the wall beside it. The usual camera sees both elsewhere. */
const FRAME = [2.664, 0.114, 0.215];
const WALL = [2.5, 0.12, 0.206];
const LEAF = [2.66, 0.05, 0.21];

/** Longer than the hunt waits for an answer to the knock (hunt/index.ts), ms. */
const LATE = 8500;

const phone = opt.input === "touch";
/** Files that `late` has held back. */
let held = 0;
const { browser, page, problems } = await openWorld({
  base: opt.base,
  backend: opt.backend,
  viewport: phone ? { width: 412, height: 839 } : { width: 1280, height: 720 },
  dpr: phone ? 2 : 1,
  query: opt.query,
  context: {
    ...(phone ? { hasTouch: true, isMobile: true } : {}),
    ...(opt.input === "calm" ? { reducedMotion: "reduce" } : {}),
  },
  before: async (page) => {
    if (opt.input !== "late") return;
    await page.route(/tiny-door_ts/, async (route) => {
      held++;
      await new Promise((resolve) => setTimeout(resolve, LATE));
      await route.continue().catch(() => undefined);
    });
  },
});

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const cm = (metres) => `${(metres * 100).toFixed(1)} cm`;
const shot = async (name) => {
  if (!opt.shots) return;
  mkdirSync(opt.shots, { recursive: true });
  await page.screenshot({ path: path.join(opt.shots, `door-${opt.input}-${opt.backend}-${name}.png`) });
};

/** Notes the signals, and the door, the drone, the camera and the lamp in each frame. */
const watchWorld = () =>
  page.evaluate(() => {
    const world = window.officeWorld;
    const { signals } = world.state;
    const now = () => performance.now() / 1000;
    window.log = [];
    window.rows = [];
    for (const name of ["used", "tinyDoor", "tinyMoment"]) signals.on(name, (value) => window.log.push({ name, value, at: now() }));
    const find = (name) => world.context.scene.getObjectByName(name) ?? null;
    let hinge = null;
    const row = () => {
      hinge ??= find("TinyDoorHinge");
      const { drone, camera, levels } = world.state;
      window.rows.push({
        at: now(),
        leaf: hinge?.rotation.y ?? null,
        drone: drone.position.toArray(),
        behind: camera.position.distanceTo(drone.position),
        lamp: levels.lampPower.value,
        inside: find("TinyDoorInside")?.visible ?? null,
      });
      requestAnimationFrame(row);
    };
    row();
  });

const place = async ([at, yaw, pitch], settle) => {
  await page.evaluate(([a, b, c]) => window.officeWorld.place(a, b, c), [at, yaw, pitch]);
  await page.waitForTimeout(settle);
};
const until = (test, ms = 15_000) => page.waitForFunction(test, null, { timeout: ms }).then(() => true, () => false);
const last = () => page.evaluate(() => window.rows.at(-1));
const since = (from) => page.evaluate((a) => window.rows.filter((r) => r.at >= a), from);
const events = (name) => page.evaluate((n) => window.log.filter((e) => e.name === n), name);
const fresh = () => page.evaluate(() => void (window.log.length = window.rows.length = 0));
const knock = () => page.keyboard.press("e");
const used = () => until(() => window.log.some((e) => e.name === "used" && e.value === "tiny_door"));
const told = () => until(() => window.log.some((e) => e.name === "tinyDoor"));
const shuts = () => until(() => window.rows.at(-1).leaf === 0 && window.rows.some((r) => r.leaf > 1.6));
const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

const onScreen = (at) =>
  page.evaluate(([x, y, z]) => {
    const { camera } = window.officeWorld.state;
    const p = camera.toWindow(camera.position.clone().set(x, y, z).project(camera));
    return { x: (p.x / 2 + 0.5) * window.innerWidth, y: (0.5 - p.y / 2) * window.innerHeight };
  }, at);
const cursorOver = async (at) => {
  const { x, y } = await onScreen(at);
  await page.mouse.move(x, y);
  await page.waitForTimeout(80);
  return page.evaluate(() => window.officeWorld.context.renderer.domElement.style.cursor);
};

/** One whole visit after a knock. `first` is the one that brings the ball. */
const visit = async (label, { first = false, pointing = false } = {}) => {
  check(`${label}: the knock is taken`, await used());
  check(`${label}: the door says that it is open`, await told());
  const [{ at: from }] = await events("used");
  await page.waitForTimeout(1100);
  await shot(label);
  if (pointing) {
    const [frame, wall] = [await cursorOver(FRAME), await cursorOver(WALL)];
    check(`${label}: the hand shows over the door in this picture, and not beside it`, frame === "pointer" && wall === "", `"${frame}", "${wall}"`);
  }
  check(`${label}: the door shuts again`, await shuts());
  const end = await last();
  const rows = await since(from + 0.6);
  const stray = Math.max(...rows.map((r) => apart(r.drone, end.drone)));
  check(`${label}: the drone stays where it is`, stray < 0.03, cm(stray));
  const moments = (await events("tinyMoment")).map((e) => e.value);
  const wanted = ["knock", "comes", ...(first ? ["gift"] : []), "hello", "leaves"];
  check(`${label}: each moment is told once, in order`, moments.join() === wanted.join(), moments.join(", "));
  // The lens of the balcony comes back in a second and a half.
  await page.waitForTimeout(2600);
  const after = await last();
  // Put down once more on its spot, the drone has the camera where it belongs.
  await page.evaluate(() => {
    const { drone } = window.officeWorld.state;
    window.officeWorld.place(drone.position.toArray(), drone.yaw, drone.pitch);
  });
  await page.waitForTimeout(1200);
  const { behind } = await last();
  check(`${label}: the camera is behind the drone again`, Math.abs(after.behind - behind) < 0.01, `${after.behind.toFixed(3)} m, usual ${behind.toFixed(3)} m`);
  check(`${label}: nothing is left inside`, after.inside === false);
  const least = Math.min(...rows.map((r) => r.lamp));
  check(`${label}: the drone's lamp makes room and comes back`, least < after.lamp * 0.3 && after.lamp > 0, `${least.toFixed(3)}, then ${after.lamp.toFixed(3)}`);
};

const PARTS = {
  keys: async () => {
    await place(NEAR, 600);
    await fresh();
    await knock();
    await visit("first", { first: true });

    await fresh();
    await knock();
    await used();
    await page.waitForTimeout(700);
    await knock();
    await told();
    await page.waitForTimeout(900);
    await knock();
    check("a knock during the visit: the door still shuts", await shuts());
    const [{ at: from }] = await events("used");
    const end = await last();
    check("a knock during the visit: the robot stays longer", end.at - from > 6.2, `${(end.at - from).toFixed(2)} s`);
    check("a knock during the visit: the door tells once", (await events("tinyDoor")).length === 1);
    const rows = await since(from);
    const fastest = Math.max(...rows.slice(1).map((r, i) => Math.abs(r.leaf - rows[i].leaf) / Math.max(0.016, r.at - rows[i].at)));
    check("a knock during the visit: the leaf never jumps", fastest < 6, `${fastest.toFixed(1)} rad/s`);

    await page.waitForTimeout(1400);
    await fresh();
    await knock();
    await told();
    await page.waitForTimeout(500);
    const close = await last();
    await page.keyboard.down("s");
    await page.waitForTimeout(700);
    await page.keyboard.up("s");
    await page.waitForTimeout(500);
    const flown = await last();
    check("the visitor can fly on, with the camera behind the drone", apart(flown.drone, close.drone) > 0.1 && flown.behind < 0.43, `${close.behind.toFixed(2)} m, then ${flown.behind.toFixed(2)} m`);
  },
  mouse: async () => {
    await place(FAR, 1200);
    // The page holds the mouse: a click means what glows. No movement, because that would turn the drone.
    check("the page holds the mouse", await page.evaluate(() => document.pointerLockElement !== null));
    await fresh();
    await page.mouse.down();
    await page.mouse.up();
    await visit("held mouse", { first: true });
    await page.evaluate(() => document.exitPointerLock());
    await place(FAR, 1200);
    const { x, y } = await onScreen(LEAF);
    await fresh();
    await page.mouse.click(x, y);
    await visit("free mouse", { pointing: true });
  },
  touch: async () => {
    await place(FAR, 1200);
    const { x, y } = await onScreen(LEAF);
    await fresh();
    await page.touchscreen.tap(x, y);
    await visit("finger", { first: true });
  },
  calm: async () => {
    await place(NEAR, 600);
    await fresh();
    await knock();
    await used();
    await page.waitForTimeout(250);
    const { leaf } = await last();
    check("the door is open at once", leaf > 1.7, leaf.toFixed(2));
    await shot("open");
    check("it shuts by itself", await shuts());
    const [{ at: from }] = await events("used");
    const end = await last();
    check("after some seconds", end.at - from > 5 && end.at - from < 8, `${(end.at - from).toFixed(2)} s`);
    const rows = await since(from);
    check("the camera does not move", Math.max(...rows.map((r) => Math.abs(r.behind - end.behind))) < 0.02);
    check("the door tells once", (await events("tinyDoor")).length === 1);
  },
  pad: async () => {
    const ask = (name, value) => page.evaluate(([n, v]) => window.officeWorld.state.signals.emit(n, v), [name, value]);
    await ask("askUse", "landing_pad");
    check("the drone lands", await until(() => window.officeWorld.state.drone.guide !== null, 25_000));
    await ask("askClose");
    check("and flies on", await until(() => window.officeWorld.state.drone.guide === null, 25_000));
    await page.waitForTimeout(1500);
    await place(NEAR, 1000);
    await fresh();
    await knock();
    check("the knock is taken", await used());
    await page.waitForTimeout(3000);
    const { behind, leaf } = await last();
    check("the camera is at the open door", leaf > 1.6 && behind < 0.3, `${behind.toFixed(2)} m from the drone`);
  },
  away: async () => {
    await place(NEAR, 600);
    await fresh();
    await page.keyboard.down("s");
    await page.waitForTimeout(120);
    await knock();
    await page.waitForTimeout(1000);
    await page.keyboard.up("s");
    check("a knock in passing is taken", await used());
    await page.waitForTimeout(2500);
    const [{ at: from }] = await events("used");
    const most = Math.max(...(await since(from)).map((r) => r.behind));
    check("the camera stays with a drone that flew away", most < 0.6, `${most.toFixed(2)} m`);
  },
  late: async () => {
    await page.evaluate(() => window.officeWorld.context.shown("balcony"));
    await place(NEAR, 300);
    await fresh();
    await knock();
    check("the knock is taken", await used());
    if (held === 0) return console.log("skip  the code of the door came at once: this part needs the test server (dev.mjs)");
    const lies = await until(() => !window.officeWorld.features.get("hunt").orbs[6].waits);
    check("the ball lies on the deck when nobody answers", lies && (await events("tinyMoment")).length === 0);
    const heard = page.locator('[role="status"]').filter({ hasText: "A Dragon Ball lies on the balcony" });
    check("a screen reader hears of it", await heard.waitFor({ state: "attached", timeout: 1000 }).then(() => true, () => false));
    check("the door opens all the same", await told());
    const moments = (await events("tinyMoment")).map((e) => e.value);
    check("and nobody brings a second ball", !moments.includes("gift"), moments.join(", "));
  },
};

try {
  const enter = page.getByRole("button", { name: "Enter" });
  await (phone ? enter.tap() : enter.click());
  await page.waitForFunction(() => ["use", "hunt"].every((f) => window.officeWorld.state.features.includes(f)), null, { timeout: 60_000 });
  await watchWorld();
  await place(NEAR, 0);
  if (opt.input !== "late") check("the door waits behind the balcony", await until(() => window.rows.at(-1).leaf !== null, 40_000));
  await PARTS[opt.input]();
} catch (error) {
  check("the check runs to its end", false, String(error).slice(0, 400));
}
for (const p of problems) check("the console is quiet", false, p.slice(0, 600));
await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
