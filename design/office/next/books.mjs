import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { SHELF_BOOKS } from "../../../src/data/bookshelf.ts";
import { openWorld } from "./open-world.mjs";

const INPUTS = ["mouse", "free", "keys", "touch"];
const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    input: { type: "string" },
    shots: { type: "string" },
  },
});

if (!opt.input) {
  const parts = INPUTS.map(
    (input) =>
      new Promise((done) => {
        const part = spawn(process.execPath, ["--no-warnings", fileURLToPath(import.meta.url), ...process.argv.slice(2), "--input", input]);
        let said = "";
        for (const out of [part.stdout, part.stderr]) out.on("data", (text) => (said += text));
        part.on("close", (code) => {
          console.log(`---- ${input}\n${said.trimEnd()}`);
          done(code);
        });
      }),
  );
  process.exit((await Promise.all(parts)).some((code) => code !== 0) ? 1 : 0);
}

const touch = opt.input === "touch";
const { browser, page, problems } = await openWorld({
  base: opt.base,
  backend: opt.backend,
  viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 720 },
  dpr: touch ? 2 : 1,
  context: touch ? { hasTouch: true, isMobile: true } : {},
});
page.setDefaultTimeout(4000);
const started = Date.now();

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const wait = (ms) => page.waitForTimeout(ms);
const until = (test, arg, timeout = 4000) =>
  page.waitForFunction(test, arg, { timeout }).then(
    () => true,
    () => false,
  );
const shot = async (name) => {
  if (!opt.shots) return;
  mkdirSync(opt.shots, { recursive: true });
  await page.screenshot({ path: `${opt.shots}/books_${opt.backend}_${opt.input}_${name}.png` });
};

const HOVER = { top: [3.21, 1.64, -2.12], middle: [3.05, 1.3, -2.12], low: [3.38, 1.0, -2.12] };
const BOOKS = SHELF_BOOKS.map(({ id, title, at, half }) => ({
  id: `book-${id}`,
  title,
  row: at[1] > 1.6 ? "top" : at[1] > 1.2 ? "middle" : "low",
  front: [at[0], at[1], at[2] + half[2]],
  half: half[0],
}));
const book = (id) => BOOKS.find((b) => b.id === `book-${id}`);

const enter = page.getByRole("button", { name: "Enter" });
await (touch ? enter.tap() : enter.click());
const shelf = await until(() => window.officeWorld.context.scene.getObjectByName("DYN_robot"), null, 30_000);
if (!shelf) throw new Error("The shelf did not load");
await page.evaluate((rest) => {
  const { signals } = window.officeWorld.state;
  Object.assign(window, { near: null, panel: null, flying: null, arrived: null, nears: 0, rest });
  for (const name of ["near", "panel", "flying", "arrived"]) signals.on(name, (v) => (window[name] = v));
  signals.on("near", () => window.nears++);
  window.bare = 0;
  const next = () => {
    if (!document.querySelector('[role="dialog"]')) window.bare++;
    requestAnimationFrame(next);
  };
  next();
}, null);
await wait(400);

const mouse = { x: 640, y: 360 };
const move = async (x, y, steps = 4) => {
  Object.assign(mouse, { x, y });
  await page.mouse.move(x, y, { steps });
};
const read = (name) => page.evaluate((n) => window[n], name);
const said = () => page.evaluate(() => document.querySelector('button[class*="prompt"][data-shown="true"]')?.textContent ?? null);
const title = () => page.evaluate(() => document.querySelector("#object-panel-title")?.textContent ?? null);
const onScreen = (at) =>
  page.evaluate((at) => {
    const { camera } = window.officeWorld.state;
    const p = camera.toWindow(camera.position.clone().set(...at).project(camera));
    return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight];
  }, at);

const steady = () =>
  until(
    () => {
      const { camera } = window.officeWorld.state;
      const now = camera.matrixWorldInverse.clone().premultiply(camera.projectionMatrix).elements;
      const before = window.lastPicture ?? now.map(() => 0);
      window.lastPicture = now;
      window.stood = Math.max(...now.map((n, i) => Math.abs(n - before[i]))) < 0.0004 ? (window.stood ?? 0) + 1 : 0;
      if (window.stood < 5) return false;
      window.stood = 0;
      return true;
    },
    null,
    2500,
  );

