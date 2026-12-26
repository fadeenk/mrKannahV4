// The lines that the page writes over the view: that nothing covers them, and that an empty place says so.
//
//   node design/office/next/words.mjs layout|stops|corner|welcome|said|empty [--base http://localhost:3120] [--backend webgpu|webgl2]
//     [--touch] [--shots <folder>]
// layout: every line at many window sizes, with nothing open, with the list of a place and with a panel. No line may
//   touch a panel, the bar, its list or a button, or leave the window. The fifth goal brings a line and the big word
//   "Goal" in one moment: they stand clear of each other.
// stops: at each stop with its own list open and with a list twice as long: one line, two lines with the keys,
//   and the label of the thing in reach. At the last one also the keys without a list.
// corner: the buttons at the top right by night and by day. None may touch another one, the link home, the Credits
//   link or, for fingers, the label with its arrows. In both checks they stand there with goals, balls and the boost.
// welcome: in a low window every part of the words before Enter can be reached, and none lies under the buttons.
// said: a screen reader hears the first goal and the same words twice, and the key hints come beside a line.
// empty: a visitor who presses 6 or 8 right after Enter. The word is there at once and stays until the part shows, no
//   label comes before its object, and a part that does not load says so.
// open-world.mjs says how to point it at Playwright. Exits 1 when a check fails or the console has a problem.

import { mkdirSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    touch: { type: "boolean", default: false },
    shots: { type: "string" },
  },
});
if (opt.shots) mkdirSync(opt.shots, { recursive: true });
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const { base, backend } = opt;

const pressEnter = (page) => {
  const enter = page.getByRole("button", { name: "Enter" });
  return opt.touch ? enter.tap() : enter.click();
};
const enterWorld = async (page) => {
  await pressEnter(page);
  await page.waitForFunction(() => ["show", "use", "landing"].every((name) => window.officeWorld.state.features.includes(name)));
};
/** Goals and all the balls, with a count that does not call the dragon. */
const fill = (page) =>
  page.evaluate(() => {
    const { signals } = window.officeWorld.context;
    signals.emit("goal", 12);
    for (let stars = 1; stars <= 7; stars++) signals.emit("found", { stars, total: 1 });
  });
/** It ends by itself, so it starts again before each look. */
const boost = (page) => page.evaluate(() => window.officeWorld.features.get("landing").boost.take(1));

/** Until the page stands still: a window that has just changed its size takes some frames. */
const still = (page) =>
  page.evaluate(async () => {
    const where = () => [innerWidth, innerHeight, ...[...document.querySelectorAll('[class*="notice"], [role="dialog"], nav ul')].flatMap((e) => Object.values(e.getBoundingClientRect().toJSON()))].join();
    for (let last = "", same = 0, n = 0; same < 4 && n < 60; n++) {
      await new Promise(requestAnimationFrame);
      const now = where();
      same = now === last ? same + 1 : 0;
      last = now;
    }
  });
/** What a line lies on: the line of news with all these words in sight, or else the first of these that shows. */
const meets = (page, { words = [], of = '[class*="notice"]' }) =>
  page.evaluate(
    ([words, of]) => {
      const label = '[class*="spot"][data-shown="true"]';
      const line = [...document.querySelectorAll(of)].find((e) => e.offsetHeight > 0 && words.every((w) => e.innerText.includes(w)));
      if (!line) return "nothing, because it is not there";
      const a = line.getBoundingClientRect();
      const hits = [];
      if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) hits.push("the edge of the window");
      if (line.scrollWidth > line.clientWidth + 1) hits.push("its own edge");
      for (const [name, selector] of Object.entries({
        panel: '[role="dialog"]',
        bar: 'nav[aria-label="Places in the studio"] > ul',
        list: 'nav[aria-label="Places in the studio"] ul ul',
        buttons: '[class*="corner"] > *, header a, [class*="credits"]',
        "touch buttons": '[data-touch="true"] button, [class*="stick"]',
        label: `${label} > *`,
        "the word Goal": '[class*="goal"]',
      }))
        for (const e of document.querySelectorAll(selector)) {
          const b = e.getBoundingClientRect();
          const style = getComputedStyle(e);
          if (b.width < 2 || style.visibility === "hidden" || style.opacity === "0" || line.contains(e)) continue;
          if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
            hits.push(`${name} by ${Math.round(Math.min(a.bottom - b.top, b.bottom - a.top))} px`);
        }
      return [...new Set(hits)].join(", ");
    },
    [words, of],
  );

