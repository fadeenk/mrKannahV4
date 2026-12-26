// Measures the mean light of each picture on the great ball, for MEANS in outside/ball-program.ts.
//
//   node --experimental-strip-types design/office/next/ball-mean.mjs [--base http://localhost:3120]
// Prints the table to paste there. open-world.mjs says how to point it at Playwright.

import { parseArgs } from "node:util";
import { NIGHTS, PERIOD, PICTURES, RAINS } from "../../../src/components/OfficeWorld/outside/ball-program.ts";
import { standOf } from "../../../src/components/OfficeWorld/outside/layout.ts";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({ options: { base: { type: "string", default: "http://localhost:3120" } } });
const STEPS = 5;

/** The sky and the clock that show one picture alone. */
function moment(picture, step) {
  const share = step / (STEPS - 1);
  if (picture === "moonrise") return { clock: PERIOD * 6 + 13, rain: 0, wet: 0.995 - share * 0.24 };
  const list = picture === "rings" ? RAINS : NIGHTS;
  // The first seconds of a picture still hold the one before it, and its last ones belong to it alone.
  const age = Math.max(2.7, share * (PERIOD - 0.01));
  return { clock: PERIOD * (list.length + list.indexOf(picture)) + age, rain: picture === "rings" ? 1 : 0, wet: picture === "rings" ? 1 : 0.3 };
}
const shots = PICTURES.flatMap((picture) => Array.from({ length: STEPS }, (_, step) => ({ picture, ...moment(picture, step) })));

const { x, z } = standOf("sphere");
const { browser, page, problems } = await openWorld({ base: opt.base, backend: "webgpu", viewport: { width: 640, height: 360 }, query: "features=outside" });
try {
  const means = await page.evaluate(
    async ({ shots, x, z }) => {
      const world = window.officeWorld;
      const { renderer, scene, camera } = world.context;
      const { weather } = scene.getObjectByName("Outside").userData;
      const ball = scene.getObjectByName("Sphere");
      // From the room everything outside is culled by the window, and nobody looks through it here.
      ball.frustumCulled = false;
      world.setNight(1, true);
      // Any target of the page serves as a pattern for one of our own.
      const target = await new Promise((resolve) => {
        const own = renderer.setRenderTarget;
        renderer.setRenderTarget = function (to, ...rest) {
          if (to) {
            renderer.setRenderTarget = own;
            resolve(to.clone());
          }
          return own.call(this, to, ...rest);
        };
      });
      const size = 96;
      target.samples = 0;
      target.setSize(size, size);
      let now = shots[0];
      const fix = (uniform, read) => Object.defineProperty(uniform, "value", { configurable: true, get: read, set: () => undefined });
      fix(weather.clock, () => now.clock);
      fix(weather.rain, () => now.rain);
      fix(weather.closed, () => now.rain);
      fix(weather.wet, () => now.wet);
      const eye = camera.clone();
      const far = 100;
      const turn = Math.atan2(x, z);
      eye.fov = 46;
      eye.aspect = 1;
      eye.near = 1;
      eye.updateProjectionMatrix();
      eye.position.set(x - Math.sin(turn) * far, ball.position.y, z - Math.cos(turn) * far);
      eye.lookAt(ball.position);
      eye.updateMatrixWorld(true);
      const float = (h) => {
        const e = (h >> 10) & 31;
        const m = h & 1023;
        return (h & 32768 ? -1 : 1) * (e === 0 ? m * 2 ** -24 : 2 ** (e - 15) * (1 + m / 1024));
      };
      const out = [];
      // The first picture comes twice: at the first time its shader is still compiling.
      for (const shot of [shots[0], ...shots]) {
        now = shot;
        // The materials read the sky once per frame, so two frames must pass.
        for (let i = 0; i < (out.length ? 2 : 60); i++) await new Promise(requestAnimationFrame);
        const before = renderer.getRenderTarget();
        renderer.setRenderTarget(target);
        renderer.setClearColor(0, 0);
        renderer.clear();
        renderer.render(ball, eye);
        renderer.setRenderTarget(before);
        const data = await renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size);
        const sum = [0, 0, 0, 0];
        for (let i = 0; i + 3 < data.length; i += 4) {
          if (float(data[i + 3]) < 0.5) continue;
          for (let k = 0; k < 3; k++) sum[k] += float(data[i + k]);
          sum[3] += 1;
        }
        out.push({ picture: shot.picture, pixels: sum[3], mean: sum.slice(0, 3).map((v) => Number((v / sum[3]).toFixed(3))) });
        if (out.length === 1) await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      return out.slice(1);
    },
    { shots, x, z },
  );
  console.log(`${means[0].pixels} pixels of the ball in each picture`);
  for (const picture of PICTURES) console.log(`  ${picture}: [${means.filter((m) => m.picture === picture).map((m) => `[${m.mean.join(", ")}]`).join(", ")}],`);
} finally {
  console.log("problems", JSON.stringify(problems).slice(0, 1500));
  await browser.close();
}
