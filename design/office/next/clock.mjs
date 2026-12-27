import { mkdirSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { modeAt } from "../../../src/data/daylight.ts";
import { fakeClock, openWorld, wholeWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    part: { type: "string", default: "poster,first,dusk,hands,dragon,buttons" },
    size: { type: "string", default: "1280x720" },
    shots: { type: "string" },
  },
});
if (opt.shots) mkdirSync(opt.shots, { recursive: true });
const [width, height] = opt.size.split("x").map(Number);
const phone = width < 700;
const context = phone ? { hasTouch: true, isMobile: true } : {};

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const NORTH = "America/New_York";
const SOUTH = "Australia/Sydney";
const CASES = [
  [NORTH, "2026-06-21T12:00", "day"],
  [NORTH, "2026-12-21T12:00", "day"],
  [NORTH, "2026-06-21T00:00", "night"],
  [NORTH, "2026-12-21T00:00", "night"],
  [NORTH, "2026-06-21T05:41", "night"],
  [NORTH, "2026-06-21T05:43", "day"],
  [NORTH, "2026-06-21T20:17", "day"],
  [NORTH, "2026-06-21T20:19", "night"],
  [NORTH, "2026-12-21T07:08", "night"],
  [NORTH, "2026-12-21T07:10", "day"],
  [NORTH, "2026-12-21T16:50", "day"],
  [NORTH, "2026-12-21T16:52", "night"],
  [SOUTH, "2026-12-21T19:00", "day"],
  [SOUTH, "2026-06-21T19:00", "night"],
  ["America/Sao_Paulo", "2026-12-21T18:00", "day"],
  ["America/Sao_Paulo", "2026-06-21T18:00", "night"],
];
const [BEFORE_DUSK, AFTER_DUSK, NEXT_NOON] = ["2026-12-21T16:50", "2026-12-21T16:52", "2026-12-22T12:00"];

const open = (options = {}) => openWorld({ base: opt.base, backend: opt.backend, viewport: { width, height }, context, ...options });
const enter = (page) => page.getByRole("button", { name: "Enter" }).click();
const modeOf = (page) => page.locator("[data-mode]").getAttribute("data-mode");
const turnsTo = (page, mode, timeout = 25_000) =>
  page.waitForFunction((night) => window.officeWorld.state.levels.night.value === night, mode === "night" ? 1 : 0, { timeout }).then(() => true, () => false);
const setClock = (page, local) => page.evaluate((local) => window.setClock(local), local);
const shot = async (page, name) => {
  if (opt.shots) await page.screenshot({ path: path.join(opt.shots, `${name}-${opt.backend}-${width}x${height}.png`) });
};
const quiet = (problems) => check("the console is quiet", problems.length === 0, problems.join(" | "));