async function corner() {
  const sizes = opt.touch
    ? [[360, 640], [390, 844], [412, 915], [640, 1000], [700, 1000], [768, 1024], [800, 1100], [667, 375], [740, 360], [844, 390]]
    : [[500, 700], [640, 900], [700, 900], [768, 900], [800, 900], [860, 900], [960, 1040], [1000, 760], [1001, 760], [760, 600], [800, 460]];
  const { browser, page, problems } = await openWorld({
    base,
    backend,
    viewport: { width: 1280, height: 720 },
    context: opt.touch ? { hasTouch: true, isMobile: true } : {},
  });
  try {
    await enterWorld(page);
    await page.waitForSelector('[data-day="here"]', { timeout: 40_000 });
    await fill(page);
    // A thing with neighbours, for the arrows.
    await page.evaluate(() => window.officeWorld.context.signals.emit("askPlace", "clients"));
    await page.waitForSelector('[class*="spot"][data-shown="true"]', { timeout: 15_000 });
    for (const night of [true, false]) {
      await page.evaluate((night) => window.officeWorld.context.signals.emit("askNight", night), night);
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await boost(page);
        await page.waitForTimeout(250);
        const hits = await page.evaluate((touch) => {
          const boxes = [];
          const add = (selector, name) => {
            for (const e of document.querySelectorAll(selector)) {
              const b = e.getBoundingClientRect();
              if (b.width > 2) boxes.push([name ?? e.textContent, b]);
            }
          };
          add('[class*="corner"] > *');
          const own = boxes.length;
          add("header a");
          add('[class*="credits"]');
          // For the mouse it stands beside its thing, wherever that is.
          if (touch) add('[class*="spot"][data-shown="true"] > *', "the label or an arrow");
          const hits = own === 5 ? [] : [`${own} buttons and not 5`];
          for (const [n, [name, a]] of boxes.slice(0, own).entries()) {
            if (a.left < 0 || a.right > innerWidth) hits.push(`"${name}" leaves the window`);
            for (const [other, b] of boxes.slice(n + 1))
              if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hits.push(`"${name}" meets "${other}"`);
          }
          return hits;
        }, opt.touch);
        const light = night ? "night" : "day";
        check(`${width} x ${height}, ${light}: the buttons at the top are free`, hits.length === 0, hits.join("; "));
        if (opt.shots) await page.screenshot({ path: path.join(opt.shots, `corner-${width}x${height}-${light}.png`) });
      }
    }
    check("console", problems.length === 0, problems.join(" | "));
  } finally {
    await browser.close();
  }
}

/** The sizes in two halves, each in a browser of its own. */
async function layout() {
  const sizes = opt.touch
    ? [[390, 844], [360, 640], [412, 915], [820, 1180], [844, 390], [667, 375], [640, 360], [915, 412], [1180, 820]]
    : [[1280, 720], [1920, 1080], [1600, 900], [1240, 700], [1240, 520], [1200, 800], [1024, 768], [960, 1040], [900, 640], [800, 600], [720, 560], [680, 500], [700, 900], [600, 800], [1280, 460]];
  const half = Math.ceil(sizes.length / 2);
  await Promise.all([layoutAt(sizes.slice(0, half)), layoutAt(sizes.slice(half))]);
}

