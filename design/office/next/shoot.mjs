// Flies the drone to fixed spots in a real browser, takes a screenshot at each and measures the frame rate.
//
//   node design/office/next/shoot.mjs [--base http://localhost:3120] [--backend webgpu,webgl2] [--mode night,day]
//       [--views start,under] [--size 1600x900] [--fps] [--ui] [--first] [--query features=use]
//       [--at name:x,y,z,yaw,pitch ...] [--use <object id>] [--wait 900]
// open-world.mjs says how to point it at Playwright.
// Writes design/office/next/review/browser/<backend>_<mode>_<view>.png. --first keeps the small light maps on.
// --at shoots from any spot instead of a named view. --use asks for an object before the shot, --wait is in ms.
// With --fps the browser runs without its frame cap and the script prints the median and slow frame times.

import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { openWorld, wholeWorld } from "./open-world.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "review", "browser");

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu,webgl2" },
    mode: { type: "string", default: "night" },
    views: { type: "string", default: "start" },
    size: { type: "string", default: "1600x900" },
    dpr: { type: "string", default: "1" },
    fps: { type: "boolean", default: false },
    ui: { type: "boolean", default: false },
    first: { type: "boolean", default: false },
    query: { type: "string", default: "" },
    at: { type: "string", multiple: true, default: [] },
    use: { type: "string" },
    wait: { type: "string", default: "900" },
  },
});

/** Drone position (three.js metres), heading and pitch in radians. Heading 0 looks at -Z, PI/2 at the desk wall. */
const VIEWS = {
  start: { at: [1.78, 0.98, -1.62], yaw: 1.5, pitch: -0.12 },
  desk: { at: [0.95, 0.98, -1.9], yaw: 1.05, pitch: -0.1 },
  bonsai: { at: [0.72, 0.98, -2.02], yaw: 2.5, pitch: -0.05 },
  under: { at: [1.35, 0.3, -1.62], yaw: 1.42, pitch: 0.02 },
  goal: { at: [1.9, 0.45, -1.2], yaw: 3.8, pitch: -0.12 },
  books: { at: [3.29, 1.4, -1.55], yaw: 0, pitch: -0.1 },
  onair: { at: [2.95, 1.5, -0.92], yaw: -1.7, pitch: -0.05 },
  balcony: { at: [1.6, 1.4, 1.2], yaw: Math.PI, pitch: -0.05 },
  house: { at: [1.55, 1.35, 3.0], yaw: 0, pitch: -0.05 },
  cables: { at: [0.42, 0.46, -2.1], yaw: 0.35, pitch: 0.12 },
  shelf: { at: [1.5, 0.75, -0.95], yaw: 0.1 + Math.PI, pitch: -0.12 },
  window: { at: [1.5, 1.35, -1.0], yaw: Math.PI, pitch: 0.04 },
  wall: { at: [0.9, 1.7, -0.8], yaw: 1.5, pitch: 0.02 },
  room: { at: [3.7, 1.55, -2.3], yaw: 1.95, pitch: -0.18 },
  far: { at: [1.0, 1.5, -0.7], yaw: -1.25, pitch: -0.08 },
  glass: { at: [1.45, 1.4, -0.14], yaw: Math.PI, pitch: 0 },
  // Flown with keys from the start: into the corner under the desk, where the headlight is close to two walls.
  corner: { fly: [["s", 1200], ["d", 700], ["c", 900], ["Shift+w", 1200]] },
};

for (const spot of opt.at) {
  const [name, numbers] = spot.split(":");
  const [x, y, z, yaw = 0, pitch = 0] = numbers.split(",").map(Number);
  VIEWS[name] = { at: [x, y, z], yaw, pitch };
}
const views = opt.at.length ? opt.at.map((s) => s.split(":")[0]) : opt.views.split(",");
await mkdir(OUT, { recursive: true });
const [width, height] = opt.size.split("x").map(Number);
let failures = 0;

for (const backend of opt.backend.split(",")) {
  const { browser, page, problems, readyMs } = await openWorld({
    base: opt.base,
    backend,
    viewport: { width, height },
    dpr: Number(opt.dpr),
    uncapped: opt.fps,
    firstLight: opt.first,
    query: opt.query,
  });
  console.log(`[${backend}] ready after ${readyMs} ms`);
  if (opt.ui) await page.screenshot({ path: path.join(OUT, `${backend}_enter.png`) });
  await page.getByRole("button", { name: "Enter" }).click();
  await page.waitForTimeout(2500);
  if (!opt.ui) await page.addStyleTag({ content: "[data-ready] > :not([class*=canvas]) { display: none !important }" });

  if (!opt.first) await wholeWorld(page);
  for (const mode of opt.mode.split(",")) {
    await page.evaluate((night) => window.officeWorld.setNight(night, true), mode === "night");
    for (const view of views) {
      const v = VIEWS[view];
      if (v.fly) {
        await page.keyboard.press("r");
        await page.waitForTimeout(400);
        for (const [keys, ms] of v.fly) {
          for (const k of keys.split("+")) await page.keyboard.down(k);
          await page.waitForTimeout(ms);
          for (const k of keys.split("+")) await page.keyboard.up(k);
        }
      } else await page.evaluate(({ at, yaw, pitch }) => window.officeWorld.place(at, yaw, pitch), v);
      if (opt.use) await page.evaluate((id) => window.officeWorld.state.signals.emit("askUse", id), opt.use);
      await page.waitForTimeout(opt.fps ? 600 : Number(opt.wait));
      if (opt.fps) {
        const times = await page.evaluate(
          () =>
            new Promise((done) => {
              const out = [];
              let last = performance.now();
              const tick = (now) => {
                out.push(now - last);
                last = now;
                if (out.length < 400) requestAnimationFrame(tick);
                else done(out.slice(20).sort((a, b) => a - b));
              };
              requestAnimationFrame(tick);
            }),
        );
        const at = (q) => times[Math.floor(times.length * q)];
        console.log(
          `[${backend}] ${mode} ${view}: ${(1000 / at(0.5)).toFixed(0)} fps median, ${at(0.5).toFixed(2)} ms; ` +
            `p95 ${at(0.95).toFixed(2)} ms`,
        );
      } else {
        const file = path.join(OUT, `${backend}_${mode}_${view}${opt.first ? "_first" : ""}.png`);
        await page.screenshot({ path: file });
        console.log("shot", path.relative(process.cwd(), file));
      }
    }
  }
  if (opt.fps) {
    const drawn = await page.evaluate(async () => {
      const canvas = document.querySelector("canvas");
      const gl = document.createElement("canvas").getContext("webgl2");
      const name = gl?.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
      return `${canvas.width}x${canvas.height} on ${name}`;
    });
    console.log(`[${backend}] drawn at ${drawn}`);
  }
  const bytes = await page.evaluate(() => window.officeWorld.state.downloaded);
  console.log(`[${backend}] world files downloaded: ${bytes} bytes`);
  for (const p of problems) console.log(`[${backend}] ${p}`);
  failures += problems.length;
  await browser.close();
}
process.exitCode = failures ? 1 : 0;
