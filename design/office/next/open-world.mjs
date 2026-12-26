// Opens /office-next in a real browser with the GPU on, for every check in this folder.
// Playwright is not a Repo dependency: set PLAYWRIGHT_MODULE to the folder of an installed copy.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { keepMouseFree } from "./free-mouse.mjs";

const ANALYTICS = /google-analytics|googletagmanager|analytics\.google|doubleclick/;
/** Notes of the browser and of React Three Fiber that say nothing about this page. */
const KNOWN = [/ERR_FAILED/, /powerPreference option is currently ignored/, /THREE\.Clock/];

const SLOTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "work", "browser-slots");
/** Browsers that may draw at the same time on this computer: the graphics card runs out of memory with more. */
const MAX_BROWSERS = Number(process.env.OFFICE_BROWSERS ?? 3);

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Waits for a free place among all runs on this computer. Returns the function that gives it back. */
async function takeSlot() {
  mkdirSync(SLOTS, { recursive: true });
  for (let waited = 0; ; waited++) {
    for (let i = 0; i < MAX_BROWSERS; i++) {
      const slot = path.join(SLOTS, String(i));
      try {
        writeFileSync(slot, String(process.pid), { flag: "wx" });
        const free = () => {
          // Another run may have taken the place since this one gave it back.
          try {
            if (Number(readFileSync(slot, "utf8")) === process.pid) rmSync(slot, { force: true });
          } catch {
            // Already given back.
          }
        };
        process.once("exit", free);
        return free;
      } catch {
        try {
          if (!alive(Number(readFileSync(slot, "utf8")))) rmSync(slot, { force: true });
        } catch {
          // Someone else just gave it back.
        }
      }
    }
    if (waited === 8) console.log("waiting for another browser run to finish");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

async function loadPlaywright() {
  const spec = process.env.PLAYWRIGHT_MODULE;
  if (!spec) return import("playwright");
  return import(pathToFileURL(path.join(spec, "index.mjs")).href);
}

/**
 * Loads the page and waits until the Enter button works. `problems` collects console errors and warnings.
 * `firstLight` holds back what follows the first picture, to show the start of a visit. `lateLight` gives every light
 * map after so many ms, as on a slow line, when the shaders are ready before the light. `query` is added to the
 * address: "features=use", "preview=back". `coat` is what the drone wears since the last visit, in a browser where every
 * skin is open. `context` goes to Playwright's newContext, for phones. `before` gets
 * the empty page, and `ready: false` comes back without waiting for Enter.
 */
export async function openWorld({
  base,
  backend,
  viewport,
  dpr = 1,
  uncapped = false,
  firstLight = false,
  lateLight = 0,
  query = "",
  coat = null,
  context = {},
  before = async () => undefined,
  ready = true,
}) {
  const { chromium } = await loadPlaywright();
  const giveBack = await takeSlot();
  const browser = await chromium.launch({
    channel: "chromium",
    headless: true,
    args: [
      "--use-angle=d3d11",
      "--enable-gpu",
      "--ignore-gpu-blocklist",
      "--enable-unsafe-webgpu",
      ...(uncapped ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"] : []),
    ],
  });
  browser.on("disconnected", giveBack);
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr, ...context });
  await keepMouseFree(page);
  await page.route(ANALYTICS, (route) => route.abort());
  if (lateLight) {
    await page.route(/\/lm\//, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, lateLight));
      await route.continue().catch(() => undefined);
    });
  }
  if (firstLight) await page.route(/\/lm\/(?!.*_lo\.ktx2)|\/(bonsai|back|balcony)\.glb/, (route) => route.abort());
  const problems = [];
  const note = (text) => {
    if (!KNOWN.some((k) => k.test(text)) && !problems.includes(text)) problems.push(text.slice(0, 1500));
  };
  page.on("console", (m) => {
    if (["error", "warning"].includes(m.type())) note(`${m.type()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => note(`page error: ${e.stack}`));

  if (coat)
    await page.addInitScript(
      (coat) => Object.assign(window.localStorage, { "office-coat": coat, "office-dragon": "came", "office-goals": "scored" }),
      coat,
    );
  // The reason of a tab that crashes stands nowhere else. On Windows `timeout` stops a run that way too: the console's
  // stop signal makes every process of the browser write to address zero.
  const cdp = await browser.newBrowserCDPSession();
  cdp.on("Target.targetCrashed", ({ status, errorCode }) => console.log(`the tab crashed: ${status}, code ${errorCode}${errorCode === -1073741819 ? " (or a `timeout` stopped this run)" : ""}`));
  await cdp.send("Target.setDiscoverTargets", { discover: true });
  await before(page);
  const started = Date.now();
  const address = `${base}/office-next?debug${backend === "webgl2" ? "&renderer=webgl" : ""}${query ? `&${query}` : ""}`;
  await page.goto(address, { waitUntil: "load" });
  try {
    if (ready) await page.waitForSelector(`[data-ready="true"][data-backend="${backend}"]`, { timeout: 60_000 });
  } catch (error) {
    await browser.close();
    throw error;
  }
  return { browser, page, problems, readyMs: Date.now() - started };
}

/** Waits until everything that streams in after the first picture shows: the daylight, the parts and the quarter. */
export async function wholeWorld(page, timeout = 60_000) {
  await page.waitForSelector('[data-day="here"]', { timeout });
  await page.waitForFunction(
    () => {
      const world = window.officeWorld;
      window.partsShown ??= Promise.all(["back", "balcony"].map((name) => world.context.shown(name))).then(() => (window.partsShown = true));
      window.quietSince = world.turns.busy ? performance.now() : (window.quietSince ?? performance.now());
      return window.partsShown === true && performance.now() - window.quietSince > 1000;
    },
    null,
    { timeout },
  );
}