async function layoutAt(sizes) {
  const { browser, page, problems } = await openWorld({
    base,
    backend,
    viewport: { width: sizes[0][0], height: sizes[0][1] },
    context: opt.touch ? { hasTouch: true, isMobile: true } : {},
  });
  try {
    await enterWorld(page);
    await fill(page);
    // Lists and panels are in their place at once.
    await page.addStyleTag({ content: "* { animation-duration: 1ms !important; transition-duration: 1ms !important }" });
    const STATES = {
      "nothing open": { panel: null, list: false },
      list: { panel: null, list: true },
      "landing pad": { panel: "landing_pad", list: true },
      books: { panel: "bookshelf", list: false },
    };
    const LINES = {
      gift: "The dragon unlocked",
      empty: "on its way",
      lost: "did not load. Reload",
      "no day": "The daylight did not load",
      refused: "The dragon is out",
    };
    let measured = 0;
    const bad = new Map(sizes.map((size) => [size.join(" x "), []]));
    const gone = async () => {
      await page.evaluate(() => window.officeWorld.context.signals.emit("awaits", null));
      await page.waitForFunction(() => document.querySelector('[class*="notice"]') === null);
    };
    // The longest list, at Books, when nothing there is on its way any more. The big word comes with it.
    await page.evaluate(() => window.officeWorld.context.shown("back"));
    await page.evaluate(() => document.querySelectorAll('nav[aria-label="Places in the studio"] > ul > li > button')[6].click());
    // The line stays for 9 seconds and comes once, so it has to do for every size.
    await page.evaluate(() => window.officeWorld.context.signals.emit("party", true));
    for (const [n, [width, height]] of sizes.entries()) {
      await page.setViewportSize({ width, height });
      await page.evaluate((goals) => window.officeWorld.context.signals.emit("goal", goals), 13 + n);
      await page.waitForSelector('[class*="goal"]');
      await still(page);
      const found = await meets(page, { words: ["You unlocked the soccer skin"] });
      check(`${width} x ${height}: the line of the fifth goal is free`, !found, found && `it meets ${found}`);
      if (opt.shots) await page.screenshot({ path: path.join(opt.shots, `goal-${width}x${height}.png`) });
    }
    await page.evaluate(() => window.officeWorld.context.signals.emit("party", false));
    for (const [line, words] of Object.entries(LINES)) {
      if (line !== "lost") await gone();
      // The dragon gives its present once.
      const [where, states] = line === "gift" ? [[sizes[0]], ["landing pad"]] : [sizes, Object.keys(STATES)];
      for (const [width, height] of where) {
        await page.setViewportSize({ width, height });
        for (const state of states) {
          await boost(page);
          // The keys make a line as high as it can be. They go after some seconds.
          if (!opt.touch && (await page.locator('[class*="keys"]').count()) === 0) await page.keyboard.press("KeyH");
          await page.evaluate(({ panel, list }) => {
            const { signals } = window.officeWorld.context;
            signals.emit("panel", panel);
            const bar = document.querySelector('nav[aria-label="Places in the studio"]');
            if ((bar.dataset.open === "true") !== list) bar.querySelectorAll(":scope > ul > li > button")[6].click();
          }, STATES[state]);
          await page.evaluate((line) => {
            const { signals } = window.officeWorld.context;
            signals.emit("awaits", line === "empty" || line === "lost" ? { place: "onair", lost: line === "lost" } : null);
            if (line === "gift") {
              signals.emit("found", { stars: 1, total: 7 });
              signals.emit("dragon", true);
            }
            if (line === "no day") signals.emit("dayLost");
            if (line === "refused") signals.emit("askShow", true);
          }, line);
          await still(page);
          const found = await meets(page, { words: [words] });
          measured++;
          if (found) bad.get(`${width} x ${height}`).push(`${state}: "${line}" meets ${found}`);
          if (opt.shots && (found || line === "gift"))
            await page.screenshot({ path: path.join(opt.shots, `${width}x${height}-${state}-${line}.png`.replaceAll(" ", "-")) });
        }
      }
    }
    for (const [size, lines] of bad) check(`${size}: no line is covered`, lines.length === 0, lines.join("; "));
    console.log(`${measured} lines measured`);
    check("console", problems.length === 0, problems.join(" | "));
  } finally {
    await browser.close();
  }
}

const LABEL = '[class*="spot"][data-shown="true"]';
/** Each size in a browser of its own, all at once. */
async function stops() {
  const sizes = opt.touch ? [[412, 915], [915, 412]] : [[1280, 720], [1600, 900], [2560, 1300]];
  await Promise.all(sizes.map(stopsAt));
}

