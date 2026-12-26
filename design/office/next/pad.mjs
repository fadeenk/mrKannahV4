// Lands the drone on the pad in the bookshelf, paints it and takes off again: the flight, the ring, the colours and
// the 30 seconds of stronger boost.
//
//   node design/office/next/pad.mjs [--base http://localhost:3120] [--backend webgpu|webgl2]
// open-world.mjs says how to point it at Playwright. Exits 1 when a check fails or the console has a problem.

import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    query: { type: "string", default: "" },
  },
});

const { browser, page, problems } = await openWorld({ ...opt, viewport: { width: 1280, height: 720 } });
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const n = (v) => Number(v).toFixed(2);

/** Waits for something in the page; a wait that ends without it is a failed check and not a stop. */
const comes = (what, arg, timeout = 8000) =>
  page.waitForFunction(what, arg, { timeout, polling: "raf" }).then(
    () => true,
    () => false,
  );
const phase = (wanted, timeout) =>
  comes((w) => window.officeWorld.features.get("landing")?.flight.phase === w, wanted, timeout);
const read = () =>
  page.evaluate(() => {
    const { drone } = window.officeWorld.state;
    const spins = [];
    window.officeWorld.has.droneView.root.traverse((o) => {
      if (o.name.startsWith("ROTOR_") && !o.isMesh && o.userData.spin !== undefined) spins.push(o.rotation.y);
    });
    return { at: drone.position.toArray(), rotors: drone.rotors, charge: drone.charge, spins, heard: [...window.heard] };
  });
const place = (at, yaw, pitch = 0) =>
  page.evaluate(([at, yaw, pitch]) => window.officeWorld.place(at, yaw, pitch), [at, yaw, pitch]);

/**
 * Light of the scene on parts of the drone and on the ring, before bloom: the mean over some pixels in which the eye
 * sees them. `from` puts the eye somewhere for one picture; the drone's tail looks at the back of the bay. It finds
 * the pixels once for each such place and size of the picture, because a ray meets every triangle of the drone.
 */
const light = (from) =>
  page.evaluate(async (from) => {
    const world = window.officeWorld;
    const { pipeline, droneView } = world.has;
    const { camera, renderer } = world.context;
    const pad = world.features.get("landing");
    const render = pipeline.render.bind(pipeline);
    const V = camera.position.constructor;
    // The world draws one picture for this eye and then waits.
    await new Promise((resolve) => {
      pipeline.render = (...rest) => {
        if (from) {
          camera.position.set(...from.at);
          camera.lookAt(...from.to);
          camera.updateMatrixWorld();
        }
        render(...rest);
        world.step = () => undefined;
        pipeline.render = render;
        resolve();
      };
    });
    const target = pipeline.sceneTarget;
    const { width, height } = target;
    const halves = (await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height)).slice();
    const stride = halves.length / height;
    const real = (half) => {
      const [e, f] = [(half >> 10) & 31, half & 1023];
      return e === 0 ? f / 2 ** 24 : 2 ** (e - 15) * (1 + f / 1024);
    };
    const find = () => {
      const found = [];
      const things = [droneView.root, ...(pad ? [pad.ring.root.children[0]] : [])];
      const local = new V();
      for (let y = 4; y < height; y += Math.ceil(height / 60))
        for (let x = 4; x < width; x += Math.ceil(height / 60)) {
          const ray = new V(((x + 0.5) / width) * 2 - 1, 1 - ((y + 0.5) / height) * 2, 0.5).unproject(camera);
          world.raycaster.set(camera.position, ray.sub(camera.position).normalize());
          const [hit] = world.raycaster.intersectObjects(things, true).filter((h) => h.object.material.name !== "RotorBlur");
          if (!hit) continue;
          let { name } = hit.object.material;
          if (name === "DroneLamp") name = droneView.root.worldToLocal(local.copy(hit.point)).z > 0 ? "tail" : "lens";
          found.push({ name, x, y });
        }
      return found;
    };
    window.found ??= {};
    const pixels = from ? (window.found[JSON.stringify([from, width, height])] ??= find()) : find();
    delete world.step;
    const sums = {};
    for (const { name, x, y } of pixels) {
      const i = (renderer.backend.isWebGPUBackend ? y : height - 1 - y) * stride + x * 4;
      const sum = (sums[name] ??= [0, 0, 0, 0]);
      for (let c = 0; c < 3; c++) sum[c] += real(halves[i + c]);
      sum[3]++;
    }
    return Object.fromEntries(Object.entries(sums).map(([k, [r, g, b, many]]) => [k, [r / many, g / many, b / many]]));
  }, from);
