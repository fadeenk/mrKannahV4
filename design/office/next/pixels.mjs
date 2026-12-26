// Looks for broken pixels: draws the scene from many random places, and lists what is infinite, not a number or
// far too bright. One such pixel can spoil the whole picture through the bloom. It also reads the capture that the
// room mirrors: its cameras are mirrored ones, and one broken pixel there makes the room black.
//
//   node design/office/next/pixels.mjs [--base http://localhost:3120] [--backend webgpu|webgl2] [--views 600] [--seed 1]
//     [--light night|day]
// The views stand in the room, on the balcony, in every box of the open air, and on the way of the show's eye to the
// lake while the fountains play. Half of them see rain and half a clear sky. open-world.mjs says how to point it at
// Playwright. Exits 1 when it finds a broken pixel or the console has a problem.

import { parseArgs } from "node:util";
import { OPEN_AIR } from "../../../src/components/OfficeWorld/outside/sites.ts";
import { showEye } from "../../../src/components/OfficeWorld/show/show-eye.ts";
import { SHOW_LASTS } from "../../../src/components/OfficeWorld/show/show-lasts.ts";
import { openWorld, wholeWorld } from "./open-world.mjs";
import { roomMirror } from "./room-mirror.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    views: { type: "string", default: "600" },
    seed: { type: "string", default: "1" },
    light: { type: "string", default: "" },
  },
});
const { browser, page, problems } = await openWorld({
  base: opt.base,
  backend: opt.backend,
  viewport: { width: 640, height: 360 },
});
await page.getByRole("button", { name: "Enter" }).click();
await page.waitForFunction(() => window.officeWorld.features.get("hunt")?.orbs.every((orb) => orb.place), null, { timeout: 30_000 });
await wholeWorld(page);
// The water joins the scene once the plan of its pieces is written.
await page.waitForFunction(() => window.officeWorld.context.scene.getObjectByName("FountainWater"), null, { timeout: 30_000 });
await page.waitForTimeout(1000);

const boxes = {
  room: { min: [0.1, 0.06, -2.85], max: [4.4, 2.6, -0.08] },
  balcony: { min: [0.2, 0.05, 0.25], max: [3, 2.4, 1.4] },
  "before the balcony": { min: [-2, -0.5, 1.6], max: [5, 3.5, 5] },
  ...Object.fromEntries(OPEN_AIR.map((box, i) => [`open air ${i + 1}`, box])),
};
/** Where the views are, in turn. */
const PLACES = ["room", "balcony", "room", "before the balcony", ...OPEN_AIR.map((_, i) => `open air ${i + 1}`), "show"];
const RAIL = { x: 1.62, y: 1.32, z: 0.95, yaw: Math.PI, pitch: -0.08 };
/** Tangent of half the angle that the picture shows from left to right. */
const across = await page.evaluate(() => {
  const { camera } = window.officeWorld.context;
  return Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
});

function viewsFor(night) {
  let state = Number(opt.seed) * 7919 + (night ? 1 : 2);
  const random = (from, to) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return from + (state / 2 ** 32) * (to - from);
  };
  return Array.from({ length: Number(opt.views) }, (_, i) => {
    const place = PLACES[i % PLACES.length];
    const rain = Math.floor(i / PLACES.length) % 2;
    if (place === "show") {
      const show = random(0, SHOW_LASTS.show);
      const { x, y, z, yaw, pitch } = showEye(RAIL, show, across);
      return { place, rain, show, at: [x, y, z], yaw, pitch };
    }
    const { min, max } = boxes[place];
    return { place, rain, at: min.map((v, k) => random(v, max[k])), yaw: random(-Math.PI, Math.PI), pitch: random(-1.2, 1) };
  });
}

