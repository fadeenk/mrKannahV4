// Browser half of the bake gate: screenshots of /office-next at every camera, Day and Night.
//
// Run against the production build (`npm run build && npm run serve`):
//   node design/office/v2/gate_screens.mjs [baseUrl]
// baseUrl defaults to http://localhost:3000. Playwright is not a Repo dependency: set
// PLAYWRIGHT_MODULE to an installed copy (a path or file:// URL of its package folder) if
// `import("playwright")` does not resolve.
//
// Writes design/office/v2/review/browser/<CAM>_<mode>.png; `make_sheets.py --gate` pairs them
// with the Cycles renders. Reduced motion is emulated so the camera snaps to each pose and the
// parallax is off; the pointer rests on the page chrome, so no zone is highlighted.

import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "review", "browser");
const BASE = process.argv[2] ?? "http://localhost:3000";
const ANALYTICS = /google-analytics|googletagmanager|analytics\.google|doubleclick/;

// Canvas size of the Cycles renders (render_lookdev.py). The canvas fills the viewport.
const VIEWPORT = { width: 1344, height: 756 };

// Bottom-bar label -> camera name in render_lookdev.py.
const SHOTS = [
  ["Overview", "CAM_Overview"],
  ["Apps", "CAM_Apps"],
  ["Showcase", "CAM_Showcase"],
  ["Clients", "CAM_Clients"],
  ["Contact", "CAM_Contact"],
  ["Playground", "CAM_Playground"],
];

// modeFromHour() picks the mode from the local clock.
const HOURS = { day: 12, night: 22 };

async function loadPlaywright() {
  const spec = process.env.PLAYWRIGHT_MODULE;
  if (!spec) return import("playwright");
  const url = spec.startsWith("file:") ? spec : pathToFileURL(path.join(spec, "index.mjs")).href;
  return import(url);
}

const { chromium } = await loadPlaywright();
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  // The real GPU: SwiftShader is too slow and trips the quality fallback to the poster.
  args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"],
});

let failures = 0;
for (const [mode, hour] of Object.entries(HOURS)) {
  const ctx = await browser.newContext({ viewport: VIEWPORT, reducedMotion: "reduce" });
  await ctx.route(ANALYTICS, (route) => route.abort());
  await ctx.addInitScript((h) => {
    Date.prototype.getHours = () => h;
  }, hour);
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("ERR_FAILED")) {
      failures++;
      console.error(`[${mode}] console error: ${m.text()}`);
    }
  });
  page.on("pageerror", (e) => {
    failures++;
    console.error(`[${mode}] page error: ${e.message}`);
  });

  await page.goto(`${BASE}/office-next`, { waitUntil: "load" });
  await page.waitForFunction(() => !document.body.textContent.includes("Loading the studio"), null, {
    timeout: 120_000,
  });
  // Keep the pointer off the canvas, then hide the page chrome so only the scene is captured.
  await page.mouse.move(VIEWPORT.width - 5, 5);
  await page.waitForTimeout(1500);

  for (const [label, cam] of SHOTS) {
    await page.getByRole("navigation", { name: "Studio zones" }).getByRole("button", { name: label }).click();
    await page.mouse.move(VIEWPORT.width - 5, 5);
    // Reduced motion snaps the camera; this covers the hover fade and any diegetic settle.
    await page.waitForTimeout(2500);
    const hide = await page.addStyleTag({
      // Only the page chrome: the display OS has its own header and nav.
      content: "[class*='chrome'], [class*='zoneBar'], [class*='corner'], [class*='credits'], [class*='orbitHint'], [class*='hoverHint'] { visibility: hidden !important; }",
    });
    const file = path.join(OUT, `${cam}_${mode}.png`);
    await page.locator("canvas").first().screenshot({ path: file });
    await hide.evaluate((el) => el.remove());
    console.log(file);
  }
  await ctx.close();
}
await browser.close();
if (failures) {
  console.error(`${failures} console or page error(s); see above.`);
  process.exitCode = 1;
}
