import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openWorld, wholeWorld } from "./open-world.mjs";

const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const base = arg("--base", "http://localhost:3120");
const shots = arg("--shots", null);
if (shots) mkdirSync(shots, { recursive: true });

const HARD_STEP_OF_255 = 12;
const MOST_PERCENT_APART = 0.12;

const VIEWS = {
  "window frame": [[1.35, 1.3, 0.42], [1.13, 1.3, 0.08]],
  "window sash": [[1.5, 1.45, 0.42], [1.5, 1.56, 0.05]],
  "window sill": [[1.5, 1.0, 0.5], [1.5, 0.72, 0.12]],
  "plaster beside the window": [[2.0, 1.2, 0.5], [2.05, 1.25, 0.15]],
  "wooden screen": [[0.75, 1.2, 0.5], [0.72, 1.2, 0.15]],
  "plaster at the end": [[2.6, 1.7, 0.6], [2.62, 1.75, 0.15]],
  "stone pier": [[3.0, 1.5, 0.7], [3.2, 1.5, 0.25]],
};

async function look(backend) {
  const { browser, page, problems } = await openWorld({ base, backend, viewport: { width: 900, height: 720 }, query: "tier=desktop" });
  await page.getByRole("button", { name: "Enter" }).click();
  await page.addStyleTag({ content: "[data-ready] > :not([class*=canvas]) { display: none !important }" });
  await wholeWorld(page);
  await page.waitForFunction(
    () => ["night", "glow"].every((kind) => performance.getEntriesByType("resource").some((e) => e.name.endsWith(`/balcony_${kind}.ktx2`))),
    null,
    { timeout: 40_000 },
  );
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    const { context, has } = window.officeWorld;
    window.moving = [has.dust.mesh];
    context.scene.traverse((o) => o.name.includes("bonsai") && window.moving.push(o));
  });
  const steps = {};
  for (const night of [true, false]) {
    await page.evaluate((v) => window.officeWorld.setNight(v, true), night);
    for (const [name, [eye, to]] of Object.entries(VIEWS)) {
      await page.evaluate(
        ([a, t]) => {
          const w = window.officeWorld;
          const { camera } = w.context;
          const { pipeline, droneView } = w.has;
          w.place(a, 0, 0);
          window.realRender ??= pipeline.render.bind(pipeline);
          pipeline.render = () => {
            camera.position.set(...a);
            camera.up.set(0, 1, 0);
            camera.lookAt(...t);
            camera.updateMatrixWorld();
            droneView.root.visible = false;
            for (const thing of window.moving) thing.visible = false;
            window.realRender();
          };
        },
        [eye, to],
      );
      await page.waitForTimeout(600);
      const picture = await page.screenshot();
      const row = `${name}, ${night ? "night" : "day"}`;
      if (shots) writeFileSync(path.join(shots, `${backend} ${row}.png`), picture);
      steps[row] = await page.evaluate(
        async ([data, hard]) => {
          const image = await createImageBitmap(await (await fetch(data)).blob());
          const board = new OffscreenCanvas(image.width, image.height).getContext("2d");
          board.drawImage(image, 0, 0);
          const { data: px, width, height } = board.getImageData(0, 0, image.width, image.height);
          const grey = (i) => px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
          let many = 0;
          for (let y = 0; y < height; y++)
            for (let x = 1; x < width; x++) {
              const i = (y * width + x) * 4;
              if (Math.abs(grey(i) - grey(i - 4)) > hard) many++;
            }
          return (100 * many) / (height * (width - 1));
        },
        [`data:image/png;base64,${picture.toString("base64")}`, HARD_STEP_OF_255],
      );
    }
  }
  await browser.close();
  return { steps, problems };
}

const [gpu, gl] = await Promise.all([look("webgpu"), look("webgl2")]);
let failed = 0;
for (const row of Object.keys(gpu.steps)) {
  const [a, b] = [gpu.steps[row], gl.steps[row]];
  const bad = Math.abs(a - b) > MOST_PERCENT_APART;
  if (bad) failed++;
  console.log(`${bad ? "FAIL" : "ok  "} ${row}: hard steps ${a.toFixed(2)}% on WebGPU, ${b.toFixed(2)}% on WebGL2`);
}
for (const problem of [...gpu.problems, ...gl.problems]) {
  failed++;
  console.log("FAIL", problem);
}
console.log(failed ? `${failed} FAILED` : "all smooth");
process.exit(failed ? 1 : 0);