async function lightOf(page) {
  const picture = (await page.screenshot({ type: "png" })).toString("base64");
  return page.evaluate(async (picture) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${picture}`)).blob());
    const small = new OffscreenCanvas(64, 36).getContext("2d");
    small.drawImage(image, image.width / 2, 0, image.width / 2, image.height, 0, 0, 64, 36);
    const { data } = small.getImageData(0, 0, 64, 36);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
    return sum / (data.length / 4);
  }, picture);
}

async function poster() {
  const { browser, page, problems } = await open({ query: "poster=slow", ready: false });
  try {
    for (const [zone, local, wanted] of CASES) {
      const visitor = await browser.newContext({ timezoneId: zone, viewport: { width, height } });
      const tab = await visitor.newPage();
      await tab.addInitScript(fakeClock, local);
      await tab.route(/google-analytics|googletagmanager|analytics\.google|doubleclick/, (route) => route.abort());
      await tab.goto(page.url(), { waitUntil: "commit" });
      const picture = tab.locator("[data-poster] img");
      await picture.waitFor({ timeout: 20_000 });
      const [mode, src] = [await modeOf(tab), await picture.getAttribute("src")];
      check(`${local} in ${zone} is ${wanted}`, mode === wanted && src.includes(`still-${wanted}`), `${mode}, ${src}`);
      if (local === BEFORE_DUSK) {
        await setClock(tab, AFTER_DUSK);
        const dark = await tab.waitForSelector('[data-poster] img[src*="still-night"]', { timeout: 25_000 }).then(() => true, () => false);
        check("a poster that stays open gets dark at dusk", dark);
      }
      await visitor.close();
    }
    quiet(problems);
  } finally {
    await browser.close();
  }
}

function watchLight() {
  window.lights = [];
  const look = () => {
    const root = document.querySelector("[data-mode]");
    const light = `${root?.dataset.mode} ${window.officeWorld?.state.levels.night.value}`;
    if (root && window.lights.at(-1) !== light) window.lights.push(light);
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

async function first() {
  const means = {};
  for (const [mode, clock] of [["day", "2026-12-21T12:00"], ["night", "2026-12-21T00:00"]]) {
    const maps = [];
    const { browser, page, problems, readyMs } = await open({
      clock,
      before: async (page) => {
        await page.addInitScript(watchLight);
        page.on("request", (r) => maps.push(...(r.url().match(/\/lm\/\w+/g) ?? [])));
      },
    });
    try {
      const small = maps.filter((map) => map.endsWith("_lo"));
      const other = mode === "day" ? "night" : "day";
      check(`the ${mode} loads its own small light maps first`, small.some((map) => map.includes(`_${mode}_`)) && !small.some((map) => map.includes(`_${other}_`)), `${small.length} maps, ready after ${(readyMs / 1000).toFixed(1)} s`);
      await page.waitForTimeout(1600);
      await shot(page, `start-${mode}`);
      const begun = await lightOf(page);
      const later = await page.waitForSelector('[data-later-light="here"]', { timeout: 60_000 }).then(() => true, () => false);
      check(`the light of the ${other} arrives behind the start screen`, later);
      await page.waitForTimeout(1000);
      const settled = await lightOf(page);
      const lights = await page.evaluate(() => window.lights);
      const only = `${mode} ${mode === "night" ? 1 : 0}`;
      check(`the ${mode} is there from the first picture on`, lights.every((light) => light === only || light === `${mode} undefined`), lights.join(", "));
      check(`and the start screen keeps its light`, Math.abs(begun - settled) < 4, `${begun.toFixed(1)}, then ${settled.toFixed(1)} of 255`);
      means[mode] = settled;
      quiet(problems);
    } finally {
      await browser.close();
    }
  }
  check("the day is lighter than the night", means.day > means.night + 20, `${means.day?.toFixed(1)} and ${means.night?.toFixed(1)}`);
}

async function dusk() {
  const { browser, page, problems } = await open({ clock: BEFORE_DUSK });
  try {
    await enter(page);
    await wholeWorld(page);
    check("a minute before dusk it is day", (await modeOf(page)) === "day");
    await setClock(page, AFTER_DUSK);
    check("an open page gets dark at dusk", await turnsTo(page, "night"));
    await shot(page, "after-dusk");
    await setClock(page, NEXT_NOON);
    check("and light again at dawn", await turnsTo(page, "day"));
    await page.evaluate(() => document.exitPointerLock());
    await page.getByRole("button", { name: /^Night/ }).click();
    check("the button brings the night at noon", await turnsTo(page, "night"));
    await setClock(page, "2026-12-22T16:50");
    await page.waitForTimeout(16_000);
    await setClock(page, "2026-12-23T12:00");
    await page.waitForTimeout(16_000);
    check("and the visitor's night holds through dusk and dawn", (await modeOf(page)) === "night");
    const kept = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
    check("the browser keeps nothing about it", !kept.some((key) => /light|night|day|mode/.test(key)), kept.join(", "));
    quiet(problems);
  } finally {
    await browser.close();
  }
}

async function hands() {
  const seconds = Array.from({ length: 120 }, (_, s) => `2026-12-21T16:${50 + Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
  const dusk = seconds.findIndex((local) => modeAt(new Date(local)) === "night");
  const { browser, page, problems } = await open({ clock: "2026-12-21T12:00" });
  try {
    await enter(page);
    await wholeWorld(page);
    await setClock(page, seconds[dusk - 4]);
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      const hand = window.officeWorld.context.scene.getObjectByName("DYN_clock_minute");
      window.wrong = 0;
      const look = () => {
        const now = new Date();
        const off = now.getMinutes() / 60 + now.getSeconds() / 3600 + hand.rotation.z / (2 * Math.PI);
        window.wrong = Math.max(window.wrong, Math.abs(off - Math.round(off)));
        requestAnimationFrame(look);
      };
      look();
    });
    const dark = await turnsTo(page, "night");
    await page.waitForTimeout(16_000);
    const wrong = await page.evaluate(() => window.wrong);
    check("the clock on the wall shows the real time all through dusk", dark && wrong < 0.01, `dusk at ${seconds[dusk]}, the minute hand is off by ${(wrong * 60).toFixed(2)} minutes at most`);
    quiet(problems);
  } finally {
    await browser.close();
  }
}

