// Checks that a busy computer gets the full picture back: something holds up every frame for some seconds, twice.
//   node busy.mjs [--base http://localhost:3140] [--backend webgpu|webgl2] [--tier desktop] [--held 45]
import { parseArgs } from "node:util";
import { openWorld, wholeWorld } from "./open-world.mjs";

const { values: options } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3140" },
    backend: { type: "string", default: "webgpu" },
    tier: { type: "string", default: "desktop" },
    /** Milliseconds that each frame of the busy time lasts longer. */
    held: { type: "string", default: "45" },
  },
});

const { browser, page, problems } = await openWorld({
  base: options.base,
  backend: options.backend,
  viewport: { width: 1280, height: 720 },
  dpr: 1.5,
  query: `tier=${options.tier}`,
});
await page.getByRole("button", { name: "Enter" }).click();
await wholeWorld(page);

await page.evaluate((held) => {
  window.busy = false;
  const hold = () => {
    const until = performance.now() + (window.busy ? held : 0);
    while (performance.now() < until);
    requestAnimationFrame(hold);
  };
  hold();
}, Number(options.held));

const start = Date.now();
const since = (from) => (Date.now() - from) / 1000;
let last = "";
let fell = false;
/** What the page draws now, printed when it changes. Returns whether it is the full picture. */
const look = async () => {
  const { share, ease, width } = await page.evaluate(() => ({ ...window.officeWorld.picture, width: document.querySelector("canvas").width }));
  const now = `canvas ${width} px, ${Math.round(share * 100)} % of it drawn, ease ${ease}`;
  if (now !== last) console.log(`${since(start).toFixed(1).padStart(6)} s  ${(last = now)}`);
  const full = share === 1 && ease === 0;
  fell ||= !full;
  return full;
};
const until = async (seconds, done) => {
  const from = Date.now();
  while (since(from) < seconds) {
    const full = await look();
    if (done && full) return since(from);
    await page.waitForTimeout(250);
  }
  return null;
};

const back = [await until(20, true)];
for (let round = 0; round < 2; round++) {
  await page.evaluate(() => (window.busy = true));
  await until(6);
  await page.evaluate(() => (window.busy = false));
  back.push(await until(25, true));
}
console.log(`the full picture is there after ${back.map((s) => (s === null ? "too long" : `${s.toFixed(1)} s`)).join(", ")}`);
for (const problem of problems) console.log(problem);
await browser.close();
const good = fell && !back.includes(null) && problems.length === 0;
console.log(good ? "passed" : fell ? "FAILED" : "FAILED: the picture never got smaller");
process.exit(good ? 0 : 1);
