// Flies /office-next with real fingers on an emulated phone, several at once, and checks what happens.
//
//   node design/office/next/touch.mjs [--base http://localhost:3120] [--backend webgpu|webgl2]
//       [--device "Pixel 7" | "Pixel 7 landscape" | laptop]
// `laptop` has a mouse and a touch screen. open-world.mjs says how to point it at Playwright.
// Exits 1 when a check fails or the console has a problem.

import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    device: { type: "string", default: "Pixel 7" },
    query: { type: "string", default: "" },
  },
});

const spec = process.env.PLAYWRIGHT_MODULE;
const { devices } = await import(spec ? pathToFileURL(path.join(spec, "index.mjs")).href : "playwright");
const laptop = opt.device === "laptop";
const context = laptop ? { hasTouch: true, viewport: { width: 1280, height: 720 } } : devices[opt.device];
if (!context) throw new Error(`Playwright does not know the device "${opt.device}"`);

const { browser, page, problems } = await openWorld({
  base: opt.base,
  backend: opt.backend,
  query: opt.query,
  viewport: context.viewport,
  dpr: context.deviceScaleFactor,
  context,
});
const { width, height } = page.viewportSize();

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const n = (v) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

const read = () =>
  page.evaluate(() => {
    const { drone, ball } = window.officeWorld.state;
    return {
      drone: drone.position.toArray(),
      yaw: drone.yaw,
      pitch: drone.pitch,
      speed: drone.velocity.length(),
      ball: ball.position.toArray(),
    };
  });
const place = (at, yaw, pitch = 0) =>
  page.evaluate(([at, yaw, pitch]) => window.officeWorld.place(at, yaw, pitch), [at, yaw, pitch]);
const wait = (ms) => page.waitForTimeout(ms);

// Fingers. The browser gets the list of all that are down with every event, as from a real screen.
const cdp = await page.context().newCDPSession(page);
const down = new Map();
const send = (type) =>
  cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [...down].map(([id, [x, y]]) => ({ id, x, y })) });
const land = async (id, x, y) => {
  down.set(id, [x, y]);
  await send("touchStart");
};
const slide = async (id, x, y, steps = 6) => {
  const [fromX, fromY] = down.get(id);
  for (let i = 1; i <= steps; i++) {
    down.set(id, [fromX + ((x - fromX) * i) / steps, fromY + ((y - fromY) * i) / steps]);
    await send("touchMove");
    await wait(16);
  }
};
const lift = async (id) => {
  down.delete(id);
  // The browser lifts a finger that a move leaves out; "touchEnd" would lift the fingers that it lists.
  await send(down.size ? "touchMove" : "touchEnd");
};
const tap = async (x, y, ms = 60) => {
  await land(9, x, y);
  await wait(ms);
  await lift(9);
};
const middleOf = async (name) => {
  const box = await page.getByRole("button", { name }).boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
};
/** Where the ball is on the screen. */
const ballOnScreen = () =>
  page.evaluate(() => {
    const { ball, camera } = window.officeWorld.state;
    const p = camera.toWindow(ball.position.clone().project(camera));
    const box = document.querySelector("canvas").getBoundingClientRect();
    return [box.left + ((p.x + 1) / 2) * box.width, box.top + ((1 - p.y) / 2) * box.height];
  });
const controls = page.getByRole("group", { name: "Flight buttons" });
const finish = async () => {
  check("the console is clean", problems.length === 0, problems.join(" | "));
  await browser.close();
  console.log(failed ? `${failed} failed` : "all passed");
  process.exit(failed ? 1 : 0);
};

if (laptop) {
  await page.getByRole("button", { name: "Enter" }).click();
  await wait(300);
  check("a mouse alone shows no touch controls", (await controls.count()) === 0);
  await page.evaluate(() => document.exitPointerLock());
  await tap(700, 300);
  await wait(200);
  check("a touch brings them", (await controls.count()) === 1);
  check("a touch does not take the mouse", await page.evaluate(() => document.pointerLockElement === null));
  await page.mouse.click(700, 300);
  await wait(200);
  check("the mouse sends them away", (await controls.count()) === 0);
  const lit = () => page.evaluate(() => window.officeWorld.state.lamp);
  const seen = [await lit()];
  for (let i = 0; i < 2; i++) {
    await page.keyboard.down("f");
    await page.keyboard.down("f"); // The key repeats while it is held.
    await page.keyboard.up("f");
    await wait(100);
    seen.push(await lit());
  }
  check("F turns the headlight off, and again on", seen.join() === "true,false,true", seen.join());
  await finish();
}

// Thumbs rest here.
const LEFT = [width * 0.2, height * (height > width ? 0.72 : 0.62)];
const RIGHT = [width * 0.68, height * 0.4];

