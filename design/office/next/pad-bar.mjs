// The Take off bar of the landing pad's panel: at the very bottom, over the full width, with nothing under it, and
// every coat scrolls and takes the focus clear of it. A locked one says why it stays off, in view.
//
//   node design/office/next/pad-bar.mjs [--base http://localhost:3120] [--backend webgpu|webgl2]
//     [--device phone,sideways,desktop] [--shots <folder>]
// It looks at each size with every skin locked, and again when all are open. The numbers are the edges of the boxes, in
// page pixels. open-world.mjs says how to point it at Playwright. Exits 1 when a check fails or the console has a
// problem.

import { mkdirSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    device: { type: "string", default: "phone,sideways,desktop" },
    shots: { type: "string" },
  },
});
if (opt.shots) mkdirSync(opt.shots, { recursive: true });
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const NONE = { top: 0, right: 0, bottom: 0, left: 0 };
const FINGERS = { hasTouch: true, isMobile: true };
/** Each size of the window, and where it has them the bars and the notch of the system that lie over the page. */
const DEVICES = {
  phone: {
    context: FINGERS,
    sizes: [
      [360, 640],
      [360, 800],
      [390, 844, { ...NONE, top: 59, bottom: 34 }],
      [412, 915],
      [412, 915, { ...NONE, bottom: 24 }],
      [430, 932],
    ],
  },
  sideways: {
    context: FINGERS,
    sizes: [
      [640, 360],
      [844, 390, { ...NONE, left: 59, right: 59, bottom: 21 }],
      [915, 412],
      [932, 430],
    ],
  },
  desktop: {
    context: {},
    sizes: [
      [1280, 720],
      [1920, 1080],
      [1280, 480],
      [1000, 400],
    ],
  },
};

/** The boxes of the panel, its bar and its coats. `under`: also what shows over the place of the bar. */
const look = (page, under = false) =>
  page.evaluate((under) => {
    const panel = document.querySelector("[role=dialog]");
    const edges = (e) => {
      const { top, right, bottom, left } = e.getBoundingClientRect();
      return { top, right, bottom, left };
    };
    const button = [...panel.querySelectorAll("button")].find((b) => b.textContent.trim() === "Take off");
    // The bar is what the button stands in, up to the panel or its scrolling text.
    let bar = button;
    while (bar.parentElement !== panel && getComputedStyle(bar.parentElement).overflowY !== "auto") bar = bar.parentElement;
    const text = [...panel.children].find((e) => getComputedStyle(e).overflowY === "auto");
    const last = [...panel.querySelectorAll("label")].at(-1);
    const [box, barBox] = [edges(panel), edges(bar)];
    const strangers = new Set();
    if (under)
      for (let y = barBox.top + 2; y < box.bottom; y += 4)
        for (let x = box.left + 20; x < box.right - 20; x += 24) {
          const top = document.elementFromPoint(x, y);
          if (!bar.contains(top)) strangers.add(`${top?.closest("label")?.textContent ?? top?.className} at ${Math.round(y)}`);
        }
    const at = document.activeElement?.closest("label");
    const answer = panel.querySelector("[role=status] strong");
    /** A line of it that something else covers, or that scrolled away. */
    const covered = (e) =>
      [...e.getClientRects()].some(({ left, right, top, bottom }) => [left + 2, right - 2].some((x) => !e.contains(document.elementFromPoint(x, (top + bottom) / 2))));
    const words = answer && document.createRange();
    words?.selectNodeContents(answer);
    return {
      panel: box,
      bar: barBox,
      button: edges(button),
      ground: getComputedStyle(bar).backgroundColor,
      strangers: [...strangers],
      last: { ...edges(last), name: last.querySelector("input").value },
      focus: at ? { ...edges(at), name: at.querySelector("input").value, locked: at.dataset.locked === "true" } : null,
      answer: answer && { ...edges(answer.parentElement), about: answer.textContent, covered: covered(answer) || edges(words).right > box.right - 8 },
      wide: text.scrollWidth - text.clientWidth,
    };
  }, under);

const n = (v) => String(Math.round(v * 10) / 10);
const near = (a, b) => Math.abs(a - b) <= 1.01;