async function stopsAt([width, height]) {
  const size = `${width}x${height}`;
  const { browser, page, problems } = await openWorld({
    base,
    backend,
    viewport: { width, height },
    context: opt.touch ? { hasTouch: true, isMobile: true } : {},
  });
  const emit = (...signal) => page.evaluate((signal) => window.officeWorld.context.signals.emit(...signal), signal);
  const rows = () => page.evaluate(() => new Set([...document.querySelectorAll("nav ul ul > li")].map((e) => Math.round(e.getBoundingClientRect().top))).size);
  try {
    await enterWorld(page);
    await page.addStyleTag({ content: "* { animation-duration: 1ms !important; transition-duration: 1ms !important }" });
    await page.evaluate(() => {
      window.officeAt = null;
      window.officeWorld.context.signals.on("arrived", (id) => (window.officeAt = id));
    });
    const bar = page.locator('nav[aria-label="Places in the studio"]');
    const TWO = ["The daylight did not load", "On Air corner did not load", ...(opt.touch ? [] : ["Start again"])];
    const names = await bar.locator(":scope > ul > li > button").evaluateAll((all) => all.map((e) => e.lastChild.textContent));
    for (const [n, name] of names.entries()) {
      await page.evaluate(() => (window.officeAt = null));
      // On a phone the open place stands alone in the row, and a tap on it brings the others back.
      if (opt.touch && n > 0) await bar.locator('li[data-open="true"] > button').tap();
      const button = bar.locator(":scope > ul > li > button").nth(n);
      await (opt.touch ? button.tap() : page.keyboard.press(`Digit${n + 1}`));
      await page.waitForFunction(() => window.officeAt, null, { timeout: 20_000 });
      await page.waitForSelector(LABEL, { timeout: 10_000 }).catch(() => undefined);
      const hits = [];
      const seen = [];
      const look = async (list, line, what) => {
        await still(page);
        for (const [name, one] of [[line, what], ["the label", { of: LABEL }]]) {
          const found = await meets(page, one);
          if (found) hits.push(`${list}: ${name} meets ${found}`);
        }
        if (opt.shots) await page.screenshot({ path: path.join(opt.shots, `stop-${size}-${name}-${list}-${line}.png`.replaceAll(" ", "-")) });
      };
      for (const list of ["its list", "twice the list"]) {
        if (list !== "its list")
          await page.evaluate(() => {
            const list = document.querySelector("nav ul ul");
            for (const thing of [...list.children]) list.append(thing.cloneNode(true));
          });
        await emit("dayLost");
        await look(list, "one line", { words: TWO.slice(0, 1) });
        await emit("awaits", { place: "onair", lost: true });
        if (!opt.touch) await page.keyboard.press("KeyH");
        await look(list, "two lines and the keys", { words: TWO });
        if (!opt.touch) await page.keyboard.press("KeyH");
        await emit("awaits", null);
        seen.push(await rows());
      }
      if (seen.includes(0)) hits.push("a list is not open");
      // Once is enough for the keys alone, which wait for the list and the line to go.
      if (!opt.touch && n === names.length - 1) {
        await page.evaluate(() => document.querySelector('nav li[data-open="true"] > button').click());
        await page.waitForFunction(() => document.querySelector('[class*="notice"]') === null);
        await page.keyboard.press("KeyH");
        await look("no list", "the keys", { of: '[class*="hintBar"]' });
      }
      check(`${size}, ${name}: every line and label is free`, hits.length === 0, hits.length ? hits.join("; ") : `rows: ${seen.join(", ")}`);
    }
    check(`${size}: console`, problems.length === 0, problems.join(" | "));
  } finally {
    await browser.close();
  }
}