// Before Enter a finger does nothing.
const waiting = await read();
await land(1, ...LEFT);
await slide(1, LEFT[0], LEFT[1] - 60);
await wait(200);
await lift(1);
check("fingers wait for Enter", dist((await read()).drone, waiting.drone) < 0.01);
await page.getByRole("button", { name: "Enter" }).tap();
await wait(300);
check("the controls show", (await controls.count()) === 1);
const covered = await page.evaluate(() => {
  const h = document.querySelector("[class*=hintBar]").getBoundingClientRect();
  const crosses = (b) => b.width > 0 && b.left < h.right && b.right > h.left && b.top < h.bottom && b.bottom > h.top;
  return [...document.querySelectorAll("main nav, main header a, main button, main a")]
    .filter((el) => !el.closest("[class*=spot]") && crosses(el.getBoundingClientRect()))
    .map((el) => el.getAttribute("aria-label") ?? el.textContent);
});
check("the hints cover nothing", covered.length === 0, covered.join(", "));
check("Enter leaves the pointer free", await page.evaluate(() => document.pointerLockElement === null));

// The stick.
let from = await read();
await land(1, ...LEFT);
await slide(1, LEFT[0], LEFT[1] - 60);
await wait(500);
let now = await read();
check("the stick flies forward", now.drone[0] < from.drone[0] - 0.15, `${n(from.drone[0] - now.drone[0])} m`);
check("the stick does not turn", Math.abs(now.yaw - from.yaw) < 0.01);
await slide(1, -40, LEFT[1] - 60);
await wait(150);
check("it holds a finger that leaves the window", (await read()).speed > 0.4);
await lift(1);
await wait(1300);
check("it stops when the thumb lifts", (await read()).speed < 0.1, `${n((await read()).speed)} m/s`);

await page.evaluate(() => window.officeWorld.reset());
await land(1, ...LEFT);
await slide(1, LEFT[0] + 60, LEFT[1]);
await wait(400);
now = await read();
check("the stick flies sideways", now.drone[2] < waiting.drone[2] - 0.08, `${n(waiting.drone[2] - now.drone[2])} m`);
await lift(1);
// The longest free way in the room: a stick that stays held must not end at a wall, which stops the drone too.
const runway = () => place([4.1, 1.5, -1.4], Math.PI / 2);
await runway();
await land(1, ...LEFT);
await slide(1, LEFT[0], LEFT[1] - 60);
await wait(300);
down.clear();
await send("touchCancel");
await wait(1300);
check("it stops when the browser takes the touch", (await read()).speed < 0.1, `${n((await read()).speed)} m/s`);

// Looking, alone and while flying.
await page.evaluate(() => window.officeWorld.reset());
await wait(100);
from = await read();
await land(2, ...RIGHT);
await slide(2, RIGHT[0] + 70, RIGHT[1] - 40);
now = await read();
check("a drag on the right looks", now.yaw < from.yaw - 0.2 && now.pitch > from.pitch + 0.1, `${n(from.yaw)} to ${n(now.yaw)}`);
check("looking does not fly", dist(now.drone, from.drone) < 0.03);
await lift(2);
await runway();
await wait(100);
from = await read();
await land(1, ...LEFT);
await slide(1, LEFT[0], LEFT[1] - 60);
await land(2, ...RIGHT);
await slide(2, RIGHT[0] - 70, RIGHT[1], 12);
await wait(200);
now = await read();
check("two thumbs fly and look at once", now.speed > 0.5 && now.yaw > from.yaw + 0.2, `${n(now.speed)} m/s, ${n(now.yaw - from.yaw)} rad`);
await lift(2);
await wait(600);
check("the stick goes on when the other thumb lifts", (await read()).speed > 0.5, `${n((await read()).speed)} m/s`);
await lift(1);

// The buttons.
for (const [name, sign] of [["Fly up", 1], ["Fly down", -1]]) {
  await place([2.4, 1.2, -1.4], Math.PI / 2);
  await land(3, ...(await middleOf(name)));
  await wait(450);
  const rise = (await read()).drone[1] - 1.2;
  await lift(3);
  check(`"${name}" works`, rise * sign > 0.06, `${n(rise)} m`);
}
const top = async (boost) => {
  await runway();
  await land(1, ...LEFT);
  await slide(1, LEFT[0], LEFT[1] - 60);
  if (boost) await land(3, ...(await middleOf("Boost")));
  await wait(550);
  return (await read()).speed;
};
const plain = await top(false);
await lift(1);
const boosted = await top(true);
check('"Boost" flies faster', boosted > plain * 1.5, `${n(plain)} to ${n(boosted)} m/s`);
const [bx, by] = await middleOf("Boost");
from = await read();
await slide(3, bx - 80, by);
now = await read();
check("the thumb on a button looks too", now.yaw > from.yaw + 0.2 && now.speed > 0.6, `${n(now.yaw - from.yaw)} rad`);
await lift(3);
await lift(1);

