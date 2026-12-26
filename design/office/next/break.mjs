// What a visitor meets when something goes wrong: a bad line, a lost graphics device, a thing that throws.
//
//   node design/office/next/break.mjs [--backend webgpu|webgl2] [--only lost,leave]
// It needs the test server (dev.mjs), which lets it take the page away. open-world.mjs says how to find Playwright.

import { parseArgs } from "node:util";
import { openWorld, wholeWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    only: { type: "string" },
  },
});

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const enter = (page) => page.getByRole("button", { name: "Enter" }).click();
const dayOpens = (page, timeout) =>
  page
    .waitForSelector('[data-day="here"]', { timeout })
    .then(() => true, () => false);
const posterOf = (page, timeout = 8000) =>
  page.waitForSelector("[data-poster]", { timeout }).then(
    async (e) => ({ reason: await e.getAttribute("data-poster"), again: await page.getByRole("button", { name: /again/i }).count() }),
    () => ({ reason: "none", again: 0 }),
  );

const modeOf = (page) => page.locator("[data-mode]").getAttribute("data-mode");
const turnsTo = (page, mode) => page.waitForSelector(`[data-mode="${mode}"]`, { timeout: 20_000 }).then(() => true, () => false);
const says = (page, text, timeout = 2000) =>
  page.locator("p[aria-hidden=true]").filter({ hasText: text }).waitFor({ timeout }).then(() => true, () => false);
const lightButton = (page) => page.getByRole("button", { name: /^(Day|Night)/ });
/** Enters while every light map of the day is held back; `letGo` sends them, or drops them. */
async function enterEarly(open, context = {}) {
  let letGo;
  const decided = new Promise((resolve) => (letGo = resolve));
  const { page } = await open({
    context,
    before: (page) =>
      page.route(/_day\.ktx2/, async (route) => {
        await ((await decided) ? route.continue() : route.abort()).catch(() => undefined);
      }),
  });
  await page.evaluate(() => (Element.prototype.requestPointerLock = () => undefined));
  await enter(page);
  await page.waitForTimeout(700);
  return { page, letGo };
}

/** The listeners of the world's code on the window and the document. */
async function listeners(page) {
  const cdp = await page.context().newCDPSession(page);
  const urls = new Map();
  cdp.on("Debugger.scriptParsed", ({ scriptId, url }) => urls.set(scriptId, url));
  await cdp.send("Debugger.enable");
  const found = [];
  for (const expression of ["window", "document"]) {
    const { result } = await cdp.send("Runtime.evaluate", { expression });
    const { listeners } = await cdp.send("DOMDebugger.getEventListeners", { objectId: result.objectId });
    for (const { type, scriptId } of listeners) if (/OfficeWorld/.test(urls.get(scriptId))) found.push(`the ${expression} still has a listener for "${type}"`);
  }
  await cdp.detach();
  return found;
}

/** Leaves the page as a click on a link does, and says what of the world is still there after that. */
async function leavePage(page, problems, seconds) {
  const canvas = await page.$("canvas");
  problems.length = 0;
  await page.evaluate(() => window.officePage.leave());
  await page.waitForTimeout(seconds * 1000);
  const left = [...problems];
  if (page.workers().length > 0) left.push(`${page.workers().length} workers still run`);
  left.push(...(await listeners(page)));
  if (opt.backend === "webgl2" && !(await canvas.evaluate((c) => c.getContext("webgl2").isContextLost()))) left.push("the graphics context is still there");
  // The handle would hold the canvas, and with it the whole world.
  await canvas.dispose();
  return left;
}

/** Megabytes that the page's code still holds. */
async function heldMemory(page) {
  const cdp = await page.context().newCDPSession(page);
  // One pass lets go of what the next one takes, and the browser counts it a moment later.
  let held = Infinity;
  for (let same = 0, passes = 0; same < 3 && passes < 20; passes++) {
    await cdp.send("HeapProfiler.collectGarbage");
    await page.waitForTimeout(300);
    const { usedSize, backingStorageSize = 0 } = await cdp.send("Runtime.getHeapUsage");
    const now = (usedSize + backingStorageSize) / 1e6;
    same = held - now < 1 ? same + 1 : 0;
    held = Math.min(held, now);
  }
  await cdp.detach();
  return held;
}

