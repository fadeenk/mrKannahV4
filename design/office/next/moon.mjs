// Measures the moon in finished pictures while the view turns, and beside the great ball under it. Neither its size nor its size
// beside the ball may change by a tenth over the middle 80 % of the picture's width.
//   node moon.mjs [--base http://localhost:3140] [--backend webgpu|webgl2] [--windows wide,upright] [--shots <folder>]
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { openWorld, wholeWorld } from "./open-world.mjs";

const { values: options } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3140" },
    backend: { type: "string", default: "webgpu" },
    windows: { type: "string", default: "wide,large,upright,side" },
    shots: { type: "string", default: "" },
  },
});
const WINDOWS = {
  wide: { width: 1600, height: 900 },
  large: { width: 1920, height: 975 },
  upright: { width: 824, height: 1830 },
  side: { width: 1830, height: 824 },
};
/** Where the moon stands across the picture, -1 to 1. */
const ACROSS = [-0.8, -0.4, 0, 0.4, 0.8];
const MOST = 0.1;

const { browser, page, problems } = await openWorld({
  base: options.base,
  backend: options.backend,
  viewport: WINDOWS.wide,
  query: "tier=desktop",
});
await page.getByRole("button", { name: "Enter" }).click();
await wholeWorld(page);
if (options.shots) mkdirSync(options.shots, { recursive: true });

await page.evaluate(() => {
  const world = window.officeWorld;
  const { camera, renderer, scene } = world.context;
  const { pipeline } = world.has;
  const { weather } = scene.getObjectByName("Outside").userData;
  const Vector = camera.position.constructor;
  world.setNight(true, true);
  const flat = document.createElement("canvas");
  const render = pipeline.render.bind(pipeline);
  let wanted = null;
  pipeline.render = (still) => {
    weather.wish.rain = 0;
    weather.rain.value = weather.closed.value = weather.wet.value = 0;
    render(still);
    if (!wanted) return;
    const { domElement: canvas } = renderer;
    [flat.width, flat.height] = [canvas.width, canvas.height];
    flat.getContext("2d", { willReadFrequently: true }).drawImage(canvas, 0, 0);
    wanted();
    wanted = null;
  };
  const picture = () => new Promise((done) => (wanted = done));

  const [right, up] = [23, 21.5].map((d) => (d * Math.PI) / 180);
  const toMoon = new Vector(-Math.sin(right) * Math.cos(up), Math.sin(up), Math.cos(right) * Math.cos(up));
  /** Older versions have a flat picture. */
  const shown = (point) => (camera.toWindow ? camera.toWindow(point.project(camera)) : point.project(camera));
  const moonAt = () => shown(toMoon.clone().multiplyScalar(1e4).add(camera.position));

  /** Half the moon's width in pixels, along rays to its upper side, where no cloud lies before it: where the light falls. */
  const radius = (x, y) => {
    const { width, height } = flat;
    const { data } = flat.getContext("2d").getImageData(0, 0, width, height);
    const light = (px, py) => {
      const i = (Math.round(py) * width + Math.round(px)) * 4;
      return data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1;
    };
    const found = [];
    for (let degrees = -10; degrees <= 190; degrees += 2) {
      const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), -Math.sin((degrees * Math.PI) / 180)];
      let [best, at] = [0, 0];
      for (let r = height * 0.05; r < height * 0.4; r += 0.5) {
        const [x0, y0, x1, y1] = [x + cos * (r - 3), y + sin * (r - 3), x + cos * (r + 3), y + sin * (r + 3)];
        if (Math.min(x0, x1) < 1 || Math.max(x0, x1) > width - 2 || Math.min(y0, y1) < 1 || Math.max(y0, y1) > height - 2) break;
        const fall = light(x0, y0) - light(x1, y1);
        if (fall > best) [best, at] = [fall, r];
      }
      if (best > 40) found.push(at);
    }
    found.sort((a, b) => a - b);
    return { half: found[found.length >> 1], rays: found.length, spread: found[Math.floor(found.length * 0.9)] - found[Math.floor(found.length * 0.1)] };
  };

  /** Turns the view until the moon stands at `across`, and measures. `ball` is the great ball's middle and radius. */
  window.measure = async (across, pitch, ball) => {
    const eye = [1.5, 1.75, 2.75];
    let yaw = Math.PI - right;
    for (let i = 0; i < 12; i++) {
      world.place(eye, yaw, pitch);
      await picture();
      const off = moonAt().x - across;
      if (Math.abs(off) < 0.004) break;
      yaw -= off * 0.55;
    }
    const at = moonAt();
    const [x, y] = [(at.x * 0.5 + 0.5) * flat.width, (0.5 - at.y * 0.5) * flat.height];
    const moon = radius(x, y);
    // The ball stands elsewhere across: its size in the picture is taken where the moon stands.
    const away = new Vector(...ball.at).sub(camera.position);
    const half = Math.asin(ball.radius / away.length());
    const turn = Math.atan2(toMoon.x, toMoon.z);
    const edge = (side) => shown(new Vector(Math.sin(turn + side * half), 0, Math.cos(turn + side * half)).multiplyScalar(400).add(camera.position)).x;
    return { across: at.x, moon: moon.half * 2, rays: moon.rays, spread: moon.spread, ball: (Math.abs(edge(1) - edge(-1)) * flat.width) / 2 };
  };
});

/** The great ball: its middle and its radius, metres. */
const ball = await page.evaluate(() => {
  const mesh = window.officeWorld.context.scene.getObjectByName("Sphere");
  mesh.geometry.computeBoundingSphere();
  return { at: mesh.position.toArray(), radius: mesh.geometry.boundingSphere.radius * mesh.scale.x };
});

let bad = 0;
for (const name of options.windows.split(",")) {
  await page.setViewportSize(WINDOWS[name]);
  await page.waitForTimeout(400);
  const rows = [];
  for (const across of ACROSS) {
    const row = await page.evaluate(([across, ball]) => window.measure(across, 0.24, ball), [across, ball]);
    rows.push(row);
    if (options.shots) writeFileSync(path.join(options.shots, `${options.backend}-${name}-${across}.png`), await page.screenshot());
  }
  for (const { across, moon, rays, spread, ball } of rows)
    console.log(`${options.backend} ${name.padEnd(8)} moon at ${across.toFixed(2).padStart(5)}: ${moon.toFixed(0)} px wide (${rays} rays, spread ${spread} px), ball there ${ball.toFixed(0)} px, moon/ball ${(moon / ball).toFixed(3)}`);
  const change = (of) => Math.max(...rows.map(of)) / Math.min(...rows.map(of)) - 1;
  const [size, beside] = [change(({ moon }) => moon), change(({ moon, ball }) => moon / ball)];
  // A disc that is cut off gives too few rays to trust: here 3 to 11.
  const good = size < MOST && beside < MOST && rows.every(({ rays }) => rays >= 40);
  if (!good) bad++;
  console.log(`${options.backend} ${name.padEnd(8)} the moon changes by ${(size * 100).toFixed(1)} %, and beside the ball by ${(beside * 100).toFixed(1)} %${good ? "" : "  FAILED"}`);
}
for (const problem of problems) console.log(problem);
await browser.close();
process.exit(bad || problems.length ? 1 : 0);