// The headlight.
const lit = () => page.evaluate(() => window.officeWorld.state.lamp);
const wasLit = await lit();
await tap(...(await middleOf("Turn the headlight off")));
await wait(150);
const off = await lit();
const next = await page.getByRole("button", { name: "Turn the headlight on" }).count();
if (next) await tap(...(await middleOf("Turn the headlight on")));
await wait(150);
check(
  "a tap turns the headlight off, and the next one on",
  wasLit === true && off === false && next === 1 && (await lit()) === true,
  `${wasLit}, ${off}, ${await lit()}`,
);

// The ball: taps on both sides of the screen, then what must not count as a tap.
const rest = waiting.ball;
for (const [side, yaw] of [["left", Math.PI / 2 - 0.16], ["right", Math.PI / 2 + 0.16]]) {
  await page.evaluate(() => window.officeWorld.reset());
  await place([rest[0] + 1.1, 0.5, rest[2]], yaw, -0.3);
  await wait(500);
  const at = await ballOnScreen();
  await tap(...at);
  await wait(250);
  check(`a tap kicks the ball on the ${side}`, dist((await read()).ball, rest) > 0.05, `at ${at.map(Math.round)} of ${width}x${height}`);
}
const quiet = async (name, act) => {
  await page.evaluate(() => window.officeWorld.reset());
  await place([rest[0] + 1.1, 0.5, rest[2]], Math.PI / 2 + 0.16, -0.3);
  await wait(500);
  await act(await ballOnScreen());
  await wait(250);
  check(name, dist((await read()).ball, rest) < 0.01);
};
await quiet("a drag that ends where it began does not", async ([x, y]) => {
  await land(9, x, y);
  await slide(9, x + 30, y, 3);
  await slide(9, x, y, 3);
  await lift(9);
});
await quiet("a finger that rests on it does not", ([x, y]) => tap(x, y, 700));

// The page stays where it is, even when there is more of it below. The last swipe proves that it could move.
await page.evaluate(() => {
  const more = document.createElement("div");
  more.id = "more";
  more.style.cssText = "height: 2000px; background: #234";
  document.body.append(more);
});
const still = () =>
  page.evaluate(() => ({
    y: window.scrollY,
    scale: window.visualViewport.scale,
    text: String(window.getSelection()),
  }));
const swipe = async (x, y, by) => {
  await land(1, x, y);
  await slide(1, x, y + by, 10);
  await lift(1);
  await wait(120);
};
await swipe(...RIGHT, -160);
await swipe(...LEFT, -160);
await swipe(...(await middleOf("Fly up")), -120);
await land(1, width * 0.45, height * 0.5);
await land(2, width * 0.55, height * 0.5);
await Promise.all([slide(1, width * 0.2, height * 0.3), slide(2, width * 0.8, height * 0.7)]);
await lift(1);
await lift(2);
await tap(...RIGHT);
await tap(...RIGHT);
await tap(...LEFT, 900);
await wait(400);
const after = await still();
check("nothing scrolls, zooms or selects", after.y === 0 && after.scale === 1 && after.text === "", JSON.stringify(after));
await page.evaluate(() => (document.getElementById("more").style.cssText += "; position: fixed; inset: 0; z-index: 99; overflow: auto"));
await page.evaluate(() => (document.getElementById("more").innerHTML = '<div style="height: 6000px"></div>'));
await swipe(width / 2, height * 0.7, -160);
const moved = await page.evaluate(() => document.getElementById("more").scrollTop);
check("the same swipe does scroll another element", moved > 50, `${Math.round(moved)} px`);
await page.evaluate(() => document.getElementById("more").remove());

// Turning the phone while a thumb flies.
await runway();
await land(1, ...LEFT);
await slide(1, LEFT[0], LEFT[1] - 60);
await page.setViewportSize({ width: height, height: width });
await wait(1500);
const canvas = await page.evaluate(() => {
  const c = document.querySelector("canvas").getBoundingClientRect();
  return [Math.round(c.width), Math.round(c.height), window.innerWidth, window.innerHeight];
});
check("turning the phone lets go of the stick", (await read()).speed < 0.1, `${n((await read()).speed)} m/s`);
check("the view fills the turned screen", canvas[0] === canvas[2] && canvas[1] === canvas[3], canvas.join(" "));
await lift(1);
await page.setViewportSize({ width, height });
await wait(200);

// Targets, and the way out of the way of a panel.
const small = await page.evaluate(() =>
  [...document.querySelectorAll("main a, main button")]
    .map((el) => [el.getAttribute("aria-label") ?? el.textContent, el.getBoundingClientRect()])
    .filter(([, r]) => r.width > 0 && (r.width < 44 || r.height < 44))
    .map(([name, r]) => `${name} ${Math.round(r.width)}x${Math.round(r.height)}`),
);
check("every target has 44 pixels", small.length === 0, small.join(", "));
await page.evaluate(() => window.officeWorld.state.signals.emit("panel", "touch-check"));
await wait(100);
const hidden = (await controls.count()) === 0;
await page.evaluate(() => window.officeWorld.state.signals.emit("panel", null));
await wait(100);
check("the controls leave for a panel and come back", hidden && (await controls.count()) === 1);

await finish();