/** Every size of a device, with the skins as they are now. */
async function sizesOf(page, cdp, device, state) {
  for (const [width, height, free = NONE] of DEVICES[device].sizes) {
    const what = `${width}x${height}${free === NONE ? "" : ` with ${free.bottom} px of home bar`}, ${state}`;
    const { top, right, bottom, left } = free;
    await cdp.send("Emulation.setSafeAreaInsetsOverride", {
      insets: { top, topMax: top, right, rightMax: right, bottom, bottomMax: bottom, left, leftMax: left },
    });
    await page.setViewportSize({ width, height });
    for (const [to, name] of [
      [0, "top"],
      [0.4, "middle"],
      [1, "end"],
    ]) {
      await page.evaluate(async (to) => {
        const text = [...document.querySelector("[role=dialog]").children].find((e) => getComputedStyle(e).overflowY === "auto");
        text.scrollTo(0, to * text.scrollHeight);
        await new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)));
      }, to);
      const it = await look(page, true);
      const wrong = [
        !near(it.bar.bottom, it.panel.bottom) && `it ends at ${n(it.bar.bottom)} and the panel at ${n(it.panel.bottom)}`,
        !(near(it.bar.left, it.panel.left) && near(it.bar.right, it.panel.right)) &&
          `it goes from ${n(it.bar.left)} to ${n(it.bar.right)}, the panel from ${n(it.panel.left)} to ${n(it.panel.right)}`,
        !/^rgb\(/.test(it.ground) && `its ground is ${it.ground}`,
        it.strangers.length > 0 && `there also shows ${it.strangers.slice(0, 2).join(", ")}`,
        it.button.bottom > height - free.bottom - 6 && `its button ends at ${n(it.button.bottom)}`,
      ].filter(Boolean);
      check(`${what}, at the ${name}: a solid bar at the bottom, over the full width, and nothing else there`, wrong.length === 0, wrong.join("; "));
      if (opt.shots && name !== "middle")
        await page.screenshot({ path: path.join(opt.shots, `bar-${width}x${height}-${free.bottom}-${state}-${name}.png`) });
      if (name !== "end") continue;
      const edges = `panel ${n(it.panel.top)} to ${n(it.panel.bottom)}, bar ${n(it.bar.top)} to ${n(it.bar.bottom)}, button to ${n(it.button.bottom)}, ${it.last.name} to ${n(it.last.bottom)}`;
      check(`${what}: the last skin is clear of it`, it.last.bottom <= it.bar.top && it.last.top >= it.panel.top, edges);
      check(`${what}: nothing is wider than the panel`, it.wide <= 0, it.wide > 0 ? `${it.wide} px` : "");
    }

    // The arrows walk through every coat, down and back up.
    const radios = page.locator("[role=dialog] input[type=radio]");
    await radios.first().focus();
    const count = await radios.count();
    const [hidden, silent, seen] = [[], [], new Set()];
    for (const key of ["ArrowDown", "ArrowUp"])
      for (let i = 0; i < count - 1; i++) {
        await page.keyboard.press(key);
        const { focus, bar, panel, answer } = await look(page);
        seen.add(focus?.name);
        if (opt.shots && key === "ArrowUp" && focus?.locked && ["soccer", "embers"].includes(focus.name)) {
          // The answer fades in.
          await page.waitForTimeout(450);
          await page.screenshot({ path: path.join(opt.shots, `bar-${width}x${height}-${free.bottom}-${state}-asked-${focus.name}.png`) });
        }
        // The ring around the tile needs 4 px.
        if (focus?.locked && (!answer || answer.covered || (answer.bottom + 4 > focus.top && answer.top < focus.bottom)))
          silent.push(`${key} ${focus.name}: ${answer ? `"${answer.about}" ${n(answer.top)} to ${n(answer.bottom)}, the skin from ${n(focus.top)}` : "no answer"}`);
        if (!focus || focus.bottom + 4 > bar.top || focus.top - 4 < panel.top)
          hidden.push(`${key} ${focus?.name} ${n(focus?.top)} to ${n(focus?.bottom)}, bar ${n(bar.top)}`);
      }
    check(`${what}: every coat that takes the focus is clear of it`, hidden.length === 0 && seen.size === count, hidden.slice(0, 3).join("; "));
    if (state === "locked") check(`${what}: a locked skin says in view why it stays off`, silent.length === 0, silent.slice(0, 3).join("; "));
  }
}

for (const device of opt.device.split(",")) {
  const { context, sizes } = DEVICES[device];
  const { browser, page, problems } = await openWorld({
    base: opt.base,
    backend: opt.backend,
    viewport: { width: sizes[0][0], height: sizes[0][1] },
    context,
  });
  try {
    const enter = page.getByRole("button", { name: "Enter" });
    await (context.hasTouch ? enter.tap() : enter.click());
    await page.waitForFunction(() => ["landing", "use"].every((f) => window.officeWorld.features.get(f)), null, { timeout: 40_000 });
    await page.evaluate(() => window.officeWorld.place([3.05, 1.12, -1.75], 0.1, -0.1));
    await page.waitForTimeout(400);
    await page.evaluate(() => window.officeWorld.state.signals.emit("askUse", "landing_pad"));
    await page.waitForFunction(
      () => window.officeWorld.features.get("landing").flight.phase === "standing" && document.querySelector("[role=dialog] fieldset"),
      null,
      { timeout: 20_000 },
    );
    const cdp = await page.context().newCDPSession(page);
    await sizesOf(page, cdp, device, "locked");
    await page.evaluate(() => {
      const { signals } = window.officeWorld.state;
      for (let total = 1; total <= 7; total++) signals.emit("found", { stars: total, total });
      for (let goals = 1; goals <= 5; goals++) signals.emit("goal", goals);
    });
    check("every skin is open now", (await page.locator("[role=dialog] [data-locked=true]").count()) === 0);
    await sizesOf(page, cdp, device, "open");
    check(`the console is clean, ${device}`, problems.length === 0, problems.length ? JSON.stringify(problems).slice(0, 600) : "");
  } catch (error) {
    check(`${device} runs to its end`, false, String(error).slice(0, 600));
  } finally {
    await browser.close();
  }
}
console.log(failed ? `${failed} failed` : "all passed", opt.backend, opt.device);
process.exit(failed ? 1 : 0);