/** Blocks the file with the code of one feature, `times` times. */
const withoutCode = (feature, times = Infinity) => async (page) => {
  let asked = 0;
  await page.route(new RegExp(`OfficeWorld_${feature}_index[^/]*\\.js`), (route) => (asked++ < times ? route.abort() : route.continue()));
};

const CASES = {
  /** The visitor goes to another page when every file is here and the shaders still compile. */
  leaveCompiling: async (open) => {
    // The shaders begin together with the light maps, which come late here.
    const { page, problems } = await open({ ready: false, lateLight: 6000 });
    await page.waitForRequest(/_lo\.ktx2/);
    await page.waitForTimeout(500);
    const left = await leavePage(page, problems, 5);
    check("leaving while the shaders compile leaves nothing behind", left.length === 0, left.join(" | "));
  },
  /** The visitor goes to another page while the city, the parts and the clouds still come. */
  leaveFlying: async (open) => {
    for (const seconds of [0.3, 3]) {
      const { page, problems } = await open({});
      await enter(page);
      await page.waitForTimeout(seconds * 1000);
      const left = await leavePage(page, problems, 5);
      check(`leaving ${seconds} s after Enter leaves nothing behind`, left.length === 0, left.join(" | "));
    }
  },
  /** The visitor comes back again and again, without a new load of the page. */
  leaveAgain: async (open) => {
    const { page, problems } = await open({});
    const held = [];
    for (let visit = 1; visit <= 3; visit++) {
      if (visit > 1) {
        await page.evaluate(() => window.officePage.visit());
        await page.waitForSelector('[data-ready="true"]', { timeout: 60_000 });
      }
      await enter(page);
      await page.waitForFunction(() => window.officeWorld.features.has("show"), null, { timeout: 40_000 });
      const left = await leavePage(page, problems, 2);
      check(`visit ${visit} leaves nothing behind`, left.length === 0, left.join(" | "));
      held.push(await heldMemory(page));
    }
    check("and no visit adds to the memory", held[2] - held[1] < 12, held.map((mb) => `${mb.toFixed(0)} MB`).join(", "));
  },
  /** The code of a feature drops two times, or never comes. */
  use: async (open) => {
    const { page } = await open({ before: withoutCode("use", 2) });
    await enter(page);
    const came = await page.waitForFunction(() => window.officeWorld.features.has("use"), null, { timeout: 15_000 }).then(() => true, () => false);
    check("a feature whose code drops two times still arrives", came);
    const other = await open({ before: withoutCode("use") });
    await enter(other.page);
    check("a feature that never comes says so", await says(other.page, /did not load/, 12_000));
    await other.page.waitForFunction(() => window.officeWorld.features.has("hunt"), null, { timeout: 15_000 });
    check("and the others are there", (await posterOf(other.page, 100)).reason === "none");
  },
  /** The decoder of the light maps drops two times. */
  decoder: async (open) => {
    const drops = {};
    const { page } = await open({
      before: (page) =>
        page.route(/basis_transcoder/, (route) => {
          const url = route.request().url();
          drops[url] = (drops[url] ?? 0) + 1;
          return drops[url] < 3 ? route.abort() : route.continue();
        }),
    }).catch(() => ({}));
    check("the world starts when the light maps' decoder drops two times", page !== undefined);
  },
  /** The shaders of two buildings outside do not compile. The third, the court, is on its way before a test can reach it. */
  buildings: async (open) => {
    const { page, problems } = await open({
      before: (page) =>
        page.addInitScript(() => {
          // The page keeps the world here at the moment it is ready, before the buildings compile.
          let world;
          Object.defineProperty(window, "officeWorld", {
            get: () => world,
            set: (made) => {
              world = made;
              window.solidsAtFirst = made.context.solids.forDrone.length;
              const { pipeline } = made.has;
              const prepare = pipeline.prepare.bind(pipeline);
              pipeline.prepare = (root) => (/House|Motel/.test(root.name) ? Promise.reject(new Error(`a test: ${root.name}`)) : prepare(root));
            },
          });
        }),
    });
    await enter(page);
    const missing = () => problems.map((p) => /the motel is missing|our house did not get up/.exec(p)?.[0]).filter(Boolean);
    for (let i = 0; i < 60 && missing().length < 2; i++) await page.waitForTimeout(500);
    check("buildings that do not compile say that they are missing", missing().length === 2, missing().join(", "));
    await wholeWorld(page);
    const now = await page.evaluate(() => ({
      outside: window.officeWorld.features.has("outside"),
      // The back wall, the balcony and the bonsai bring one each. The court has one from the start.
      walls: window.officeWorld.context.solids.forDrone.length - window.solidsAtFirst - 3,
    }));
    check("the city stays, and nothing invisible stops the drone", now.outside && now.walls === 0 && (await posterOf(page, 100)).reason === "none", `${now.walls} walls`);
  },
  /** The visitor goes to another page while the world still loads. */
  leave: async (open) => {
    const asked = [];
    const { page, problems } = await open({
      ready: false,
      before: async (page) => {
        page.on("request", (r) => /\/models\//.test(r.url()) && asked.push(r.url()));
        await page.route(/world\.glb/, async (route) => {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          await route.continue().catch(() => undefined);
        });
      },
    });
    await page.waitForRequest(/world\.glb/);
    await page.waitForTimeout(400);
    const before = asked.length;
    const stopped = page.waitForEvent("requestfailed", { predicate: (r) => /world\.glb/.test(r.url()), timeout: 1000 }).then(() => true, () => false);
    await page.evaluate(() => window.officePage.leave());
    check("leaving while it loads stops the downloads", await stopped);
    await page.waitForTimeout(6000);
    check("leaving while it loads begins no new ones", asked.length === before, `${asked.length - before} more`);
    check("leaving while it loads is quiet", problems.length === 0, problems.join(" | "));
  },
  /** The line drops two times, then holds. */
  retry: async (open) => {
    let drops = 0;
    const { page } = await open({
      before: (page) => page.route(/world\.glb|room_day\.ktx2/, (route) => (drops++ % 3 < 2 ? route.abort() : route.continue())),
    }).catch(() => ({}));
    check("a file that drops two times still arrives", page !== undefined);
    if (!page) return;
    await enter(page);
    check("and so does the daylight", await dayOpens(page, 20_000));
  },
  /** The world's own file never comes. */
  offline: async (open) => {
    const { page } = await open({ ready: false, before: (page) => page.route(/world\.glb/, (route) => route.abort()) });
    const poster = await posterOf(page, 20_000);
    check("without the world's file the page says that it did not load", poster.reason === "load" && poster.again === 1, poster.reason);
  },
  /** The code of the world never comes. */
  code: async (open) => {
    const { page } = await open({
      ready: false,
      before: (page) => page.route(/\.js(\?|$)/, (route) => (/main/.test(route.request().url()) ? route.continue() : route.abort())),
    });
    const poster = await posterOf(page);
    check("without its code the page says that it did not load", poster.reason === "load" && poster.again === 1, poster.reason);
  },
  /** The pictures on the monitor never come. */
  pictures: async (open) => {
    const { page } = await open({ before: (page) => page.route(/screen-(day|night)\.webp/, (route) => route.abort()) }).catch(() => ({}));
    check("the world starts without the monitor's pictures", page !== undefined);
  },
  /** One light map of a part that streams in never comes. */
  day: async (open) => {
    const { page } = await open({ before: (page) => page.route(/balcony_day\.ktx2/, (route) => route.abort()) });
    await enter(page);
    check("the day comes without the balcony's light map", await dayOpens(page, 25_000));
  },
  /** The visitor asks for the day before it has loaded. */
  late: async (open) => {
    const { page, letGo } = await enterEarly(open);
    await page.keyboard.press("n");
    check("N before the day is here says that it is on its way", await says(page, /on its way/));
    check("and leaves the night for now", (await modeOf(page)) === "night");
    letGo(true);
    check("the day comes by itself after one press of N", await turnsTo(page, "day"));
  },
  lateTwice: async (open) => {
    const { page, letGo } = await enterEarly(open);
    await page.keyboard.press("n");
    await page.keyboard.press("n");
    check("a second press says that the light stays at night", await says(page, /stays at night/));
    letGo(true);
    await dayOpens(page, 20_000);
    await page.waitForTimeout(1500);
    check("and the night stays when the day is here", (await modeOf(page)) === "night");
    await page.keyboard.press("n");
    check("the next press turns to the day", await turnsTo(page, "day"));
  },
  lateClick: async (open) => {
    const { page, letGo } = await enterEarly(open);
    await lightButton(page).click({ timeout: 3000 }).catch(() => undefined);
    letGo(true);
    check("the day comes after a click on its button", await turnsTo(page, "day"));
  },
  lateTap: async (open) => {
    const { page, letGo } = await enterEarly(open, { hasTouch: true, isMobile: true });
    await lightButton(page).tap({ timeout: 3000 }).catch(() => undefined);
    check("a tap on the button says that the day is on its way", await says(page, /on its way/));
    letGo(true);
    check("the day comes after a tap", await turnsTo(page, "day"));
  },
  lateClock: async (open) => {
    const { page, letGo } = await enterEarly(open);
    await page.waitForFunction(() => window.officeWorld.features.has("play"), null, { timeout: 15_000 });
    await page.evaluate(() => window.officeWorld.state.signals.emit("askUse", "wall_clock"));
    check("the clock on the wall asks for the day in the same way", await says(page, /on its way/));
    await page.keyboard.press("n");
    await page.waitForTimeout(1200);
    letGo(true);
    await dayOpens(page, 20_000);
    await page.waitForTimeout(1500);
    check("and N takes that wish back", (await modeOf(page)) === "night");
  },
  lateNever: async (open) => {
    const { page, letGo } = await enterEarly(open);
    await page.keyboard.press("n");
    letGo(false);
    await page.waitForSelector('[data-day="lost"]', { timeout: 25_000 }).catch(() => undefined);
    check("a day that never comes says so", await says(page, /did not load/));
    check("and the light stays at night", (await modeOf(page)) === "night");
  },
  lost: async (open) => {
    const { page } = await open({});
    await enter(page);
    await page.waitForTimeout(800);
    await page.evaluate((webgl) => {
      if (webgl) document.querySelector("canvas").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext();
      else window.officeWorld.context.renderer.onDeviceLost({ api: "WebGPU", message: "a test", reason: null });
    }, opt.backend === "webgl2");
    const poster = await posterOf(page);
    check("a lost graphics device gives the poster", poster.reason === "stopped" && poster.again === 1, poster.reason);
  },
  /** The picture itself cannot be drawn any more. */
  frame: async (open) => {
    const { page } = await open({});
    await enter(page);
    await page.evaluate(() => {
      window.officeWorld.has.pipeline.render = () => {
        throw new Error("a test");
      };
    });
    const poster = await posterOf(page);
    check("a frame that throws gives the poster", poster.reason === "stopped", poster.reason);
  },
  /** One feature, and one thing on the shelf, break. The rest goes on. */
  feature: async (open) => {
    const { page } = await open({});
    await enter(page);
    await page.waitForFunction(() => ["play", "hunt", "use"].every((f) => window.officeWorld.features.has(f)), null, { timeout: 15_000 });
    await page.evaluate(() => {
      const { features, has } = window.officeWorld;
      features.get("hunt").update = () => {
        throw new Error("a test");
      };
      window.drawn = 0;
      const { render } = has.pipeline;
      has.pipeline.render = function () {
        window.drawn++;
        render.call(this);
      };
    });
    await page.waitForTimeout(800);
    check("a feature that throws leaves the flight alone", (await page.evaluate(() => window.drawn)) > 10 && (await posterOf(page, 100)).reason === "none");

    await page.evaluate(() => {
      const { signals } = window.officeWorld.state;
      signals.on("goal", () => {
        throw new Error("a test");
      });
      window.drawn = 0;
      window.officeWorld.state.ball.resting = false;
      window.officeWorld.state.ball.position.set(2.68, 0.11, -0.2);
    });
    await page.waitForFunction(() => window.officeWorld.state.goals > 0, null, { timeout: 5000 }).catch(() => undefined);
    await page.waitForTimeout(500);
    const goal = await page.evaluate(() => [window.officeWorld.state.goals, window.drawn]);
    check("a listener that throws leaves the flight alone", goal[0] === 1 && goal[1] > 10 && (await posterOf(page, 100)).reason === "none", goal.join(", "));

    // The die asks for its numbers in a use; without them the use throws.
    const platter = () => page.evaluate(() => window.officeWorld.context.scene.getObjectByName("PlatterMark").matrixWorld.elements.join());
    await page.evaluate(() => {
      const real = Math.random;
      Math.random = () => {
        if (new Error().stack.includes("throwDie")) throw new Error("a test");
        return real();
      };
      window.officeWorld.state.signals.emit("askUse", "die");
    });
    await page.waitForTimeout(3500);
    await page.evaluate(() => window.officeWorld.state.signals.emit("askUse", "deck"));
    await page.waitForTimeout(3500);
    const turned = await platter();
    await page.waitForTimeout(200);
    check("a thing on the shelf that throws leaves the deck alone", (await platter()) !== turned);
  },
  /** The browser gives neither the mouse nor sound. */
  refused: async (open) => {
    const { page } = await open({
      before: (page) =>
        page.addInitScript(() => {
          Element.prototype.requestPointerLock = () => {
            throw new Error("a test");
          };
          window.AudioContext = class {
            constructor() {
              throw new Error("a test");
            }
          };
        }),
    });
    await enter(page);
    await page.waitForTimeout(500);
    check("Enter works without the mouse and without sound", (await page.getByRole("button", { name: "Enter" }).count()) === 0);
  },
  /** The keyboard's focus after a panel. */
  focus: async (open) => {
    const { page } = await open({});
    await page.evaluate(() => (Element.prototype.requestPointerLock = () => undefined));
    await enter(page);
    await page.waitForFunction(() => window.officeWorld.features.has("use"), null, { timeout: 15_000 });
    const chosen = () => page.evaluate(() => document.activeElement?.closest("nav button")?.textContent ?? "none");
    const read = async () => {
      await page.evaluate(() => {
        window.panel = null;
        window.officeWorld.state.signals.on("panel", (id) => (window.panel = id));
      });
      const bar = page.getByRole("navigation", { name: "Places in the studio" });
      if ((await bar.getByRole("list", { name: /^At / }).count()) === 0) {
        await bar.getByRole("button", { name: "Contact" }).focus();
        await page.keyboard.press("Enter");
      }
      const first = bar.getByRole("list", { name: /^At / }).getByRole("button").first();
      await first.focus();
      await page.keyboard.press("Enter");
      await page.getByRole("dialog").waitFor({ timeout: 10_000 });
    };
    await read();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    check("Escape gives the focus back to the button", (await chosen()) !== "none", await chosen());
    // A flight by hand just before and at once after, so the page never sees the visitor rest.
    await page.keyboard.press("w", { delay: 200 });
    await read();
    await page.keyboard.down("w");
    await page.waitForTimeout(500);
    await page.keyboard.up("w");
    check("flying away keeps the focus off the button", (await page.evaluate(() => window.panel)) === null && (await chosen()) === "none", await chosen());
  },
};

const names = opt.only ? opt.only.split(",") : Object.keys(CASES);
for (const name of names) {
  const opened = [];
  const open = async (options) => {
    const world = await openWorld({ base: opt.base, backend: opt.backend, viewport: { width: 1100, height: 700 }, ...options });
    opened.push(world.browser);
    return world;
  };
  try {
    await CASES[name](open);
  } catch (error) {
    check(name, false, String(error).split("\n")[0]);
  }
  for (const browser of opened) await browser.close();
}
console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
