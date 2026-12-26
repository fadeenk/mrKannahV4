// The skins on the landing pad: locked at first, and open for good after five goals (the soccer ball) and after the seven
// Dragon Balls (the six others). They are on the drone when the visitor picks one, and still open on the next visit.
// There two of them do not load. coat.mjs looks at the coat that the drone starts in.
//
//   node design/office/next/skins.mjs [--base http://localhost:3120] [--backend webgpu|webgl2]
//     [--hand mouse|keys|touch|voice] [--calm] [--refuse] [--shots <folder>]
// --calm asks for less motion, --refuse is a browser that stores nothing. open-world.mjs says how to point it at
// Playwright. Exits 1 when a check fails or the console has a problem.

import { mkdirSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    hand: { type: "string", default: "mouse" },
    calm: { type: "boolean", default: false },
    refuse: { type: "boolean", default: false },
    shots: { type: "string" },
  },
});
const touch = opt.hand === "touch";
if (opt.shots) mkdirSync(opt.shots, { recursive: true });
const DRAGON = ["Summon the dragon", "Find the seven Dragon Balls to summon the dragon."];
const GOALS = ["Score 5 goals", "Score 5 goals in one visit to unlock it."];
const SKINS = [
  ["soccer", "Soccer ball", GOALS],
  ["scales", "Golden dragon scales"],
  ["amber", "Dragon Ball amber"],
  ["galaxy", "Spiral galaxy"],
  ["neon", "Las Vegas neon"],
  ["embers", "Embers in black rock"],
  ["chrome", "Liquid chrome"],
];

const { browser, page, problems } = await openWorld({
  base: opt.base,
  backend: opt.backend,
  viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 720 },
  context: { ...(touch ? { hasTouch: true, isMobile: true } : {}), ...(opt.calm ? { reducedMotion: "reduce" } : {}) },
  before: async (page) => {
    if (opt.refuse)
      await page.addInitScript(() =>
        Object.defineProperty(window, "localStorage", {
          get() {
            throw new DOMException("The operation is insecure.", "SecurityError");
          },
        }),
      );
  },
});
const watch = setTimeout(async () => {
  console.log("STOPPED: too long");
  await browser.close();
  process.exit(1);
}, 150_000);
let failed = 0;
let done = false;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const comes = (what, arg, timeout = 8000) =>
  page.waitForFunction(what, arg, { timeout, polling: "raf" }).then(
    () => true,
    () => false,
  );
const shot = async (name) => opt.shots && page.screenshot({ path: path.join(opt.shots, `${name}-${opt.backend}-${opt.hand}.png`) });
const radio = (id) => page.locator(`input[type=radio][value="${id}"]`);
const isOpen = async (id) => (await radio(id).getAttribute("aria-disabled")) === null;
/** The line over the skins that open together with this one. */
const lineOf = (id) => page.locator(`fieldset:has(input[value="${id}"]) [role=status]`);
/** A line of news over the view, and for a screen reader. */
const newsComes = (begins, timeout) =>
  comes((begins) => [...document.querySelectorAll("p[aria-hidden=true]")].some((p) => p.textContent.startsWith(begins)), begins, timeout);
/** Rolls the ball over the line, until the page counts so many goals. */
const score = async (upTo) => {
  for (let goals = await page.evaluate(() => window.officeWorld.state.goals); goals < upTo; goals++) {
    await page.evaluate(() => {
      const { ball } = window.officeWorld.state;
      ball.position.set(2.68, ball.radius, -0.85);
      ball.velocity.set(0, 0, 2.4);
      ball.resting = false;
    });
    if (!(await comes((g) => window.officeWorld.state.goals > g, goals, 5000))) check(`goal ${goals + 1} counts`, false);
  }
};
const pick = async (id) => {
  const tile = page.locator(`label:has(input[value="${id}"])`);
  // A place on the screen and not the element: Playwright does not press what says that it is off.
  const middle = async () => {
    await tile.evaluate((e) => e.scrollIntoView({ block: "center" }));
    const box = await tile.boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  if (opt.hand === "mouse") await page.mouse.click(...(await middle()));
  // Voice software presses the control that has the spoken name.
  else if (opt.hand === "voice") await radio(id).evaluate((e) => e.click());
  else if (touch) await page.touchscreen.tap(...(await middle()));
  else {
    // The arrows walk through the group, as a visitor with the keys does it.
    for (let i = 0; i < 14; i++) {
      if (await radio(id).evaluate((e) => e === document.activeElement)) return;
      await page.keyboard.press("ArrowDown");
    }
    check(`the arrows reach ${id}`, false);
  }
};
const wears = () =>
  page.evaluate(() => {
    const { scene } = window.officeWorld.context;
    const shell = scene.getObjectByName("BODY_DroneShell");
    const on = [];
    shell.parent.traverse((o) => o.name.startsWith("Skin:") && o.visible && on.push(o.name.slice(5)));
    return `${shell.visible ? "plain" : ""}${on.join()}`;
  });
const said = () => page.locator('[role="status"]').allInnerTexts().then((all) => all.map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean));
const land = async () => {
  await comes(() => window.officeWorld.features.get("landing") && window.officeWorld.features.get("use") && window.officeWorld.features.get("hunt"), null, 40_000);
  await page.evaluate(() => window.officeWorld.place([3.05, 1.12, -1.75], 0.1, -0.1));
  await page.waitForTimeout(500);
  await page.evaluate(() => window.officeWorld.state.signals.emit("askUse", "landing_pad"));
  const ok = await comes(() => window.officeWorld.features.get("landing").flight.phase === "standing" && document.querySelector("[role=dialog] fieldset"), null, 15_000);
  if (!ok) check("the drone stands on the pad", false);
};

