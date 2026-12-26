// Looks through the window from both sides: each picture must be the same with and without the culling that leaves
// out what the window hides (scene/into-window.ts, outside/through-window.ts).
//
//   node design/office/next/window.mjs [--base http://localhost:3120] [--backend webgpu|webgl2] [--shots <folder>]
// open-world.mjs says how to point it at Playwright. Exits 1 when something is missing from a picture or the console
// has a problem.

import { mkdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { openWorld, wholeWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    shots: { type: "string" },
  },
});

/** Eyes of the camera, and what they look at. The window is 0.77 m wide, around x 1.5. */
const DESK = [0.35, 1.0, -1.5];
const SHELF = [3.3, 1.1, -2.7];
const FLOOR = [2.2, 0, -1.4];
const VIEWS = {
  "balcony left": [[0.75, 1.3, 0.75], SHELF],
  "balcony left, down": [[0.95, 1.9, 0.6], FLOOR],
  "balcony middle": [[1.5, 1.35, 0.7], [1.5, 1.0, -2.5]],
  "balcony middle, desk": [[1.7, 1.2, 0.5], DESK],
  "balcony right": [[2.4, 1.4, 0.8], DESK],
  "balcony right, down": [[2.1, 1.9, 0.6], [1.0, 0, -1.6]],
  "at the sill": [[1.5, 1.15, 0.16], SHELF],
  "at the sill, desk": [[1.55, 1.15, 0.16], DESK],
  "city left": [[-1.2, 1.6, 4.2], SHELF],
  "city middle": [[1.5, 1.3, 4.8], [1.5, 1.2, -2.5]],
  "city right": [[4.4, 1.7, 4.0], DESK],
  "city above": [[1.6, 3.2, 3.6], FLOOR],
  "city below": [[1.4, -0.3, 3.4], [1.5, 2.6, -2.0]],
  "room, to the window": [[1.5, 1.4, -1.6], [1.5, 1.3, 3]],
  "room, along the wall": [[3.6, 1.5, -0.6], [0.4, 1.2, 1.5]],
  "room, down to the street": [[1.5, 1.45, -0.12], [1.5, -3, 4]],
};

const { browser, page, problems } = await openWorld({ base: opt.base, backend: opt.backend, viewport: { width: 640, height: 480 } });
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
await page.getByRole("button", { name: "Enter" }).click();
await page.waitForFunction(() => window.officeWorld.features.get("hunt")?.orbs.every((orb) => orb.place), null, { timeout: 30_000 });
await wholeWorld(page);
await page.waitForTimeout(1500);