const ARRIVAL = [[3.29, 1.4, -1.55], 0, -0.1];
const place = async (at, yaw, pitch) => {
  await page.evaluate(
    ([at, yaw, pitch]) => {
      window.officeWorld.reset();
      window.officeWorld.place(at, yaw, pitch);
    },
    [at, yaw, pitch],
  );
  await steady();
};
const arrive = async () => {
  await page.evaluate(() => void (window.arrived = null));
  if (touch) {
    const bar = page.locator("nav > ul > li > button", { hasText: "Books" }).first();
    if ((await bar.getAttribute("aria-expanded")) === "true") await bar.tap();
    await bar.tap();
  } else await page.keyboard.press("7");
  if (!(await until(() => window.arrived === "books" && window.flying === null, null, 9000))) throw new Error("no arrival at Books");
  await steady();
};
const hover = (row) => place(HOVER[row], 0, -0.05);

const lookAt = async (at, within) => {
  for (let i = 0; i < 8; i++) {
    const [right, down] = await page.evaluate((at) => {
      const { camera } = window.officeWorld.state;
      const p = camera.position.clone().set(...at).applyMatrix4(camera.matrixWorldInverse);
      return [Math.atan2(p.x, -p.z), Math.atan2(-p.y, -p.z)];
    }, at);
    if (Math.hypot(right, down) < within) return true;
    await move(mouse.x + Math.round(right / 0.0021), mouse.y + Math.round(down / 0.0021));
    await steady();
  }
  return false;
};
const isNear = (id) => until((v) => window.near === v, id, 900);
const stepTo = async (id) => {
  const count = BOOKS.length + 1;
  const order = [...BOOKS.map((b) => b.id), "bookshelf"];
  const from = order.indexOf(await read("near"));
  const ahead = (order.indexOf(id) - from + count) % count;
  const key = from < 0 || ahead <= count / 2 ? "x" : "z";
  for (let i = 0; i <= count && (await read("near")) !== id; i++) {
    await page.keyboard.press(key);
    await wait(60);
  }
  await wait(80);
};

const CHOOSE = {
  mouse: async ({ front, half }) => {
    const eye = await page.evaluate((z) => window.officeWorld.state.camera.position.z - z, front[2]);
    return lookAt(front, Math.min(0.02, (half * 0.5) / eye));
  },
  free: async ({ front }) => {
    await move(...(await onScreen(front)), 2);
    return true;
  },
  keys: async ({ id }) => {
    await stepTo(id);
    return true;
  },
  touch: async () => true,
};
let met = "";
const open = async ({ front }) => {
  if (touch) {
    const at = await onScreen(front);
    met = await page.evaluate(([x, y]) => {
      const it = document.elementFromPoint(x, y);
      return it?.tagName === "CANVAS" ? "" : `the finger met ${it?.closest("button")?.outerHTML.slice(0, 90) ?? it?.tagName}`;
    }, at);
    await page.touchscreen.tap(...at);
  }
  else if (opt.input === "keys") await page.keyboard.press("e");
  else {
    await page.mouse.down();
    await page.mouse.up();
  }
};
const close = async () => {
  if ((await read("panel")) === null) return;
  if (touch) await page.getByRole("dialog").getByRole("button", { name: "Close" }).tap();
  else await page.keyboard.press(opt.input === "free" ? "Escape" : "e");
  await until(() => window.panel === null);
};
const closeAtRest = async () => {
  await until(() => window.panel !== null && window.flying === null);
  await close();
  await wait(150);
};
const held = () => page.evaluate(() => document.pointerLockElement !== null);