try {
  const enter = page.getByRole("button", { name: "Enter" });
  await (touch ? enter.tap() : enter.click());
  await land();

  // 1. Locked. The arrows put on each plain colour on their way to the skins.
  const plain = opt.hand === "keys" ? "graphite" : "white";
  if (opt.hand === "keys") await radio("white").focus();
  for (const [id, name, [opens, how] = DRAGON] of SKINS) {
    const named = await page.getByRole("radio", { name: `${name} Locked. ${opens}`, exact: true }).count();
    const off = await radio(id).getAttribute("aria-disabled");
    if (named !== 1 || off !== "true") check(`${name} says its name, locked, and what opens it`, false, `${named} ${off}`);
    await pick(id);
    await page.waitForTimeout(60);
    const answer = await lineOf(id).innerText();
    const state = [await wears(), await radio(id).isChecked(), await radio(plain).isChecked()].join();
    check(`${name} stays locked and says why`, state === "plain,false,true" && answer === `${name} is locked. ${how}`, `${state} "${answer}"`);
  }
  if (opt.hand === "keys") {
    await page.keyboard.press("Space");
    check("Space on a locked skin changes nothing", (await wears()) === "plain" && (await radio(plain).isChecked()));
  }
  await shot("locked");

  // 2. Five goals, with the panel open.
  const kept = () =>
    page.evaluate(() => {
      try {
        return JSON.stringify({ ...localStorage });
      } catch {
        return "refused";
      }
    });
  // The browser lists them in an order of its own.
  const sorted = (facts) => JSON.stringify(Object.entries(facts).sort());
  const added = async (fact, from) => opt.refuse || sorted({ ...JSON.parse(from), ...fact }) === sorted(JSON.parse(await kept()));
  const atFirst = await kept();
  await score(4);
  check("four goals open nothing", !(await isOpen("soccer")) && (await kept()) === atFirst);
  const party = await page.evaluate(() => window.officeWorld.features.has("party"));
  await score(5);
  await page.waitForTimeout(100);
  check("the fifth goal opens the soccer skin at once, and no other", (await isOpen("soccer")) && !(await isOpen("scales")));
  check("the browser keeps that one fact more", await added({ "office-goals": "scored" }, atFirst), `${atFirst} -> ${await kept()}`);
  const GIFT = "You unlocked the soccer skin for your drone. Pick it on the landing pad.";
  if (!party) {
    check("the page says nothing before the party", !(await said()).includes(GIFT));
    // The feature that starts it is not in this version.
    await page.evaluate(() => window.officeWorld.state.signals.emit("party", true));
  }
  check("the page says it when the party begins", await newsComes(GIFT, 12_000));
  check("a screen reader hears it", (await said()).includes(GIFT));
  await shot("scored");
  if (!party) await page.evaluate(() => window.officeWorld.state.signals.emit("party", false));

  // 3. The seven balls.
  const before = await kept();
  await page.evaluate(() => {
    const hunt = window.officeWorld.features.get("hunt");
    for (const orb of hunt.orbs) {
      orb.place ??= hunt.orbs[3].place;
      hunt.find(orb);
    }
  });
  await page.waitForTimeout(100);
  check("the open panel has the dragon's skins at once", await isOpen("galaxy"));
  check("their names are plain now", (await page.getByRole("radio", { name: "Spiral galaxy", exact: true }).count()) === 1);
  check("the browser keeps one fact more", await added({ "office-dragon": "came" }, before), `${before} -> ${await kept()}`);
  check("the page says it when the dragon rises", await newsComes("The dragon unlocked its skins", 12_000));
  check("a screen reader hears it", (await said()).some((t) => t.startsWith("The dragon unlocked its skins for your drone.")));
  await shot("gift");

  // 4. Every skin.
  if (opt.hand === "keys") await radio("white").focus();
  for (const [id, name] of SKINS) {
    const from = Date.now();
    await pick(id);
    const on = await comes((id) => window.officeWorld.context.scene.getObjectByName("BODY_DroneShell").parent.getObjectByName(`Skin:${id}`)?.visible, id, 25_000);
    const took = Date.now() - from;
    const words = await said();
    check(`${name} is on the drone`, on && (await wears()) === id && (await radio(id).isChecked()) && words.includes(`The drone is now ${name}.`), `${took} ms, ${await wears()}`);
  }
  await page.waitForTimeout(900);
  await shot("open");
  if (opt.hand === "keys") await page.keyboard.press("ArrowUp");
  else await pick("galaxy");
  const last = await wears();

  // 5. The skin flies with the drone, and a plain colour takes it off again.
  const off = page.getByRole("button", { name: "Take off" });
  await (touch ? off.tap() : opt.hand === "keys" ? off.press("Enter") : off.click());
  await comes(() => window.officeWorld.features.get("landing").flight.phase === "away", null, 12_000);
  check("the skin stays on in the air", (await wears()) === last && last !== "plain", last);
  await shot("flight");
  await land();
  if (opt.hand === "keys") await radio("galaxy").focus();
  await (opt.hand === "keys" ? radio("orange").press("Space") : pick("orange"));
  await page.waitForTimeout(80);
  check("a plain colour takes the skin off", (await wears()) === "plain" && (await radio("orange").isChecked()));

  // 6. The next visit. The names of these files come from the test server (dev.mjs).
  let refused = 0;
  await page.route(/skins_(scales|amber)_ts/, async (route) => {
    refused++;
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.abort();
  });
  await page.reload({ waitUntil: "load" });
  const again = page.getByRole("button", { name: "Enter" });
  await again.waitFor({ timeout: 40_000 });
  await (touch ? again.tap({ timeout: 40_000 }) : again.click({ timeout: 40_000 }));
  await land();
  const open = [await isOpen("scales"), await isOpen("soccer")];
  check(opt.refuse ? "a browser that stores nothing has them locked again" : "the next visit has them open", open.every((is) => is !== opt.refuse), open.join());
  const first = opt.refuse ? "white" : "orange";
  check(`the drone starts in ${first}`, (await wears()) === "plain" && (await radio(first).isChecked()));

  // 7. Two skins that do not load, one picked while the other is on its way.
  if (!opt.refuse) {
    await page.evaluate(() => {
      const { signals } = window.officeWorld.state;
      signals.emit("askAct", "paint:scales");
      setTimeout(() => signals.emit("askAct", "paint:amber"), 100);
    });
    const words = "Dragon Ball amber did not load. Check your connection, then pick it again.";
    const told = await comes((w) => [...document.querySelectorAll("[role=dialog] [role=status]")].some((line) => line.textContent === w), words);
    await page.waitForTimeout(1500);
    const left = await lineOf("amber").innerText();
    if (refused === 0) console.log("skip  two skins that do not load: this part needs the test server (dev.mjs)");
    else check("two skins that do not load give way to the last coat", told && left === words && (await wears()) === "plain" && (await radio(first).isChecked()), left);
    for (const [i, text] of [...problems.entries()].reverse()) if (/the skin "(scales|amber)" did not load/.test(text)) problems.splice(i, 1);
  } else {
    // 8. A party that does not load: its line about lost things comes in the same moment, and must not cover the news.
    const loseParty = () => page.evaluate(() => window.officeWorld.state.signals.emit("lost", "party"));
    if (party) await loseParty();
    await score(5);
    if (!party) await loseParty();
    check("without a party the page says at once that the soccer skin is open", (await newsComes(GIFT, 2000)) && (await isOpen("soccer")));
    await page.waitForTimeout(500);
    check("and a screen reader hears it", (await said()).includes(GIFT), (await said()).join(" | "));
  }
  done = true;
} catch (error) {
  console.log("STOPPED", String(error).slice(0, 600));
} finally {
  clearTimeout(watch);
  check("the console is clean", problems.length === 0, JSON.stringify(problems).slice(0, 1500));
  await browser.close();
  if (!done) failed++;
  console.log(failed ? `${failed} failed` : "all passed", opt.backend, opt.hand);
  process.exitCode = failed ? 1 : 0;
}