let broken = 0;
for (const night of [true, false].filter((night) => !opt.light || (opt.light === "night") === night)) {
  const views = viewsFor(night);
  const found = await page.evaluate(
    async ({ night, views, rail }) => {
      const world = window.officeWorld;
      const { pipeline } = world.has;
      const { camera, renderer, scene, drone } = world.context;
      world.setNight(night, true);
      const { weather } = scene.getObjectByName("Outside").userData;
      const { programme } = scene.getObjectByName("FountainWater").userData;
      const render = pipeline.render.bind(pipeline);
      let view = null;
      const aim = () => {
        camera.position.set(...view.at);
        camera.up.set(0, 1, 0);
        camera.rotation.set(view.pitch, view.yaw, 0, "YXZ");
        camera.updateMatrixWorld();
      };
      pipeline.render = () => {
        if (view) aim();
        render();
      };
      const V = camera.position.constructor;
      const rows = [];
      let most = 0;
      for (view of views) {
        const { at, yaw, pitch, rain, show } = view;
        weather.wish.rain = rain;
        weather.rain.value = weather.closed.value = weather.wet.value = rain;
        // In the show the drone stays at the rail, and what the picture leaves out follows the eye.
        if (show !== undefined) programme.play("show", show);
        else if (programme.playing.name !== "rest") programme.end();
        drone.watch = show === undefined ? null : aim;
        if (show === undefined) world.place(at, yaw, pitch);
        else world.place([rail.x, rail.y, rail.z], rail.yaw, rail.pitch);
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const target = pipeline.sceneTarget;
        const { width, height } = target;
        const halves = await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height);
        const stride = halves.length / height;
        const bad = { count: 0, x: 0, y: 0, value: 0 };
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++)
            for (let c = 0; c < 3; c++) {
              const half = halves[y * stride + x * 4 + c];
              const [e, f] = [(half >> 10) & 31, half & 1023];
              const value = e === 31 ? Infinity : 2 ** (e - 15) * (1 + f / 1024);
              if (value !== Infinity) most = Math.max(most, value);
              if (value < 2000) continue;
              if (bad.count++ === 0 || value > bad.value) Object.assign(bad, { x, y, value });
            }
        if (bad.count === 0) continue;
        const row = renderer.backend.isWebGPUBackend ? bad.y : height - 1 - bad.y;
        const ray = new V(((bad.x + 0.5) / width) * 2 - 1, 1 - ((row + 0.5) / height) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
        world.raycaster.set(camera.position, ray);
        const seen = [];
        scene.traverseVisible((o) => o.isMesh && seen.push(o));
        const hit = world.raycaster.intersectObjects(seen, false).slice(0, 2);
        rows.push(
          `${bad.value === Infinity ? "BROKEN" : `bright ${Math.round(bad.value)}`} x${bad.count} ${view.place}, ${rain ? "rain" : "clear"}, from ${at.map((v) => v.toFixed(3))} yaw ${view.yaw.toFixed(4)} pitch ${view.pitch.toFixed(4)}: ` +
            hit.map((h) => `${h.object.name}/${h.object.material.name} at ${h.distance.toFixed(2)} m`).join(", "),
        );
      }
      view = null;
      pipeline.render = render;
      drone.watch = null;
      weather.wish.rain = null;
      return { rows, most };
    },
    { night, views, rail: RAIL },
  );
  const bad = found.rows.filter((row) => row.startsWith("BROKEN"));
  broken += bad.length;
  console.log(`${opt.backend} ${night ? "night" : "day"}: ${opt.views} views, ${bad.length} with a broken pixel, brightest ${Math.round(found.most)}`);
  for (const row of found.rows.slice(0, 14)) console.log(`  ${row}`);

  const sides = await roomMirror(page, night);
  const spoiled = sides.filter(({ broken }) => broken);
  broken += spoiled.length;
  console.log(`${opt.backend} ${night ? "night" : "day"}: the room's mirror, ${spoiled.length} of 6 sides broken`);
  for (const s of spoiled) console.log(`  BROKEN side ${s.side}: ${s.bad} pixels, first ${s.first}, mean ${s.mean.toFixed(3)}`);
}
for (const p of problems) console.log(p);
await browser.close();
process.exitCode = broken || problems.length ? 1 : 0;