async function office() {
  const { browser, page } = await open({ query: "poster=slow", ready: false });
  try {
    const visitor = await browser.newContext({ viewport: { width, height }, ...context });
    const tab = await visitor.newPage();
    const lines = [];
    tab.on("pageerror", (e) => lines.push(e.stack));
    await tab.addInitScript(fakeClock, "2026-12-21T12:00");
    await tab.route(/google-analytics|googletagmanager|analytics\.google|doubleclick/, (route) => route.abort());
    await tab.goto(`${new URL(page.url()).origin}/office`);
    await tab.waitForSelector("canvas", { timeout: 30_000 });
    const root = tab.locator("div[data-mode]").first();
    const becomes = async (mode) => {
      const until = Date.now() + 20_000;
      while (Date.now() < until && (await root.getAttribute("data-mode")) !== mode) await tab.waitForTimeout(250);
      return (await root.getAttribute("data-mode")) === mode;
    };
    check("/office shows day at noon", await becomes("day"));
    await setClock(tab, AFTER_DUSK);
    check("/office gets dark at dusk", await becomes("night"));
    await tab.waitForTimeout(3000);
    if (opt.shots) await tab.screenshot({ path: path.join(opt.shots, `office-after-dusk-${width}x${height}.png`) });
    await tab.getByRole("button", { name: "Night", exact: true }).click();
    await setClock(tab, NEXT_NOON);
    await tab.waitForTimeout(16_000);
    check("and keeps the visitor's choice", (await root.getAttribute("data-mode")) === "night");
    quiet(lines);
  } finally {
    await browser.close();
  }
}

async function dragon() {
  const { browser, page, problems } = await open({ clock: BEFORE_DUSK });
  const flies = async (duringFlight) => {
    const came = await turnsTo(page, "night");
    await page.waitForFunction(() => window.officeWorld.features.get("dragon").flying, null, { timeout: 20_000 });
    await duringFlight();
    await page.evaluate(() => (window.officeWorld.features.get("dragon").rate = 12));
    await page.waitForFunction(() => !window.officeWorld.features.get("dragon").flying, null, { timeout: 60_000 });
    await page.evaluate(() => (window.officeWorld.features.get("dragon").rate = 1));
    return came;
  };
  try {
    await enter(page);
    await wholeWorld(page);
    await page.waitForFunction(() => window.officeWorld.features.has("dragon"), null, { timeout: 30_000 });
    await page.evaluate(() => window.officeWorld.state.signals.emit("found", { stars: 1, total: 7 }));
    check("the dragon brings the night by day", await flies(async () => undefined));
    check("and gives the day back", await turnsTo(page, "day"));
    await page.evaluate(() => window.officeWorld.state.signals.emit("used", "dragonball"));
    await flies(async () => {
      await setClock(page, AFTER_DUSK);
      await page.waitForTimeout(16_000);
    });
    await page.waitForTimeout(2500);
    check("after a dusk behind the dragon the night stays", (await modeOf(page)) === "night");
    await page.evaluate(() => window.officeWorld.state.signals.emit("used", "dragonball"));
    let during = "";
    await flies(async () => {
      await setClock(page, NEXT_NOON);
      await page.waitForTimeout(16_000);
      during = await modeOf(page);
    });
    check("a dawn behind the dragon leaves it its night", during === "night", during);
    check("and brings the day when it has gone", await turnsTo(page, "day"));
    quiet(problems);
  } finally {
    await browser.close();
  }
}