async function welcome() {
  const sizes = [[640, 330], [667, 375], [568, 320], [740, 360], [844, 390], [360, 560], [360, 640], [1024, 420], [800, 500], [1280, 540], [1280, 720]];
  const { browser, page, problems } = await openWorld({
    base,
    backend,
    viewport: { width: 1280, height: 720 },
    context: opt.touch ? { hasTouch: true, isMobile: true } : {},
    query: "features=none",
  });
  try {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const hits = await page.evaluate(async () => {
        const words = document.querySelector('[class*="welcome"]');
        const hits = [];
        const enter = words.querySelector("button").getBoundingClientRect();
        if (enter.top < 0 || enter.bottom > innerHeight) hits.push("the button needs a scroll first");
        for (const e of words.querySelectorAll("h2, p:not([role]), li, button")) {
          e.scrollIntoView({ block: "nearest", behavior: "instant" });
          await new Promise(requestAnimationFrame);
          const a = e.getBoundingClientRect();
          const name = `"${e.textContent.slice(0, 20)}"`;
          if (a.top < 0 || a.bottom > innerHeight || a.left < 0 || a.right > innerWidth) hits.push(`${name} is out of reach`);
          for (const o of document.querySelectorAll('header a, [class*="corner"] > *, [class*="credits"]')) {
            const b = o.getBoundingClientRect();
            if (b.width > 2 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hits.push(`${name} lies under "${o.textContent}"`);
          }
        }
        return hits;
      });
      check(`${width} x ${height}: every word before Enter can be reached`, hits.length === 0, hits.join("; "));
      if (opt.shots) await page.screenshot({ path: path.join(opt.shots, `welcome-${width}x${height}.png`) });
    }
    check("console", problems.length === 0, problems.join(" | "));
  } finally {
    await browser.close();
  }
}