/** How far two colours are apart, as shares of their own light. */
const apart = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i]) / (Math.max(v, b[i]) + 0.004)));

/** How far two colours are apart in hue. Light runs along the edge while the pad charges it, so its strength changes. */
const hues = (a, b) => {
  const share = (c) => c.map((v) => v / (c[0] + c[1] + c[2]));
  return Math.max(...share(a).map((v, i) => Math.abs(v - share(b)[i])));
};

/** Top speed with the boost along the room, m/s. */
const topSpeed = async () => {
  await place([3.9, 1.62, -1.35], Math.PI / 2);
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    window.fastest = 0;
    const tick = () => {
      window.fastest = Math.max(window.fastest, window.officeWorld.state.drone.velocity.length());
      window.ticking = requestAnimationFrame(tick);
    };
    tick();
  });
  await page.keyboard.down("Shift");
  await page.keyboard.down("w");
  await page.waitForTimeout(700);
  await page.keyboard.up("w");
  await page.keyboard.up("Shift");
  return page.evaluate(() => {
    cancelAnimationFrame(window.ticking);
    return window.fastest;
  });
};

async function run() {
  await page.getByRole("button", { name: "Enter" }).click();
  const ready = await comes(() => window.officeWorld.features.has("use") && window.officeWorld.features.has("landing"), null, 30_000);
  check("the landing pad is there", ready);
  if (!ready) return;
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    window.heard = [];
    window.officeWorld.state.signals.on("landed", (on) => window.heard.push(on));
  });
  check("the usual boost", Math.abs((await topSpeed()) - 2.7) < 0.12, `${n(await topSpeed())} m/s`);

  // In.
  await place([2.95, 1.1, -2.1], 0, -0.25);
  await page.waitForTimeout(300);
  const dark = (await light()).PadTube;
  check("the prompt offers it", await comes(() => /Land/.test(document.querySelector("[data-shown=true]")?.textContent ?? "")));
  await page.keyboard.press("e");
  check("E starts the landing", await phase("landing"));
  const began = Date.now();
  await comes(() => window.officeWorld.features.get("landing").flight.down);
  const seconds = (Date.now() - began) / 1000;
  check("it takes about two and a half seconds", seconds > 2 && seconds < 3.4, `${n(seconds)} s`);
  check("it stands", await phase("standing"));
  await comes(() => window.officeWorld.features.get("landing").ring.fill.value === 1);
  await page.waitForTimeout(600);
  const [one, two] = [await read(), (await page.waitForTimeout(400), await read())];
  check("the rotors stand still", one.rotors === 0 && one.spins.length === 4 && one.spins.every((v, i) => v === two.spins[i]));
  check("in the middle of the plate", Math.hypot(one.at[0] - 2.959, one.at[2] + 2.772) < 0.001, one.at.map(n).join(", "));
  check("the world hears that it landed", one.heard.join() === "true", one.heard.join());
  check("a screen reader hears it", await comes(() => [...document.querySelectorAll("[role=status]")].some((e) => /^Landed/.test(e.textContent))));
  const lit = (await light()).PadTube;
  check("the ring is lit with mint", lit[1] > dark[1] + 0.5 && lit[1] > 3 * lit[0], `green ${n(dark[1])} to ${n(lit[1])}`);

  // The colours, with the arrow keys, from behind: the shell and the tail strip.
  const behind = { at: [2.959, 0.99, -2.893], to: [2.959, 0.912, -2.8] };
  // The skins below them are locked for this visitor.
  const radios = page.getByRole("dialog").locator('input[type="radio"]:not([aria-disabled])');
  const names = await radios.evaluateAll((all) => all.map((radio) => radio.closest("label")?.textContent));
  check("seven colours with a name", names.length === 7 && names.every(Boolean), names.join(", "));
  check("the one it wears is marked", (await radios.evaluateAll((all) => all.findIndex((r) => r.checked))) === 0);
  await radios.first().focus();
  const seen = [];
  for (const [i, name] of names.entries()) {
    if (i > 0) await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(900);
    seen.push({ name, ...(await light(behind)) });
  }
  const [white] = seen;
  check("the tail is mint", white.tail?.[1] > 1 && white.tail[1] > 3 * white.tail[0], white.tail?.map(n).join(" "));
  for (const [i, it] of seen.entries()) {
    const nearest = Math.min(...seen.filter((_, j) => j !== i).map((other) => apart(it.DroneShell, other.DroneShell)));
    check(`${it.name} is a colour of its own`, nearest > 0.2, `${it.DroneShell.map(n).join(" ")}, ${n(nearest)} from the next`);
    const [tail, edge] = [apart(it.tail, white.tail), hues(it.DroneMint, white.DroneMint)];
    check(`${it.name} leaves the tail and the edge alone`, tail < 0.05 && edge < 0.02, `${tail.toFixed(3)}, ${edge.toFixed(3)}`);
  }
  await page.getByRole("radio", { name: "Signal orange" }).check({ force: true });

  // Out.
  await page.getByRole("button", { name: "Take off" }).click();
  check("the button takes off", await phase("leaving", 1000));
  check("the visitor gets it soon", await phase("away", 3500));
  await page.waitForTimeout(700);
  const out = await read();
  check("the world hears the take-off", out.heard.join() === "true,false", out.heard.join());
  check("it is out of the shelf with turning rotors", out.at[2] > -2.1 && out.rotors === 1, out.at.map(n).join(", "));
  const strong = await topSpeed();
  check("the boost is stronger", strong > 3.5 && strong < 4, `${n(strong)} m/s`);
  check("the page counts the seconds", await comes(() => /Boost \d+ s/.test(document.body.textContent), null, 500));

  // The colour stays after R.
  await page.keyboard.press("r");
  await page.waitForTimeout(700);
  const again = (await light()).DroneShell;
  check("the colour stays after R", again[0] > 2.2 * again[2], again.map(n).join(" "));

  // R from the pad.
  await place([2.95, 1.1, -2.1], 0, -0.25);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.officeWorld.state.signals.emit("askUse", "landing_pad"));
  check("it lands again", (await phase("landing")) && (await phase("standing")));
  await page.keyboard.press("r");
  await page.waitForTimeout(400);
  const home = await read();
  check("R takes it from the pad to the start", home.at[0] < 2.2 && home.rotors === 1, home.at.map(n).join(", "));
  check("R closes the panel", (await page.getByRole("dialog").count()) === 0);
  // By the world's own clock: it runs slower than the wall's on a busy computer.
  const clock = () => page.evaluate(() => [window.officeWorld.state.levels.time.value, window.officeWorld.features.get("landing").boost.left]);
  const [then, left] = await clock();

  // The end of the thirty seconds.
  await page.waitForFunction(() => window.officeWorld.features.get("landing").boost.left === 0, null, { timeout: 90_000 });
  const took = (await clock())[0] - then;
  await page.waitForFunction(() => window.officeWorld.features.get("landing").boost.level === 0, null, { timeout: 10_000 });
  const usual = await topSpeed();
  check("after thirty seconds the boost is the usual one", Math.abs(usual - 2.7) < 0.12 && took > left - 0.2 && took < left + 1.5, `${n(usual)} m/s, ${n(took)} s after ${n(left)} s were left`);
  check("the page says so", await comes(() => !/Boost \d+ s/.test(document.body.textContent) && /back to normal/.test(document.body.textContent), null, 500));
}

try {
  await run();
} catch (error) {
  check("the run came to its end", false, String(error).split("\n")[0]);
}
for (const p of problems) console.log(p);
await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed || problems.length ? 1 : 0;
