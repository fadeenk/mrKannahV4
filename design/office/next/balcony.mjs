// The things on the balcony, looked at from the balcony: at each of them the drone and the camera hover outside, clear of
// the window and the wall. The city view has nothing near before the Strip in the part that the panel leaves free.
//
//   node design/office/next/balcony.mjs [--base http://localhost:3120] [--backend webgpu|webgl2]
//     [--sizes 1280x1250,1600x900,2560x1300,412x915,915x412,3840x950] [--shots <folder>]
// It asks for the city view in the list of the bar, from the balcony, from the window, from the room, on the way out and
// from over the city. The three other things it asks for from the stop. A size that is less than 480 high or wide is a
// phone. Each size has a browser of its own.
// open-world.mjs says how to point it at Playwright. Exits 1 when a check fails or the console has a problem.

import { mkdirSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    sizes: { type: "string", default: "1280x1250,1600x900,2560x1300,412x915,915x412,3840x950" },
    shots: { type: "string" },
  },
});
if (opt.shots) mkdirSync(opt.shots, { recursive: true });
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

/** The face of the house and the middle of the handrail, metres. */
const HOUSE = 0.19;
const RAIL = 1.585;
/** Room around the camera, metres. One that is pressed against a wall has 0.025. */
const CLEAR = 0.04;
/** So far from the stop at least hovers the drone at the lantern, the door and the button of the show, metres. */
const MOVED = 0.2;
/** Nothing may stand this near before the Strip, metres. */
const NEAR = 1.2;

/** Until the drone and the camera stand still. Returns whether they do. */
const still = (page) =>
  page.evaluate(async () => {
    const { drone, camera } = window.officeWorld.context;
    const began = performance.now();
    for (let calm = 0; calm < 20 && performance.now() - began < 12_000; ) {
      const [a, b] = [drone.position.clone(), camera.position.clone()];
      await new Promise(requestAnimationFrame);
      calm = Math.max(a.distanceTo(drone.position), b.distanceTo(camera.position)) < 0.0015 ? calm + 1 : 0;
      if (calm === 20) return true;
    }
    return false;
  });

/** Where the drone and the camera are, how much room the camera has, and what stands near in the free part of the picture. */
const look = (page, near) =>
  page.evaluate((near) => {
    const { drone, camera, solids } = window.officeWorld.context;
    const panel = document.querySelector('[role="dialog"]')?.getBoundingClientRect();
    const sheet = panel && panel.width > innerWidth * 0.8;
    const [right, bottom] = [panel && !sheet ? panel.left : innerWidth, sheet ? panel.top : innerHeight];
    const line = drone.position.clone();
    let [blocked, looks] = [0, 0];
    for (let x = 0.05; x < 1; x += 0.1) {
      for (let y = 0.2; y < 0.5; y += 0.05) {
        line.set(((x * right) / innerWidth) * 2 - 1, 1 - ((y * bottom) / innerHeight) * 2, 0.5);
        camera.toFlat(line).unproject(camera).sub(camera.position).normalize();
        looks++;
        if (solids.cast(camera.position, line, near) < near) blocked++;
      }
    }
    return { panel: Boolean(panel), blocked, looks, room: solids.room(camera.position, 0.2), drone: drone.position.toArray(), camera: camera.position.toArray() };
  }, near);

const said = (at) => at.map((n) => n.toFixed(2)).join(", ");