async function said() {
  const { browser, page, problems } = await openWorld({ base, backend, viewport: { width: 1280, height: 720 } });
  try {
    await page.evaluate(() => {
      // As a screen reader: what is put into a region that stands in the page already.
      const heard = (window.heard = []);
      new MutationObserver((changes) => {
        for (const { target, addedNodes, type } of changes) {
          const region = (target instanceof Element ? target : target.parentElement)?.closest('[role="status"], [aria-live]');
          if (region && (type === "characterData" || addedNodes.length)) heard.push(region.textContent.trim());
        }
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    // The hints do not wait for the features, which take longer than they stay on a slow start.
    await pressEnter(page);
    const hints = page.locator('[class*="keys"]');
    const line = page.locator('[class*="notice"]');
    const emit = (...signal) => page.evaluate((signal) => window.officeWorld.context.signals.emit(...signal), signal);
    const heard = async (words, act) => {
      await page.evaluate(() => (window.heard.length = 0));
      await act();
      await page.waitForTimeout(150);
      return page.evaluate((words) => window.heard.filter((h) => h.includes(words)).length, words);
    };

    check("the key hints come with Enter", await hints.isVisible());
    const lost = { place: "onair", lost: true };
    await emit("awaits", lost);
    await line.waitFor();
    // Longer than the hints stay.
    await page.waitForTimeout(9400);
    await emit("awaits", null);
    await line.waitFor({ state: "detached" });
    check("the hints that a line had covered come after it", await hints.isVisible().catch(() => false));
    await page.keyboard.press("h");
    check("H takes them away", !(await hints.isVisible()));
    await emit("awaits", lost);
    await line.waitFor();
    await page.keyboard.press("h");
    await page.waitForTimeout(100);
    check("H shows them while a line stands there", await hints.isVisible());
    await emit("awaits", { ...lost, place: "books" });
    await page.waitForTimeout(100);
    check("a new line comes beside them", (await line.innerText()).includes("bookshelf") && (await hints.isVisible()));
    await page.keyboard.press("h");
    await page.waitForTimeout(100);
    check("H takes them away again, and the line stays", (await line.isVisible()) && !(await hints.isVisible()));

    await page.waitForFunction(() => window.officeWorld.state.features.includes("use"), null, { timeout: 40_000 });
    check("the first goal is said", (await heard("1 goal", () => emit("goal", 1))) === 1);
    check("the second goal is said", (await heard("2 goals", () => emit("goal", 2))) === 1);
    for (const n of ["", ", also the second time"])
      check(`the way back to the start is said${n}`, (await heard("Back at the start.", () => page.keyboard.press("r"))) === 1);
    // A day that arrives after this signal would be a day that is here.
    await page.waitForSelector('[data-day="here"]', { timeout: 60_000 });
    await emit("dayLost");
    await page.waitForSelector('[data-day="lost"]');
    await page.waitForTimeout(100);
    for (const n of ["", ", also the second time"])
      check(`why the day stays away is said${n}`, (await heard("The daylight did not load", () => page.keyboard.press("n"))) === 1);
    check("console", problems.length === 0, problems.join(" | "));
  } finally {
    await browser.close();
  }
}

/** The page's own words and the label, noted in every frame from Enter on. */
function watch({ part }) {
  const world = window.officeWorld;
  const { signals, scene } = world.context;
  const first = new RegExp(`^S_${part}_`);
  const log = (window.officeSeen = { frames: [], entered: 0, asked: Infinity });
  signals.on("enter", () => (log.entered = performance.now()));
  window.addEventListener("keydown", () => (log.asked = performance.now()), true);
  const holds = (o) => {
    let is = false;
    o.traverse((m) => (is ||= first.test(m.name)));
    return is;
  };
  let shows = false;
  const look = () => {
    shows ||= scene.children.some(holds);
    if (log.entered) {
      const label = document.querySelector('[class*="prompt"][data-shown="true"]');
      const word = [...document.querySelectorAll('[class*="notice"]')].map((e) => e.textContent).join(" ");
      const now = performance.now();
      log.frames.push({ t: (now - log.entered) / 1000, asked: (now - log.asked) / 1000, shows, label: label?.textContent ?? "", word });
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

async function empty({ key, part, name, fails }) {
  const { browser, page, problems } = await openWorld({
    base,
    backend,
    viewport: { width: 1280, height: 720 },
    before: async (page) => {
      if (fails) await page.route(new RegExp(`/${part}\\.glb`), (route) => route.fulfill({ status: 404 }));
    },
  });
  try {
    const enter = page.getByRole("button", { name: "Enter" });
    await enter.waitFor();
    await page.evaluate(watch, { part });
    await enter.click();
    await page.keyboard.press(key);
    const seen = (ask) => page.waitForFunction(ask, undefined, { timeout: 40_000 }).then(() => true, () => false);
    if (fails) {
      check(`${name}: a part that fails says so`, await seen(() => window.officeSeen.frames.at(-1)?.word.includes("did not load")));
      await page.waitForTimeout(2500);
      check(`${name}: no label at the empty place`, await page.evaluate(() => window.officeSeen.frames.every((f) => !f.label)));
      const others = problems.filter((p) => !p.includes("404") && !p.includes("part did not load"));
      check("console", others.length === 0, others.join(" | "));
      return;
    }
    const done = await seen(() => window.officeSeen.frames.at(-1)?.label && window.officeSeen.frames.at(-1).shows);
    const frames = await page.evaluate(() => window.officeSeen.frames);
    const at = (test) => frames.find(test)?.t;
    const [word, shows, label] = [at((f) => f.word.includes("on its way")), at((f) => f.shows), at((f) => f.label)];
    const s = (t) => (t === undefined ? "never" : `${t.toFixed(2)} s`);
    check(`${name}: the part and its label come`, done, `shows ${s(shows)}, label ${s(label)}, word ${s(word)}`);
    check("no label before the part shows", frames.every((f) => f.shows || !f.label), frames.find((f) => f.label && !f.shows)?.label);
    // It needs a frame or two to come and to go, which are long on a busy PC.
    const asked = frames.filter((f) => f.asked > 0).slice(3);
    const silent = asked.filter((f) => !f.shows && f.asked > 0.3 && !f.word.includes("on its way"));
    check("the word is there while the place is empty", silent.length === 0, `${silent.length} frames without`);
    const late = frames.filter((f) => f.word.includes("on its way") && f.t > shows + 0.3);
    check("the word goes when the part shows", late.length === 0, `${late.length} frames too long`);
    check("console", problems.length === 0, problems.join(" | "));
  } finally {
    await browser.close();
  }
}

if (positionals.includes("layout")) await layout();
if (positionals.includes("stops")) await stops();
if (positionals.includes("corner")) await corner();
if (positionals.includes("welcome")) await welcome();
if (positionals.includes("said")) await said();
if (positionals.includes("empty")) {
  const places = [
    { key: "Digit6", part: "back", name: "On Air" },
    { key: "Digit8", part: "balcony", name: "Balcony" },
    { key: "Digit7", part: "back", name: "Books", fails: true },
  ];
  // One after another: each is a start of its own, and its times count.
  for (const place of places) await empty(place);
}
process.exit(failed ? 1 : 0);
