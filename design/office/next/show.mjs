// Starts the fountain show of /office-next as a visitor does, leaves it in every way there is, and checks what is left.
//
//   node design/office/next/show.mjs [--part early|start|ways|focus|shapes|phone] [--base http://localhost:3120] [--backend webgpu|webgl2] [--memory]
// early: pressed before the water exists, by a visitor who also waits for the daylight, and a show that does not load.
// start: the press, its frames, the way there and the end of the show by itself. ways: every way out, and ten more starts (--memory prints
// what the graphics card holds after each).
// focus: started in the places bar, by mouse and with the keyboard. shapes: less motion, the panel, the dragon, a click.
// phone: a tap, and an upright picture. Each part takes about a minute.
// open-world.mjs says how to point it at Playwright. Exits 1 when a check fails or the console has a problem.

import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    part: { type: "string" },
    memory: { type: "boolean", default: false },
  },
});
const PARTS = opt.part ? [opt.part] : ["early", "start", "ways", "focus", "shapes", "phone"];
/** Behind the button, where it is in reach. */
const RAIL = [[2.5, 1.3, 1.16], Math.PI, -0.35];
/** The slowest frame after the press, ms. */
const LONGEST = 50;

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail === "" ? "" : `  (${detail})`}`);
};
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const n = (list, digits = 2) => list.map((v) => v.toFixed(digits)).join(", ");

/** The water compiles only after `window.water.resolve()`, and not at all after `window.water.reject()`. */
const holdWater = (page) =>
  page.addInitScript(() => {
    window.water = Promise.withResolvers();
    let world;
    Object.defineProperty(window, "officeWorld", {
      get: () => world,
      set: (made) => {
        world = made;
        const { compile } = made.context;
        made.context.compile = async (root, where) => {
          if (root.name === "FountainWater") await window.water.promise;
          return compile(root, where);
        };
      },
    });
  });

async function visit(phone, before) {
  const viewport = phone ? { width: 390, height: 844 } : { width: 1280, height: 720 };
  const context = phone ? { hasTouch: true, isMobile: true } : {};
  const { browser, page, problems } = await openWorld({ base: opt.base, backend: opt.backend, viewport, context, before });
  await page.getByRole("button", { name: "Enter" }).click();
  if (!before)
    await page.waitForFunction(() => window.officeWorld.context.scene.getObjectByName("ShowButton") && window.officeWorld.context.scene.getObjectByName("FountainWater"), null, { timeout: 40_000 });
  await page.evaluate(() => {
    const { signals } = window.officeWorld.context;
    window.heard = { show: false, near: null, flying: null, starts: 0 };
    signals.on("show", (on) => {
      window.heard.show = on;
      if (on) window.heard.starts++;
    });
    for (const name of ["near", "flying"]) signals.on(name, (value) => (window.heard[name] = value));
  });
  const read = () =>
    page.evaluate(() => {
      const { camera, drone, renderer, scene } = window.officeWorld.context;
      const programme = scene.getObjectByName("FountainWater")?.userData.programme;
      const root = document.querySelector("[data-ready]");
      return {
        ...window.heard,
        eye: camera.position.toArray(),
        drone: drone.position.toArray(),
        yaw: drone.yaw,
        guided: drone.guide !== null || drone.watch !== null,
        piece: programme?.playing.name,
        seconds: programme?.seconds,
        line: document.querySelector("[class*=notice]")?.textContent ?? "",
        waits: document.querySelector("[class*=notice] [class*=ring]") !== null,
        memory: [renderer.info.memory.geometries, renderer.info.memory.textures],
        light: root.dataset.mode,
        dark: [...document.querySelectorAll("[class*=dark]")].some((e) => e.dataset.on === "true"),
        end: [...document.querySelectorAll("button")].some((b) => b.textContent.startsWith("End the show")),
        bar: document.querySelector("nav[aria-label^=Places]")?.offsetParent !== null,
        words: [...document.querySelectorAll("[role=status]")].map((e) => e.textContent).filter(Boolean).join(" "),
        focus: document.activeElement === document.body ? "" : (document.activeElement?.textContent ?? ""),
      };
    });
  const until = (test, arg, timeout = 5000) => page.waitForFunction(test, arg, { timeout, polling: "raf" }).then(() => true, () => false);
  const toRail = async () => {
    await page.evaluate(([at, yaw, pitch]) => window.officeWorld.place(at, yaw, pitch), RAIL);
    return until(() => window.heard.near === "show");
  };
  const started = () => until(() => window.heard.show);
  const over = (timeout = 3000) => until(() => !window.heard.show, null, timeout);
  return { browser, page, problems, read, until, toRail, started, over };
}

/** The visitor asks for the show with the places bar. */
const askInBar = async ({ page, until }) => {
  await page.keyboard.press("8");
  await page.getByRole("button", { name: "Start Fountain show" }).evaluate((b) => b.click());
  return until(() => window.heard.flying === "show");
};
const says = (line) => [...document.querySelectorAll("[class*=notice] p")].some((p) => p.textContent === line);
const COMES = "The fountain show is on its way.";
const LOST = "The fountain show did not load. Reload the page to try again.";

async function early() {
  let letDay;
  const dayWaits = new Promise((resolve) => (letDay = resolve));
  const world = await visit(false, async (page) => {
    await holdWater(page);
    await page.route(/_day\.ktx2/, (route) => dayWaits.then(() => route.continue()).catch(() => undefined));
  });
  const { browser, page, problems, read, until, started, over } = world;
  try {
    await askInBar(world);
    check("a press before the water exists: the page says that the show is on its way", await until(says, COMES, 12_000));
    await until(() => window.heard.flying === null);
    await page.waitForTimeout(700);
    const waits = await read();
    check("  with the ring that turns, and a screen reader hears it", waits.waits && waits.words.includes(COMES), waits.line);
    check("  and the picture stays at the drone", !waits.show && !waits.end && waits.bar && dist(waits.eye, waits.drone) < 0.7, n(waits.eye));
    await page.keyboard.press("a", { delay: 250 });
    await page.waitForTimeout(300);
    const flew = await read();
    check("  the visitor still flies the drone", dist(flew.drone, waits.drone) > 0.03 && flew.line.includes(COMES), n(flew.drone));
    await page.keyboard.press("4");
    check("whoever goes somewhere else waits no longer", await until((line) => ![...document.querySelectorAll("[class*=notice] p")].some((p) => p.textContent === line), COMES), (await read()).line);
    await until(() => window.heard.flying === null, null, 9000);

    await askInBar(world);
    check("a second wish waits again", await until(says, COMES, 12_000));
    await page.keyboard.press("n");
    await page.evaluate(() => window.water.resolve());
    check("the show starts by itself once it is there", await until(() => window.heard.show, null, 25_000));
    const begun = await read();
    check("  at its beginning, and only once", begun.piece === "show" && begun.seconds < 1 && begun.starts === 1 && !begun.line.includes(COMES), `${begun.piece}, ${begun.seconds?.toFixed(2)} s, ${begun.starts} starts`);
    letDay();
    check("daylight that arrives during the show", await until(() => document.querySelector("[data-day=here]"), null, 25_000));
    await page.waitForTimeout(1000);
    const during = await read();
    check("  leaves it its night", during.show && during.light === "night", `show ${during.show}, ${during.light}`);
    await page.keyboard.press("Escape");
    await over();
    check("  and comes after it", await until(() => document.querySelector("[data-ready]").dataset.mode === "day"));
  } finally {
    for (const problem of problems) check("the console is quiet", false, problem);
    await browser.close();
  }

  const lost = await visit(false, holdWater);
  try {
    await lost.page.evaluate(() => window.water.reject(new Error("a test")));
    await askInBar(lost);
    check("a show that did not load says so", await lost.until(says, LOST, 15_000), (await lost.read()).line);
    const ring = (line) => [...document.querySelectorAll("[class*=notice] p")].some((p) => p.textContent === line && p.querySelector("[class*=ring]"));
    check("  without the ring", !(await lost.page.evaluate(ring, LOST)));
    await lost.page.keyboard.press("1");
    check("  until the visitor goes", await lost.until(() => !document.querySelector("[class*=notice]")?.textContent.includes("fountain show")));
  } finally {
    for (const problem of lost.problems.filter((p) => !/"show" did not load/.test(p))) check("the console is quiet", false, problem);
    await lost.browser.close();
  }
}

async function start({ page, read, until, toRail, started, over }) {
  // The daylight comes in after Enter and has slow frames of its own.
  check("the daylight is here", await until(() => document.querySelector("[data-day=here]"), null, 45_000));
  check("the button glows when the drone is near", await toRail());
  check("the page names it", /Start\s*Fountain show/.test(await page.locator("body").innerText()));
  const before = await read();
  await page.evaluate(() => {
    window.frames = [];
    let last = performance.now();
    const next = (now) => {
      window.frames.push([Math.round(now - last), Math.round(now)]);
      last = now;
      window.watchFrames = requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  });
  await page.keyboard.press("e");
  check("E starts the show", await started());
  const from = await page.evaluate(() => performance.now());
  await page.waitForTimeout(1500);
  const going = await read();
  check("the hints and the places are out of the picture, and a way out is in it", !going.bar && going.end);
  check("a screen reader hears that it plays, and for how long", /plays for 40 seconds/.test(going.words), going.words);
  check("the eye flies and the drone stays", dist(going.eye, before.eye) > 5 && dist(going.drone, before.drone) < 0.03, `eye ${n(going.eye, 0)}`);
  await page.waitForTimeout(6500);
  const frames = await page.evaluate(() => (cancelAnimationFrame(window.watchFrames), window.frames.slice(1)));
  const slow = frames.filter(([ms, at]) => at > from - 200 && ms > LONGEST);
  const [longest, when] = frames.reduce((a, b) => (b[0] > a[0] ? b : a));
  const others = slow.map(([ms, at]) => `${ms} ms at ${((at - from) / 1000).toFixed(2)} s`).join(", ");
  check(`no frame over ${LONGEST} ms after the press`, slow.length === 0, others || `longest ${longest} ms of ${frames.length}, at ${((when - from) / 1000).toFixed(2)} s`);
  const there = await read();
  const lake = await page.evaluate(() => {
    const names = ["Lake", "Shore", "FountainStreams", "FountainSpray"];
    const meshes = names.flatMap((name) => {
      const found = [];
      window.officeWorld.context.scene.traverse((o) => o.isMesh && o.name === name && found.push(o));
      return found;
    });
    return meshes.length;
  });
  check("the lake and its water are at most four draws", lake > 0 && lake <= 4, lake);
  check("the eye is before the lake", there.eye[2] > 300 && there.piece === "show", n(there.eye, 0));
  check("it ends by itself", await over(40_000));
  const after = await read();
  check("the drone is where it was, and the eye behind it", dist(after.drone, before.drone) < 0.03 && Math.abs(after.yaw - before.yaw) < 0.01, n(after.drone));
  await page.waitForTimeout(700);
  const home = await read();
  check("the eye follows the drone again", dist(home.eye, home.drone) < 0.6 && !home.guided && !home.dark && home.bar && !home.end);
  check("a screen reader hears the end", /show is over/.test(home.words), home.words);
  check("the button is there for the next show", await until(() => window.heard.near === "show"));
}

async function ways({ page, read, until, toRail, started, over }) {
  const day = await until(() => document.querySelector("[data-day=here]"), null, 45_000);
  check("the daylight is here", day);
  const OUT = {
    "a flight key": () => page.keyboard.press("w", { delay: 120 }),
    "the climb": () => page.keyboard.press("Space", { delay: 120 }),
    E: () => page.keyboard.press("e"),
    Escape: () => page.keyboard.press("Escape"),
    "End the show": () => page.getByRole("button", { name: /^End the show/ }).evaluate((b) => b.click()),
    "a step aside": () => page.keyboard.press("d", { delay: 120 }),
    "a hidden tab": () =>
      page.evaluate(() => {
        Object.defineProperty(document, "hidden", { value: true, configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
        delete document.hidden;
        document.dispatchEvent(new Event("visibilitychange"));
      }),
    // Escape with a held mouse frees it and gives no key event.
    "a freed mouse": () => page.evaluate(() => document.exitPointerLock()),
    "a place": () => page.keyboard.press("5"),
    "the start (R)": () => page.keyboard.press("r"),
  };
  await toRail();
  check("the page holds the mouse", await page.evaluate(() => document.pointerLockElement !== null));
  let i = 0;
  for (const [name, leave] of Object.entries(OUT)) {
    // Every second time by day, which the show borrows the night from.
    const byDay = i++ % 2 === 1;
    if (((await read()).light === "day") !== byDay) await page.keyboard.press("n");
    await until((light) => document.querySelector("[data-ready]").dataset.mode === light, byDay ? "day" : "night");
    await toRail();
    const before = await read();
    await page.keyboard.press("e");
    const on = await started();
    await page.waitForTimeout(900);
    const during = await read();
    await leave();
    const off = await over();
    const after = await read();
    const moves = name === "a place" || name === "the start (R)";
    const same = moves || dist(after.drone, before.drone) < 0.06;
    const night = during.light === "night" && after.light === before.light;
    const water = after.piece === "rest";
    check(`${name} ends it${byDay ? " by day" : ""}`, on && off && same && night && water, `on ${on}, off ${off}, drone ${n(before.drone)} to ${n(after.drone)}, light ${before.light} ${during.light} ${after.light}, ${after.piece}`);
    await page.waitForTimeout(500);
    const home = await read();
    if (home.guided || dist(home.eye, home.drone) > 0.7) check(`  ${name}: the eye is home`, false, `${n(home.eye)} behind ${n(home.drone)}, guided ${home.guided}`);
    if (name === "a place") check("  and the drone flies to the place", await until(() => window.heard.flying === null, null, 12_000));
    if (opt.memory) console.log("      geometries and textures", home.memory.join(" "));
  }

  // The world is complete by now, by day and at night, so whatever is new comes from the show.
  await toRail();
  const first = await read();
  for (let k = 0; k < 10; k++) {
    await page.keyboard.press("e");
    await started();
    await page.waitForTimeout(500);
    await page.keyboard.press("e");
    await over();
    await until(() => window.heard.near === "show");
  }
  const last = await read();
  const [starts, geometries, textures] = [last.starts - first.starts, [first.memory[0], last.memory[0]], [first.memory[1], last.memory[1]]];
  check("ten more starts leave nothing behind", starts === 10 && geometries[1] <= geometries[0] && textures[1] <= textures[0], `${starts} starts, geometries ${geometries.join(" to ")}, textures ${textures.join(" to ")}`);
}

/** Where the button is on the page. */
const buttonAt = (page) =>
  page.evaluate(() => {
    const { camera, scene, renderer } = window.officeWorld.context;
    const at = camera.toWindow(scene.getObjectByName("ShowButton").getWorldPosition(camera.position.clone()).project(camera));
    const box = renderer.domElement.getBoundingClientRect();
    return [box.left + ((at.x + 1) / 2) * box.width, box.top + ((1 - at.y) / 2) * box.height];
  });

/** The farthest point of the lake's shore in the picture, across and up, -1 to 1. */
const shore = (page) =>
  page.evaluate(() => {
    const { camera, scene } = window.officeWorld.context;
    let lake = null;
    scene.traverse((o) => o.isMesh && o.name === "Lake" && (lake = o));
    const { position } = lake.geometry.attributes;
    const point = camera.position.clone();
    const most = [0, 0];
    for (let i = 0; i < position.count; i++) {
      camera.toWindow(point.fromBufferAttribute(position, i).applyMatrix4(lake.matrixWorld).project(camera));
      most[0] = Math.max(most[0], Math.abs(point.x));
      most[1] = Math.max(most[1], Math.abs(point.y));
    }
    return most;
  });

async function focus({ page, read, until, toRail, started, over }) {
  // The words beside the drone hold a button of the same name.
  const button = page.getByRole("navigation", { name: "Places in the studio" }).getByRole("button", { name: "Start Fountain show" });
  /** A flight by hand has closed the list of the bar. */
  const list = async () => {
    await page.keyboard.press("8");
    await button.waitFor({ timeout: 5000 });
    await until(() => window.heard.flying === null);
    await page.evaluate(() => document.exitPointerLock());
  };
  const show = async (start, leave) => {
    await start();
    const on = await started();
    await page.waitForTimeout(400);
    const during = await read();
    await page.keyboard.press(leave, { delay: 120 });
    await over();
    await page.waitForTimeout(400);
    return { on, during, after: await read() };
  };
  /** Space climbs, and presses no button. */
  const climbs = async () => {
    const before = await read();
    await page.keyboard.press("Space", { delay: 400 });
    await page.waitForTimeout(500);
    const now = await read();
    return { ok: now.drone[1] - before.drone[1] > 0.05 && now.starts === before.starts && now.flying === null, detail: `${n(before.drone)} to ${n(now.drone)}, flying ${now.flying}` };
  };
  await list();
  const mouse = await show(() => button.click(), "Escape");
  check("a click in the places bar starts it, and the focus is on the way out", mouse.on && mouse.during.focus.startsWith("End the show"), mouse.during.focus);
  await toRail();
  const again = await show(() => page.keyboard.press("e"), "Escape");
  const free = await climbs();
  check("  and after it, and after one more with E, Space climbs", again.on && free.ok, `${free.detail}, ${again.after.focus || "no focus"}`);
  const press = async () => {
    await list();
    await button.focus();
    await page.keyboard.press("Enter");
  };
  const keys = await show(press, "Escape");
  check("after a start with the keyboard the focus is back on the button", keys.on && keys.after.focus === "Start Fountain show", keys.after.focus || "no focus");
  const flown = await show(press, "w");
  const climb = await climbs();
  check("whoever flies out of the show with the keys climbs with Space", flown.on && climb.ok, `${climb.detail}, ${flown.after.focus || "no focus"}`);
}

async function shapes({ page, read, until, toRail, started, over }) {
  // The city's panel, with the keyboard alone.
  await page.evaluate(() => window.officeWorld.place([1.62, 1.42, 1.1], Math.PI, -0.12));
  await until(() => window.heard.near === "city");
  await page.keyboard.press("e");
  const button = page.getByRole("button", { name: "Start the fountain show" });
  await button.waitFor({ timeout: 8000 });
  check("the panel says what the visitor sees", /The Las Vegas Strip/.test(await page.locator("#object-panel-title").innerText()));
  await button.focus();
  await page.keyboard.press("Enter");
  check("the panel starts the show with the keyboard", await started());
  await page.waitForTimeout(400);
  const now = await read();
  check("the focus is on the way out", now.focus.startsWith("End the show"), now.focus);
  await page.keyboard.press("Enter");
  check("and the keyboard ends it there", await over());

  // The dragon has the sky.
  await toRail();
  await page.evaluate(() => window.officeWorld.context.signals.emit("dragon", true));
  await page.keyboard.press("e");
  await page.waitForTimeout(400);
  const refused = await read();
  check("no show while the dragon is out, and the page says why", !refused.show && /dragon is out/.test(refused.words), refused.words);
  await page.evaluate(() => window.officeWorld.context.signals.emit("dragon", false));

  await toRail();
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(400);
  const at = await buttonAt(page);
  await page.mouse.move(...at);
  await page.waitForTimeout(200);
  await page.mouse.click(...at);
  check("a click on the button starts it", await started(), at.map(Math.round));
  await page.keyboard.press("Escape");
  await over();

  // Less motion.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(500);
  await toRail();
  await page.keyboard.press("e");
  await started();
  check("less motion: the view goes dark first", (await read()).dark);
  await until(() => window.officeWorld.context.camera.position.z > 200);
  const one = await read();
  await page.waitForTimeout(1500);
  const two = await read();
  check("less motion: one still view, and calm water", dist(one.eye, two.eye) < 1e-6 && two.piece === "calm" && !two.dark, n(two.eye, 0));
  check("less motion: a screen reader hears it", /slowly for 20 seconds/.test(two.words), two.words);
  check("less motion: it ends by itself", await over(22_000));
  const home = await read();
  check("less motion: the drone is there again", dist(home.eye, home.drone) < 0.7 || (await until(() => window.officeWorld.context.camera.position.z < 3)));
}

async function phone({ page, toRail, started, over }) {
  await toRail();
  await page.waitForTimeout(400);
  const at = await buttonAt(page);
  await page.touchscreen.tap(...at);
  check("a tap on the button starts it", await started(), at.map(Math.round));
  await page.waitForTimeout(7000);
  const [across, up] = await shore(page);
  check("390 x 844 shows the whole lake", across < 1 && up < 1 && across > 0.7, `${(across * 100).toFixed(0)}% of the width`);
  const end = page.getByRole("button", { name: /^End the show/ });
  const box = await end.boundingBox();
  check("the way out is big enough for a finger", box !== null && box.height >= 44 && box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
  await end.tap();
  check("a tap ends it", await over());
}

const DO = { start, ways, focus, shapes, phone };
for (const part of PARTS) {
  // It opens its own two visits, which begin before the world has loaded.
  if (part === "early") {
    await early().catch((error) => check(part, false, String(error).slice(0, 400)));
    continue;
  }
  const world = await visit(part === "phone");
  try {
    await DO[part](world);
  } catch (error) {
    check(part, false, String(error).slice(0, 400));
  } finally {
    for (const problem of world.problems) check("the console is quiet", false, problem);
    await world.browser.close();
  }
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