async function buttons() {
  const { browser, page, problems } = await open({ clock: NEXT_NOON });
  try {
    await enter(page);
    await wholeWorld(page);
    await page.waitForFunction(() => ["use", "party", "sound"].every((name) => window.officeWorld.features.has(name)), null, { timeout: 30_000 });
    const press = (locator) => (phone ? locator.tap() : locator.click());
    const climbs = async () => {
      const read = () => page.evaluate(() => ({ y: window.officeWorld.state.drone.position.y, held: document.activeElement?.textContent ?? "", mode: document.querySelector("[data-mode]").dataset.mode }));
      const before = await read();
      await page.keyboard.press("Space", { delay: 350 });
      await page.waitForTimeout(200);
      const after = await read();
      return { ok: after.y > before.y + 0.03 && after.mode === before.mode, detail: `${before.y.toFixed(2)} to ${after.y.toFixed(2)} m, ${before.mode} to ${after.mode}` };
    };
    const start = async () => {
      await page.evaluate(() => (document.exitPointerLock(), window.officeWorld.reset()));
      await page.waitForTimeout(300);
    };
    const names = { "the light": /^(Night|Day)/, "the sound": /^Sound/, ...(phone ? { "the headlight": /^Turn the headlight/ } : {}) };
    for (const [what, name] of Object.entries(names)) {
      await start();
      await press(page.getByRole("button", { name }));
      await page.waitForTimeout(300);
      const { ok, detail } = await climbs();
      check(`Space climbs after a ${phone ? "tap" : "click"} on ${what}`, ok, detail);
    }
    const bar = page.getByRole("navigation", { name: "Places in the studio" });
    const how = phone ? "tap" : "click";
    await start();
    await press(bar.getByRole("button", { name: "Clients" }));
    await page.waitForTimeout(3500);
    const listed = await bar.getAttribute("data-open");
    const place = await climbs();
    check(`Space climbs after a ${how} on a place, and its list came`, place.ok && listed === "true", `${place.detail}, open ${listed}`);
    const inFlight = await bar.getAttribute("data-open");
    check(`the list ${phone ? "stays open" : "closes"} in flight`, inFlight === String(phone), `open ${inFlight}`);
    await start();
    if ((await bar.getAttribute("data-open")) !== "true") await press(bar.getByRole("button", { name: "Clients" }));
    await page.waitForTimeout(3500);
    await press(bar.getByRole("list", { name: /^At / }).getByRole("button").first());
    const panel = page.getByRole("dialog");
    await panel.waitFor({ timeout: 15_000 });
    await page.waitForTimeout(500);
    await press(panel.getByRole("button", { name: "Close" }));
    await panel.waitFor({ state: "detached", timeout: 10_000 });
    await page.waitForTimeout(1500);
    const closed = await climbs();
    check(`Space climbs after a ${how} on a thing in the list and on Close`, closed.ok && (await panel.count()) === 0, closed.detail);
    if (!phone) {
      await start();
      await page.evaluate(() => {
        window.uses = 0;
        window.officeWorld.state.signals.on("used", () => window.uses++);
        window.officeWorld.state.signals.emit("askUse", "wall_clock");
      });
      const label = page.locator('[class*="spot"][data-shown="true"] button').filter({ hasText: "Wall clock" });
      await label.waitFor({ timeout: 15_000 });
      await page.waitForTimeout(1200);
      const uses = await page.evaluate(() => window.uses);
      await label.click();
      await page.waitForTimeout(400);
      const { ok, detail } = await climbs();
      const used = (await page.evaluate(() => window.uses)) - uses;
      check("Space climbs after a click on the label of a thing", ok && used === 1, `${detail}, ${used} uses`);
      await page.locator("body").press("Tab");
      const button = page.getByRole("button", { name: /^Night|^Day/ });
      await button.focus();
      const mode = await modeOf(page);
      await page.keyboard.press("Space");
      await page.waitForTimeout(300);
      const kept = await page.evaluate(() => document.activeElement?.textContent ?? "");
      check("with the keyboard Space still works the button, and the focus stays on it", (await modeOf(page)) !== mode && /^(Night|Day)/.test(kept), kept);
    }
    quiet(problems);
  } finally {
    await browser.close();
  }
}

const PARTS = { poster, first, dusk, hands, dragon, buttons, office };
for (const part of opt.part.split(",")) await PARTS[part]();
console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
