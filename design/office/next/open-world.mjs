import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { keepMouseFree } from "./free-mouse.mjs";

const ANALYTICS = /google-analytics|googletagmanager|analytics\.google|doubleclick/;
const KNOWN = [/ERR_FAILED/, /powerPreference option is currently ignored/, /THREE\.Clock/];

export const AT_NIGHT = "2026-12-15T22:00";
export const AT_NOON = "2026-12-15T12:00";

export function fakeClock(local) {
  const RealDate = Date;
  let ahead = 0;
  window.setClock = (local) => (ahead = new RealDate(local).getTime() - RealDate.now());
  window.setClock(local);
  window.Date = class extends RealDate {
    constructor(...given) {
      super(...(given.length ? given : [RealDate.now() + ahead]));
    }
    static now() {
      return RealDate.now() + ahead;
    }
  };
}

const SLOTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "work", "browser-slots");
const MAX_BROWSERS = Number(process.env.OFFICE_BROWSERS ?? 3);

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function takeSlot() {
  mkdirSync(SLOTS, { recursive: true });
  for (let waited = 0; ; waited++) {
    for (let i = 0; i < MAX_BROWSERS; i++) {
      const slot = path.join(SLOTS, String(i));
      try {
        writeFileSync(slot, String(process.pid), { flag: "wx" });
        const free = () => {
          try {
            if (Number(readFileSync(slot, "utf8")) === process.pid) rmSync(slot, { force: true });
          } catch {}
        };
        process.once("exit", free);
        return free;
      } catch {
        try {
          if (!alive(Number(readFileSync(slot, "utf8")))) rmSync(slot, { force: true });
        } catch {}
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
  clock = AT_NIGHT,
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
  await page.addInitScript(fakeClock, clock);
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

export async function wholeWorld(page, timeout = 60_000) {
  await page.waitForSelector('[data-later-light="here"]', { timeout });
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
