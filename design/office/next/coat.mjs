// The drone's coat at the next visit: chosen on the landing pad, kept by the browser, and on the drone from the first
// picture on. It looks at every frame, and at the pixels of the first one.
//
//   node design/office/next/coat.mjs [--base http://localhost:3120] [--backend webgpu|webgl2]
//     [--part color|skin|refused|full|lost|leave|mirror] [--skin galaxy] [--shots <folder>]
// color and skin choose a coat and load the page again. refused: coats that this browser may not wear, also where it may
// wear the skins of the other kind, unknown ones, and a blocked storage. full: a full storage. lost: the file of the
// skin does not come, or never ends. leave: the visitor leaves and comes back without a new load, while a file is on its
// way. lost and leave need the test server (dev.mjs): they know the file by the name that it has there. mirror: at the
// start the drone hangs right at the eye that captures the room's mirror, so every skin is in there, large; --skin takes
// several. open-world.mjs says how to point it at Playwright. Exits 1 when a check fails or the console has a problem.

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";
import { roomMirror } from "./room-mirror.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    part: { type: "string", default: "color,skin,refused,full,lost,leave" },
    skin: { type: "string", default: "galaxy" },
    shots: { type: "string" },
  },
});
if (opt.shots) mkdirSync(opt.shots, { recursive: true });
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

/** Runs in the page before it: notes what the drone wears in each frame, and copies the first picture. */
function watchCoats() {
  const seen = (window.coats = { order: [], first: null, patches: [], bare: null });
  let world;
  const worn = () => {
    const shell = world.context.scene.getObjectByName("BODY_DroneShell");
    const all = [shell];
    shell.parent.traverse((o) => o.name.startsWith("Skin:") && all.push(o));
    return all.filter((o) => o.visible);
  };
  const wears = () =>
    worn()
      .map(({ name }) => (name === "BODY_DroneShell" ? "plain" : name.slice(5)))
      .join("+");
  /** The mean colour of the picture where the drone is, 0 to 255. */
  const patch = () => {
    const { camera, drone, renderer } = world.context;
    const source = renderer.domElement;
    const at = camera.toWindow(drone.position.clone().project(camera));
    const [w, h] = [44, 14];
    const copy = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
    copy.drawImage(source, ((at.x + 1) / 2) * source.width - w / 2, ((1 - at.y) / 2) * source.height - h / 2, w, h, 0, 0, w, h);
    const { data } = copy.getImageData(0, 0, w, h);
    return [0, 1, 2].map((k) => data.reduce((sum, v, i) => (i % 4 === k ? sum + v : sum), 0) / (w * h));
  };
  Object.defineProperty(window, "officeWorld", {
    get: () => world,
    set(made) {
      world = made;
      seen.order.push(wears());
      const { frame } = made;
      let frames = 0;
      made.frame = (...all) => {
        frame.apply(made, all);
        const now = wears();
        if (seen.order.at(-1) !== now) seen.order.push(now);
        // A copy has to be taken before the browser shows the frame.
        if (++frames === 1) seen.first = made.context.renderer.domElement.toDataURL("image/png");
        if (frames === 1 || frames === 40) seen.patches.push(patch());
        if (frames !== 1) return;
        // The same picture without the shell: what is not drawn at all looks like this.
        const { pipeline } = made.has;
        const on = worn();
        for (const o of on) o.visible = false;
        pipeline.render();
        seen.bare = patch();
        for (const o of on) o.visible = true;
        pipeline.render();
      };
    },
  });
}

const FILE = new RegExp(`skins_${opt.skin}_ts`);
const VIEW = { width: 1280, height: 720 };
const open = (before = async () => undefined, coat = null) =>
  openWorld({
    coat,
    base: opt.base,
    backend: opt.backend,
    viewport: VIEW,
    before: async (page) => {
      await page.addInitScript(watchCoats);
      await before(page);
    },
  });
const keeps = (kept) => (page) => page.addInitScript((kept) => Object.assign(window.localStorage, kept), kept);
const radio = (page, id) => page.locator(`input[type=radio][value="${id}"]`);
const comes = (page, what, arg, timeout = 15_000) =>
  page.waitForFunction(what, arg, { timeout, polling: "raf" }).then(
    () => true,
    () => false,
  );