const takeOut = async (from, it) => {
  if (opt.input === "mouse" && !(await until(() => document.pointerLockElement !== null, null, 1500))) {
    check(`${from}: the page holds the mouse`, false);
    return;
  }
  const aimed = await CHOOSE[opt.input](it);
  const chosen = touch || (await isNear(it.id));
  const prompt = touch ? null : await said();
  await open(it);
  const opened = await until((v) => document.querySelector("#object-panel-title")?.textContent === v, it.title, 2500);
  const name = touch || prompt?.includes(it.title);
  const why = [
    aimed ? "" : "the view never rested on it",
    chosen ? "" : `the choice stayed at ${await read("near")}`,
    name ? "" : `the prompt said ${prompt}`,
    opened ? "" : `opened ${await title()}`,
    met,
  ];
  check(`${from}: ${it.title}`, aimed && chosen && name && opened && !met, why.filter(Boolean).join(", "));
};

const more = {
  mouse: async () => {
    const [a, b] = [book("myth-of-the-goddess"), book("world-mythology")];
    await hover("middle");
    await lookAt(a.front, 0.006);
    await isNear(a.id);
    await open(a);
    await closeAtRest();
    const kept = await isNear(a.id);
    await until(() => document.pointerLockElement !== null, null, 1500);
    await lookAt(b.front, 0.006);
    check("after a book was open, a small look goes on to its neighbour", kept && (await isNear(b.id)), `${await read("near")}`);
    await shot("neighbour");

    await wait(900);
    const lit = await page.evaluate(() =>
      window.officeWorld.state.levels.hint.lit.map(({ object, strength }) => ({ id: object.id, strength })),
    );
    check("the green light is on the chosen book alone", lit.length === 1 && lit[0].id === b.id && lit[0].strength > 0.5, JSON.stringify(lit));

    await hover("top");
    const [left, right] = [book("elegant-puzzle"), book("your-money-or-your-life")];
    await lookAt([(left.front[0] + left.half + right.front[0] - right.half) / 2, left.front[1], left.front[2]], 0.0015);
    await wait(500);
    await page.evaluate(() => void (window.nears = 0));
    for (let i = 0; i < 30; i++) {
      await move(mouse.x + (i % 2 ? 1 : -1), mouse.y, 1);
      await wait(70);
    }
    const changes = await read("nears");
    check("on the edge between two books the choice stands still", changes <= 1 && /elegant|money/.test(await read("near")), `${changes} changes`);
  },
  free: async () => {
    const [a, b] = [book("myth-of-the-goddess"), book("ready-player-one")];
    await hover("middle");
    await move(...(await onScreen(a.front)), 2);
    await open(a);
    await until(() => window.panel !== null && window.flying === null);
    await wait(900);
    await steady();
    const hand = await page.evaluate((id) => {
      const { scene } = window.officeWorld.context;
      return scene.getObjectByName(`DYN_${id}`.replace("DYN_book-", "DYN_book_")).position.toArray();
    }, a.id);
    await page.mouse.click(...(await onScreen(hand)));
    await wait(300);
    check("a click on the book in the hand leaves it there", (await title()) === a.title, `${await title()}`);
    await page.evaluate(() => void (window.bare = 0));
    await page.mouse.click(...(await onScreen(b.front)));
    const swapped = await until((v) => document.querySelector("#object-panel-title")?.textContent === v, b.title, 2500);
    check("a click on another book swaps them", swapped && (await read("bare")) === 0, `${await title()}, ${await read("bare")} frames without a panel`);
    await until(() => window.flying === null);
    await steady();

    const dragTo = async (at, within) => {
      for (let i = 0; i < 9; i++) {
        const [right, down] = await page.evaluate((at) => {
          const { camera } = window.officeWorld.state;
          const p = camera.position.clone().set(...at).applyMatrix4(camera.matrixWorldInverse);
          return [Math.atan2(p.x, -p.z), Math.atan2(-p.y, -p.z)];
        }, at);
        if (Math.hypot(right, down) < within) break;
        await move(mouse.x - right / 0.0042, mouse.y - down / 0.0042, 5);
        await steady();
      }
    };
    const taken = (it) => until((v) => document.querySelector("#object-panel-title")?.textContent === v, it.title, 2500);
    const c = book("atomic-habits");
    await move(300, 560);
    await page.mouse.down();
    await dragTo(c.front, 0.02);
    await page.mouse.up();
    check("a look that rests on another book takes it", await taken(c), `${await title()}`);
    await shot("look");
    await until(() => window.flying === null);
    await steady();
    const d = book("how-to-win-friends");
    await move(300, 560);
    await page.mouse.down();
    await dragTo([d.front[0] + 0.15, d.front[1], d.front[2]], 0.05);
    await dragTo(d.front, 0.004);
    await shot("beside");
    const beside = await taken(d);
    await page.mouse.up();
    check("and so does a look at the book right beside it", beside, `${await title()}`);
    await close();
  },
  keys: async () => {
    await arrive();
    await stepTo(BOOKS[0].id);
    await page.keyboard.press("e");
    await until(() => window.panel !== null);
    await page.evaluate(() => void (window.bare = 0));
    const wrong = [];
    for (const it of BOOKS.slice(1)) {
      await page.keyboard.press("x");
      const came = await until((v) => document.querySelector("#object-panel-title")?.textContent === v, it.title, 1500);
      if (!came) wrong.push(it.title);
      await wait(150);
    }
    check("with a book out, X goes on through all the others", wrong.length === 0, wrong.join(", "));
    check("and a panel is open all the way", (await read("bare")) === 0, `${await read("bare")} frames without one`);
    await wait(1500);
    const out = await page.evaluate(
      (books) =>
        books
          .filter(({ id, front }) => {
            const node = window.officeWorld.context.scene.getObjectByName(id.replace("book-", "DYN_book_"));
            return Math.abs(node.position.z - front[2]) > 0.25;
          })
          .map((b) => b.id),
      BOOKS,
    );
    check("one book is out, and the others are back", out.length === 1 && out[0] === BOOKS.at(-1).id, out.join());
    await shot("last");
    await close();
  },
  touch: async () => {
    await arrive();
    const next = page.getByRole("button", { name: "Next one", includeHidden: true });
    const wrong = [];
    let moved = 0;
    let last = null;
    const steps = next.first();
    if ((await next.count()) === 0) wrong.push("no arrows");
    else
      for (const it of BOOKS) {
        const box = await steps.boundingBox();
        const at = [box.x + box.width / 2, box.y + box.height / 2];
        moved = last === null ? 0 : Math.max(moved, Math.hypot(at[0] - last[0], at[1] - last[1]));
        last = at;
        await page.touchscreen.tap(...at);
        if (!(await isNear(it.id))) wrong.push(it.title);
        await wait(80);
      }
    check("the arrow goes from book to book", wrong.length === 0, wrong.join(", "));
    check("and stays in its place", moved < 2, `${moved.toFixed(0)} px`);
    await shot("arrows");
    if (wrong.length === 0) {
      await page.locator('button[class*="prompt"][data-shown="true"]').tap();
      const last = BOOKS.at(-1).title;
      check("the prompt opens it", await until((v) => document.querySelector("#object-panel-title")?.textContent === v, last, 2500), `${await title()}`);
    }
    const inPanel = page.getByRole("dialog").getByRole("button", { name: "Previous one" });
    if (await inPanel.count()) await inPanel.tap();
    check("the panel's arrow takes the one before it", await until((v) => document.querySelector("#object-panel-title")?.textContent === v, book("parasyte-1").title, 2000), `${await title()}`);
    await close();
  },
};

try {
  if (opt.input === "free") await page.evaluate(() => document.exitPointerLock());
  check("the page holds the mouse only when it should", (await held()) === (opt.input === "mouse" || opt.input === "keys"));
  for (const it of BOOKS) {
    if (opt.input === "mouse") await move(640, 360, 1);
    if (it === BOOKS[0]) {
      await arrive();
      await shot("arrival");
    } else await place(...ARRIVAL);
    await takeOut("arrival", it);
    await close();
    if (opt.input === "mouse") await move(640, 360, 1);
    await hover(it.row);
    await takeOut("hover", it);
    if (it.id === "book-your-money-or-your-life") await shot("open");
    await close();
  }
  await more[opt.input]();
} catch (error) {
  check(String(error).split("\n")[0], false);
}
check("the console is clean", problems.length === 0, problems.join(" | ").slice(0, 600));
console.log(`${failed ? `${failed} failed` : "all passed"}: ${opt.backend}, ${opt.input}, ${Math.round((Date.now() - started) / 1000)} s`);
await browser.close();
process.exit(failed ? 1 : 0);