async function at(size) {
  const [width, height] = size.split("x").map(Number);
  const touch = Math.min(width, height) < 480;
  const { browser, page, problems } = await openWorld({
    base: opt.base,
    backend: opt.backend,
    viewport: { width, height },
    context: touch ? { hasTouch: true, isMobile: true } : {},
  });
  const press = (button) => (touch ? button.tap() : button.click());
  const emit = (...signal) => page.evaluate((signal) => window.officeWorld.context.signals.emit(...signal), signal);
  const goTo = async (id) => {
    await emit("askPlace", id);
    await page.waitForTimeout(200);
    if (!(await still(page))) check(`${size}, the way to ${id} ends`, false);
  };
  const put = async (...place) => {
    await page.evaluate((place) => {
      const { drone } = window.officeWorld.context;
      drone.position.set(...place);
      drone.velocity.set(0, 0, 0);
    }, place);
    await page.waitForTimeout(150);
  };
  const bar = page.locator('nav[aria-label="Places in the studio"]');
  /** Asks for a thing in the list of the balcony. */
  const ask = async (name) => {
    // While the page holds the mouse nobody can click on the bar.
    await page.evaluate(() => document.exitPointerLock());
    await page.waitForTimeout(50);
    if ((await bar.locator('li[data-open="true"] > button', { hasText: "Balcony" }).count()) === 0) {
      const other = bar.locator('li[data-open="true"] > button');
      if (touch && (await other.count()) > 0) await press(other);
      await press(bar.locator(":scope > ul > li > button", { hasText: "Balcony" }));
    }
    await press(bar.locator("ul ul button", { hasText: name }));
    await page.waitForTimeout(400);
    // The show takes the eye over the lake: it ends before the drone hovers at its button.
    if (name === "Fountain show") {
      await page.waitForFunction(() => window.show === true, null, { timeout: 20_000 });
      await emit("askShow", false);
      await page.waitForFunction(() => window.show === false);
      await page.waitForTimeout(1500);
    }
    if (!(await still(page))) check(`${size}, the way to the ${name} ends`, false);
  };
  const hovers = (name, { drone, camera, room }) => {
    const outside = [drone, camera].every(([, , z]) => z > HOUSE && z < RAIL);
    check(`${size}, ${name}: the drone and the camera are over the balcony`, outside && room > CLEAR, `drone ${said(drone)}, camera ${said(camera)}, room ${room.toFixed(2)}`);
  };
  try {
    await press(page.getByRole("button", { name: "Enter" }));
    await page.evaluate(() => Promise.all(["back", "balcony"].map((part) => window.officeWorld.context.shown(part))));
    await page.waitForFunction(() => window.officeWorld.state.features.includes("show"));
    await page.evaluate(() => window.officeWorld.context.signals.on("show", (on) => (window.show = on)));
    const starts = {
      "from its stop": () => goTo("balcony"),
      "from the window": async () => {
        await goTo("balcony");
        await put(1.62, 1.28, -0.2);
      },
      "from the room": () => goTo("books"),
      "on the way out": async () => {
        await goTo("playground");
        await emit("askPlace", "balcony");
        await page.waitForTimeout(500);
      },
      "from over the city": () => put(1.6, 6, 30),
    };
    for (const [from, start] of Object.entries(starts)) {
      await start();
      await ask("City view");
      const seen = await look(page, NEAR);
      hovers(`city view ${from}`, seen);
      check(`${size}, city view ${from}: its panel is open, and nothing stands before the Strip`, seen.panel && seen.blocked === 0, `${seen.blocked} of ${seen.looks} places`);
      if (opt.shots) await page.screenshot({ path: path.join(opt.shots, `${size}-city-${from.replaceAll(" ", "-")}.png`) });
      await emit("askClose");
      await page.waitForTimeout(150);
    }
    for (const name of ["Lantern", "Tiny door", "Fountain show"]) {
      await goTo("balcony");
      const stop = await look(page, NEAR);
      if (name === "Lantern") hovers("the stop", stop);
      await ask(name);
      const seen = await look(page, NEAR);
      hovers(name.toLowerCase(), seen);
      const moved = Math.hypot(...seen.drone.map((n, axis) => n - stop.drone[axis]));
      check(`${size}, ${name.toLowerCase()}: the drone has flown to it`, moved > MOVED, `${moved.toFixed(2)} m`);
      if (opt.shots) await page.screenshot({ path: path.join(opt.shots, `${size}-${name.replaceAll(" ", "-").toLowerCase()}.png`) });
    }
    check(`${size}: console`, problems.length === 0, problems.join(" | "));
  } finally {
    await browser.close();
  }
}

await Promise.all(opt.sizes.split(",").map(at));
process.exit(failed ? 1 : 0);