const shell = (page) => page.evaluate(() => window.coats.order.at(-1));
const kept = (page) => page.evaluate(() => window.localStorage.getItem("office-coat"));

async function again(page) {
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector(`[data-ready="true"][data-backend="${opt.backend}"]`, { timeout: 60_000 });
}

/** Enter, and to the landing pad. */
async function land(page) {
  await page.getByRole("button", { name: "Enter" }).click();
  await comes(page, () => ["landing", "use", "hunt"].every((name) => window.officeWorld.features.get(name)), null, 40_000);
  await page.evaluate(() => window.officeWorld.place([3.05, 1.12, -1.75], 0.1, -0.1));
  await page.waitForTimeout(500);
  await page.evaluate(() => window.officeWorld.state.signals.emit("askUse", "landing_pad"));
  if (!(await comes(page, () => window.officeWorld.features.get("landing").flight.phase === "standing" && document.querySelector("[role=dialog] fieldset")))) check("the drone stands on the pad", false);
}

const apart = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]));
const show = (c) => c.map(Math.round).join(" ");

/** What the first picture of this visit shows. */
async function firstPicture(page, name) {
  await comes(page, () => window.coats.patches.length === 2);
  const { first, patches, order, bare } = await page.evaluate(() => window.coats);
  check(`the first picture draws the shell (${name})`, apart(patches[0], bare) > 8, `${show(patches[0])}, without it ${show(bare)}`);
  if (opt.shots) writeFileSync(path.join(opt.shots, `${name}-${opt.backend}-first-frame.png`), Buffer.from(first.split(",")[1], "base64"));
  return { patches, order };
}
const clean = (problems, where) => {
  check(`the console is clean ${where}`, problems.length === 0, JSON.stringify(problems).slice(0, 800));
  problems.length = 0;
};
/** Opens every skin, as the seven Dragon Balls and five goals do. */
const openAll = (page) =>
  page.evaluate(() => {
    const hunt = window.officeWorld.features.get("hunt");
    for (const orb of hunt.orbs) {
      orb.place ??= hunt.orbs[3].place;
      hunt.find(orb);
    }
    for (let goals = 1; goals <= 5; goals++) window.officeWorld.state.signals.emit("goal", goals);
  });
/** The colour of the plain shell. */
const color = (page) =>
  page.evaluate(() => {
    let found = null;
    window.officeWorld.context.scene.getObjectByName("BODY_DroneShell").material.colorNode.traverse((node) => {
      if (node.isUniformNode && node.value?.isVector3) found = node.value.toArray();
    });
    return found;
  });

