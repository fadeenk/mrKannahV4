// Each use of the contact badge is the right step: the first shows the front with the picture, the next one the QR
// code, the next one the front again. By E, by a click or a tap on the badge or on the prompt, by the panel's button
// and by the places bar for the first step.
//
//   node design/office/next/badge-steps.mjs [--by E,tap] [--backend webgpu|webgl2] [--size 1280x720] [--shots <folder>]
// It needs the test server (dev.mjs). open-world.mjs says how to find Playwright.

import { mkdirSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    size: { type: "string", default: "1280x720" },
    by: { type: "string", default: "E,click,prompt,panel,places,tap,tapPrompt" },
    calm: { type: "boolean", default: false },
    shots: { type: "string" },
  },
});
const [width, height] = opt.size.split("x").map(Number);
if (opt.shots) mkdirSync(opt.shots, { recursive: true });

let failed = 0;
const check = (name, ok, detail) => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}  (${detail})`);
};

/** What the visitor sees of the badge: its side, and the words of the prompt, the panel and the screen reader. */
const state = (page) =>
  page.evaluate(() => {
    const { camera, scene } = window.officeWorld.context;
    const V = camera.position.constructor;
    const node = scene.getObjectByName("DYN_badge");
    // The group it hangs in once it was used: its printed front looks along +Z.
    const eye = new V().setFromMatrixPosition(camera.matrixWorld).sub(node.getWorldPosition(new V())).normalize();
    const turned = node.parent.getWorldDirection(new V()).dot(eye);
    const dialog = document.querySelector('[role="dialog"][aria-label="Contact badge"]');
    const prompt = [...document.querySelectorAll("button")].find((b) => b.tabIndex === -1 && b.querySelector("[class*=verb]"));
    const at = prompt.getBoundingClientRect();
    const panel = dialog?.getBoundingClientRect();
    const middle = camera.toWindow(node.getWorldPosition(new V()).project(camera));
    const view = document.querySelector("canvas").getBoundingClientRect();
    return {
      side: turned > 0.8 ? "front" : turned < -0.8 ? "code" : `between (${turned.toFixed(2)})`,
      open: dialog !== null,
      button: [...(dialog?.querySelectorAll("button") ?? [])].map((b) => b.textContent).find((t) => /code|details/.test(t)),
      figure: Boolean(dialog?.querySelector("figure img")),
      prompt: prompt.dataset.shown === "true" ? prompt.innerText.replace(/\s+/g, " ").trim() : null,
      covered: Boolean(panel && at.bottom > panel.top && at.right > panel.left),
      promptAt: [at.x + at.width / 2, at.y + at.height / 2],
      badgeAt: [view.left + ((middle.x + 1) / 2) * view.width, view.top + ((1 - middle.y) / 2) * view.height],
      said: document.querySelector("p[aria-live]").textContent,
      // The places bar has it only while its list is open.
      listed: [...document.querySelectorAll("nav li li button")].map((b) => b.textContent).find((t) => / Contact badge$/.test(t)),
    };
  });

/** Only a free mouse can reach the buttons on the page. */
const freeMouse = async (page) => {
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(300);
};
const turner = (page) => page.getByRole("dialog").getByRole("button", { name: /^(Show QR code|Back to contact details)$/ });
/** Each takes step `n`. */
const WAYS = {
  E: (page) => page.keyboard.press("e"),
  click: async (page, n) => {
    // The page holds the mouse until the panel opens: the first click means what glows, and a move would turn the view.
    if (n > 0) await page.mouse.move(...(await state(page)).badgeAt);
    await page.mouse.down();
    await page.mouse.up();
  },
  prompt: async (page, n) => {
    if (n === 0) await freeMouse(page);
    await page.mouse.click(...(await state(page)).promptAt);
  },
  panel: (page, n) => (n === 0 ? page.keyboard.press("e") : turner(page).click()),
  // The bar hides its list beside an open panel.
  places: (page, n) =>
    n === 0
      ? page.getByRole("navigation").getByRole("button", { name: "Pick up Contact badge", exact: true }).click()
      : turner(page).click(),
  tap: async (page) => page.touchscreen.tap(...(await state(page)).badgeAt),
  tapPrompt: async (page) => page.touchscreen.tap(...(await state(page)).promptAt),
};
const STEPS = [
  { side: "front", button: "Show QR code", figure: false },
  { side: "code", button: "Back to contact details", figure: true, said: "The badge shows its QR code." },
  { side: "front", button: "Show QR code", figure: false, said: "The badge shows its contact details." },
];

async function takeSteps(page, way, touch) {
  const key = touch ? "" : "E ";
  await page.evaluate(() => window.officeWorld.state.signals.emit("askPlace", "contact"));
  await page.waitForTimeout(3600);
  if (way === "places") {
    await freeMouse(page);
    await page.getByRole("button", { name: "Contact", exact: true }).click();
    await page.waitForTimeout(2500);
  }
  const before = await state(page);
  // The page takes the keys away from the prompt at the first touch.
  check(`${way}: the prompt before it`, /^(E )?Pick up Contact badge$/.test(before.prompt ?? ""), before.prompt);
  for (const [n, want] of STEPS.entries()) {
    try {
      await WAYS[way](page, n);
    } catch (error) {
      check(`${way}: step ${n + 1}`, false, error.message.split("\n")[0]);
      break;
    }
    await page.waitForTimeout(n === 0 ? 2600 : 1800);
    const now = await state(page);
    const right =
      now.side === want.side &&
      now.open &&
      now.button === want.button &&
      now.figure === want.figure &&
      now.prompt === key + want.button &&
      !now.covered &&
      (!want.said || now.said === want.said);
    const { promptAt, badgeAt, listed, ...words } = now;
    check(`${way}: step ${n + 1} shows the ${want.side}`, right, JSON.stringify(words));
    if (opt.shots) {
      const name = `badge-by-${way}-${n + 1}${opt.backend === "webgpu" ? "" : `-${opt.backend}`}.png`;
      await page.screenshot({ path: path.join(opt.shots, name) });
    }
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1500);
  const after = await state(page);
  const hangs = !after.open && after.side === "front" && (!after.listed || after.listed === "Pick up Contact badge");
  check(`${way}: Escape hangs it up, front out`, hangs, `${after.side}, ${after.open ? "open" : "closed"}, ${after.listed}`);
}

const ways = opt.by.split(",");
for (const touch of [false, true]) {
  const mine = ways.filter((w) => w.startsWith("tap") === touch);
  if (mine.length === 0) continue;
  const { browser, page, problems } = await openWorld({
    base: opt.base,
    backend: opt.backend,
    viewport: touch ? { width: 390, height: 844 } : { width, height },
    context: { ...(touch ? { hasTouch: true, isMobile: true } : {}), ...(opt.calm ? { reducedMotion: "reduce" } : {}) },
  });
  try {
    await page.getByRole("button", { name: "Enter" }).click();
    await page.waitForFunction(() => window.officeWorld.features.has("use"));
    for (const way of mine) await takeSteps(page, way, touch);
    check(`no problems in the console${touch ? " of the phone" : ""}`, problems.length === 0, problems.join(" | ") || "none");
  } finally {
    await browser.close();
  }
}
process.exit(failed ? 1 : 0);