const compare = (night) =>
  page.evaluate(
    async ({ night, views }) => {
      const world = window.officeWorld;
      const { pipeline } = world.has;
      const { camera, renderer, scene } = world.context;
      world.setNight(night, true);
      const V = camera.position.constructor;
      const render = pipeline.render.bind(pipeline);
      const frames = (n) => new Promise((resolve) => {
        const tick = () => (n-- > 0 ? requestAnimationFrame(tick) : resolve());
        tick();
      });
      const aim = ([at, to]) => {
        camera.position.set(...at);
        camera.up.set(0, 1, 0);
        camera.lookAt(...to);
        camera.updateMatrixWorld();
      };
      const read = async () => {
        const target = pipeline.sceneTarget;
        const { width, height } = target;
        return { width, height, halves: (await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height)).slice() };
      };
      /** Every mesh with its own bounds, and none of them left out. */
      const drawAll = () => {
        const kept = [];
        scene.traverse((o) => {
          if (!o.isMesh) return;
          kept.push([o, o.boundingSphere, o.frustumCulled]);
          o.boundingSphere = undefined;
          o.frustumCulled = false;
        });
        render();
        for (const [o, sphere, culled] of kept) Object.assign(o, { boundingSphere: sphere, frustumCulled: culled });
      };
      const real = (half) => {
        const [e, f] = [(half >> 10) & 31, half & 1023];
        return e === 0 ? 0 : 2 ** (e - 15) * (1 + f / 1024);
      };
      const rows = [];
      for (const [name, view] of Object.entries(views)) {
        const [at, to] = view;
        const [dx, dy, dz] = to.map((v, i) => v - at[i]);
        world.place(at, Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
        // The world's own step decides what to leave out for this eye; its camera is put there after it.
        pipeline.render = () => {
          aim(view);
          world.has.intoWindow.update(camera.position);
          render();
        };
        await frames(4);
        // The world stands still between the two pictures.
        world.step = pipeline.render = () => undefined;
        aim(view);
        world.has.intoWindow.update(camera.position);
        render();
        const some = await read();
        drawAll();
        const all = await read();
        // The sky moves on a little with every picture, so a pixel counts only when the whole picture is out of the
        // range of the two around it.
        render();
        const again = await read();
        delete world.step;
        const { width, height } = all;
        const stride = all.halves.length / height;
        const missing = new Map();
        const differs = [];
        let count = 0;
        for (let y = 0; y < height; y += 2)
          for (let x = 0; x < width; x += 2) {
            const i = y * stride + x * 4;
            let off = 0;
            for (let c = 0; c < 3; c++) {
              const [a, b, d] = [some, all, again].map(({ halves }) => real(halves[i + c]));
              off = Math.max(off, Math.max(Math.min(a, d) - b, b - Math.max(a, d)) / (Math.max(a, b) + 0.02));
            }
            if (off < 0.08) continue;
            count++;
            differs.push([x, y]);
          }
        // Names a few of the things that the culling took from the picture.
        const hidden = [];
        scene.traverse((o) => o.isMesh && o.boundingSphere && hidden.push(o));
        const spheres = hidden.map((o) => o.boundingSphere);
        for (const o of hidden) o.boundingSphere = undefined;
        for (let n = 0; n < Math.min(12, differs.length); n++) {
          const [x, y] = differs[Math.floor((n * differs.length) / 12)] ?? differs[n];
          const row = renderer.backend.isWebGPUBackend ? y : height - 1 - y;
          const ray = new V(((x + 0.5) / width) * 2 - 1, 1 - ((row + 0.5) / height) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
          world.raycaster.set(camera.position, ray);
          const [hit] = world.raycaster.intersectObjects(hidden, false);
          if (hit) missing.set(hit.object.name, (missing.get(hit.object.name) ?? 0) + 1);
        }
        hidden.forEach((o, n) => (o.boundingSphere = spheres[n]));
        pipeline.render = render;
        const names = [...missing].sort((a, b) => b[1] - a[1]).map(([n]) => n);
        rows.push({ name, share: count / ((width / 2) * (height / 2)), names });
      }
      return rows;
    },
    { night, views: VIEWS },
  );

const place = (id) => page.evaluate((id) => window.officeWorld.state.signals.emit("askPlace", id), id);
const rounds = [
  ["on arrival", async () => undefined],
  [
    "after flying in and out",
    async () => {
      await page.evaluate(() => {
        // A ball that lies elsewhere, so that things which move are part of the test.
        const { ball } = window.officeWorld.state;
        ball.position.set(1.9, 0.11, -0.7);
      });
      for (const id of ["balcony", "books", "balcony", "clients", "balcony"]) {
        await place(id);
        await page.waitForTimeout(3300);
      }
    },
  ],
];
for (const [round, prepare] of rounds) {
  await prepare();
  for (const night of [true, false])
    for (const { name, share, names } of await compare(night))
      check(`${opt.backend} ${night ? "night" : "day"}, ${round}: ${name}`, share < 0.0005, share < 0.0005 ? "" : `${(share * 100).toFixed(1)}% differs: ${names.slice(0, 7).join(", ")}`);
}
if (opt.shots) {
  mkdirSync(opt.shots, { recursive: true });
  await page.addStyleTag({ content: "[data-ready] > :not([class*=canvas]) { display: none !important }" });
  for (const night of [true, false])
    for (const name of ["balcony left", "balcony middle", "balcony right", "city middle"]) {
      const [at, to] = VIEWS[name];
      const [dx, dy, dz] = to.map((v, i) => v - at[i]);
      await page.evaluate(([n, a, y, p]) => {
        window.officeWorld.setNight(n, true);
        window.officeWorld.place(a, y, p);
      }, [night, at, Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))]);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${opt.shots}/${opt.backend}_${night ? "night" : "day"}_${name.replaceAll(" ", "-")}.png` });
    }
}
check("the console is clean", problems.length === 0, problems.join(" | "));
await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