const PARTS = {
  color: async () => {
    const { browser, page, problems } = await open();
    try {
      const white = await firstPicture(page, "white");
      check("a new visitor starts in white", white.order.join() === "plain" && (await kept(page)) === null, white.order.join());
      await land(page);
      await radio(page, "orange").check();
      check("the browser keeps the colour", (await kept(page)) === "orange", await kept(page));
      await again(page);
      const next = await firstPicture(page, "orange");
      const [first, later] = next.patches;
      check("the first picture has the drone in orange", apart(first, white.patches[0]) > 25 && first[0] > first[2] * 1.5, `white visit ${show(white.patches[0])}, now ${show(first)}`);
      check("and it stays so", apart(first, later) < 12, `${show(first)}, then ${show(later)}`);
      const said = await page.locator("[role=status]").allInnerTexts();
      check("a screen reader hears nothing of a change", !said.some((t) => /The drone is now/.test(t)), said.filter(Boolean).join(" | "));
      if (opt.shots) await page.screenshot({ path: path.join(opt.shots, `orange-${opt.backend}-before-enter.png`) });
      await land(page);
      check("the pad shows the kept colour as the chosen one", await radio(page, "orange").isChecked());
      check("it is still kept", (await kept(page)) === "orange");
      clean(problems, "with a kept colour");
    } finally {
      await browser.close();
    }
  },

  skin: async () => {
    const { browser, page, problems } = await open();
    try {
      const white = await firstPicture(page, "white");
      await land(page);
      await openAll(page);
      await radio(page, opt.skin).check();
      check(`${opt.skin} is on the drone`, await comes(page, (id) => window.coats.order.at(-1) === id, opt.skin, 30_000));
      check("the browser keeps the skin", (await kept(page)) === opt.skin, await kept(page));
      await again(page);
      const next = await firstPicture(page, opt.skin);
      const [first, later] = next.patches;
      check("every frame of the next visit has the skin", next.order.join() === opt.skin, next.order.join());
      check("the first picture shows it", apart(first, white.patches[0]) > 15, `white visit ${show(white.patches[0])}, now ${show(first)}`);
      check("and it stays so", apart(first, later) < 12, `${show(first)}, then ${show(later)}`);
      if (opt.shots) await page.screenshot({ path: path.join(opt.shots, `${opt.skin}-${opt.backend}-before-enter.png`) });
      await land(page);
      if (opt.shots) await page.screenshot({ path: path.join(opt.shots, `${opt.skin}-${opt.backend}-pad.png`) });
      check("the pad shows the kept skin as the chosen one", await radio(page, opt.skin).isChecked());
      check("no frame showed another coat", (await page.evaluate(() => window.coats.order.join())) === opt.skin);

      // In the first picture only the hubs of the rotors had the plain material: the shell must be ready all the same.
      await page.evaluate(() => {
        window.longest = 0;
        let last = performance.now();
        const look = (now) => {
          window.longest = Math.max(window.longest, now - last);
          last = now;
          requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      });
      await radio(page, "red").check();
      check("a plain colour takes the skin off", await comes(page, () => window.coats.order.at(-1) === "plain"));
      await page.waitForTimeout(600);
      const longest = await page.evaluate(() => window.longest);
      check("without a stop of the picture", longest < 120, `longest frame ${Math.round(longest)} ms`);
      check("and the browser keeps that colour now", (await kept(page)) === "red");
      clean(problems, "with a kept skin");
    } finally {
      await browser.close();
    }
  },

  refused: async () => {
    const refuse = (page) =>
      page.addInitScript(() =>
        Object.defineProperty(window, "localStorage", {
          get() {
            throw new DOMException("The operation is insecure.", "SecurityError");
          },
        }),
      );
    for (const [name, before] of [
      ["a skin that nothing opened", keeps({ "office-coat": opt.skin })],
      ["the soccer skin without its goals", keeps({ "office-coat": "soccer", "office-dragon": "came" })],
      ["a skin of the dragon that did not come", keeps({ "office-coat": "galaxy", "office-goals": "scored" })],
      ["an unknown coat", keeps({ "office-coat": "plaid", "office-dragon": "came", "office-goals": "scored" })],
      ["a blocked storage", refuse],
    ]) {
      const { browser, page, problems } = await open(before);
      try {
        const { order } = await firstPicture(page, "refused");
        const [r, g, b] = await color(page);
        check(`${name} gives white`, order.join() === "plain" && r === 0.8 && g === 0.8 && b === 0.78, `${order.join()} ${[r, g, b].join(" ")}`);
        clean(problems, `with ${name}`);
      } finally {
        await browser.close();
      }
    }
  },

  full: async () => {
    const { browser, page, problems } = await open();
    try {
      await land(page);
      await radio(page, "orange").check();
      check("the browser keeps the first choice", (await kept(page)) === "orange");
      await page.evaluate(() => {
        Storage.prototype.setItem = () => {
          throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
        };
      });
      await radio(page, "red").check();
      await page.waitForTimeout(100);
      const now = await kept(page);
      check("the drone takes a coat that the full storage does not keep", (await color(page))[0] === 0.58 && now === null, String(now));
      await again(page);
      await firstPicture(page, "full");
      check("a full storage gives white, not the older choice", (await color(page))[0] === 0.8);

      // The same with a skin that opens while nothing more fits in.
      await land(page);
      await page.evaluate(() => {
        Storage.prototype.setItem = () => {
          throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
        };
      });
      await openAll(page);
      await radio(page, "soccer").check();
      check("a skin that the full storage cannot keep open is on for this visit", await comes(page, () => window.coats.order.at(-1) === "soccer", null, 30_000));
      await again(page);
      const { order } = await firstPicture(page, "full-skin");
      const left = await page.evaluate(() => ["office-coat", "office-goals", "office-dragon"].map((key) => window.localStorage.getItem(key)).join());
      check("and the next visit starts in white, with nothing kept", order.join() === "plain" && (await color(page))[0] === 0.8 && left === ",,", `${order.join()} "${left}"`);
      clean(problems, "with a full storage");
    } finally {
      await browser.close();
    }
  },

  leave: async () => {
    const held = [];
    const { browser, page, problems } = await open((page) => page.route(FILE, (route) => held.push(route)), "orange");
    try {
      await land(page);
      await radio(page, opt.skin).check();
      await page.waitForTimeout(300);
      check("a skin that is on its way is not kept yet", held.length > 0 && (await kept(page)) === "orange", `${held.length} asked, kept ${await kept(page)}`);
      await page.evaluate(() => {
        window.officePage.leave();
        window.coats.order.length = window.coats.patches.length = 0;
      });
      await page.waitForTimeout(500);
      await page.evaluate(() => window.officePage.visit());
      await firstPicture(page, "back");
      for (const route of held) await route.abort();
      await page.waitForTimeout(1500);
      const [red] = await color(page);
      const order = await page.evaluate(() => window.coats.order.join());
      check("the last visit does not change this one", red === 0.86 && order === "plain" && (await kept(page)) === "orange", `${red}, ${order}, kept ${await kept(page)}`);
      const other = problems.filter((text) => !/ERR_FAILED|ChunkLoadError|Loading chunk/.test(text));
      check("the console is clean after the way back", other.length === 0, JSON.stringify(other).slice(0, 600));
    } finally {
      await browser.close();
    }
  },

  lost: async () => {
    for (const [name, answer] of [
      ["does not come", (route) => route.abort()],
      ["never ends", () => undefined],
    ]) {
      const { browser, page, problems, readyMs } = await open((page) => page.route(FILE, answer), opt.skin);
      try {
        const { order } = await firstPicture(page, "lost");
        check(`a skin whose file ${name} holds nobody back, and the drone is white`, order.join() === "plain" && (await color(page))[0] === 0.8, `ready after ${readyMs} ms, ${order.join()}`);
        check("the browser remembers it for the next visit", (await kept(page)) === opt.skin);
        await land(page);
        const line = await page.locator(`fieldset:has(input[value="${opt.skin}"]) [role=status]`).innerText();
        check("the pad says so", /did not load\. Check your connection/.test(line) && (await radio(page, "white").isChecked()), line);
        check("the drone does not change later", (await shell(page)) === "plain");
        if (name === "does not come") {
          await page.evaluate((id) => window.officeWorld.state.signals.emit("askAct", `paint:${id}`), opt.skin);
          await page.waitForTimeout(1500);
          check("a second try that fails does not forget the choice", (await kept(page)) === opt.skin && (await radio(page, "white").isChecked()), await kept(page));
        }
        const other = problems.filter((text) => !/the skin ".*" did not load/.test(text));
        check(`the console has nothing else when the file ${name}`, other.length === 0 && problems.length > 0, JSON.stringify(problems).slice(0, 600));
      } finally {
        await browser.close();
      }
    }
  },

  mirror: async () => {
    for (const skin of opt.skin.split(",")) {
      const { browser, page, problems } = await open(undefined, skin);
      try {
        const { order } = await firstPicture(page, skin);
        const night = await roomMirror(page, true);
        await page.evaluate(async () => {
          window.officeWorld.setNight(false, true);
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        });
        const day = await roomMirror(page, false);
        const worn = skin === "white" ? "plain" : skin;
        // The daylight is not here yet, so by day only a broken pixel counts, and not a dark side.
        const whole = !night.some(({ broken }) => broken) && !day.some(({ bad }) => bad);
        const means = [...night, ...day].map(({ mean }) => mean.toFixed(3)).join(" ");
        check(`${skin} at the start leaves the room's mirror whole, night and day`, order.join() === worn && whole, means);
        clean(problems, `with ${skin}`);
      } finally {
        await browser.close();
      }
    }
  },
};

for (const part of opt.part.split(",")) {
  try {
    await PARTS[part]();
  } catch (error) {
    check(`${part} runs to its end`, false, String(error).slice(0, 600));
  }
}
console.log(failed ? `${failed} failed` : "all passed", opt.backend, opt.part);
process.exit(failed ? 1 : 0);
