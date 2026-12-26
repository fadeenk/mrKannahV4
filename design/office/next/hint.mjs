// Measures the quiet green light on every object that can be used, and draws sheets of each at rest and with it.
//
//   node design/office/next/hint.mjs [--base http://localhost:3120] [--backend webgl2] [--light day|night|rain]
//        [--ids city,lantern] [--to folder] [--changes] [--query preview=back]
// It needs the test server (dev.mjs) when no --ids are given.
//
// The world stands still, without the drone and close to the object, while the same picture is drawn with the light and
// without it. A mask of the object's own meshes tells its pixels from the others. Every change is in steps of 255. A
// line ends with BAD when the mean green is not between 5.5 and 12.5, when red or blue change as much as green, or when
// more than 60 pixels beside the object change by more than 3 (more for a large one). Some always do: the mask misses the
// tips of the bonsai's needles, and the smoothing of the edges (render/edges.ts) follows a line that meets the object.
// With --changes a picture per object shows each change 16 times as strong, and those beside the object in red. Up to
// four objects get large pictures. Exits 1 when a line is BAD or the console has a problem.

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { openWorld, wholeWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    light: { type: "string", default: "night" },
    ids: { type: "string", default: "" },
    to: { type: "string", default: "design/office/next/work/hint" },
    changes: { type: "boolean", default: false },
    query: { type: "string", default: "" },
  },
});
mkdirSync(opt.to, { recursive: true });

/** Runs in the page: everything that draws and counts. */
function install({ count, tile: TILE, columns, rows }) {
  const world = window.officeWorld;
  const { THREE, TSL } = window.officeThree;
  const { scene, camera, renderer, levels } = world.context;
  const { pipeline } = world.has;
  const { hint } = levels;
  const [W, H] = [1280, 720];
  const grab = document.createElement("canvas");
  grab.width = W;
  grab.height = H;
  const pen = grab.getContext("2d", { willReadFrequently: true });

  /** The finished picture, with the same grain each time. */
  const draw = (body, strength) => {
    hint.lit.length = 0;
    if (body && strength > 0) hint.lit.push({ body, strength });
    pipeline.frame.value = 7;
    pipeline.render();
    pen.drawImage(renderer.domElement, 0, 0, W, H);
    return pen.getImageData(0, 0, W, H);
  };

  // The mask: the object's meshes are green, everything else that hides them is black.
  const target = new THREE.RenderTarget(W, H, { depthBuffer: true });
  let body = null;
  const named = (o, pattern) => {
    for (let n = pattern ? o : null; n; n = n.parent) if (pattern.test(n.name)) return true;
    return false;
  };
  const { uniform, positionWorld, vec3, step, max, float } = TSL;
  const own = uniform(0).onObjectUpdate(({ object }) => (named(object, body.own) ? 1 : 0));
  const shared = uniform(0).onObjectUpdate(({ object }) => (named(object, body.shared) ? 1 : 0));
  const off = positionWorld.sub(hint.at).abs().sub(hint.half).sub(0.001);
  const inBox = step(max(off.x, max(off.y, off.z)), float(0));
  const flats = new Map();
  const flat = (from) => {
    const key = `${from.positionNode?.id ?? ""}|${from.vertexNode?.id ?? ""}|${from.side}|${from.alphaTest > 0 ? from.uuid : ""}`;
    if (!flats.has(key)) {
      const m = new THREE.MeshBasicNodeMaterial();
      m.positionNode = from.positionNode ?? null;
      m.vertexNode = from.vertexNode ?? null;
      m.side = from.side;
      if (from.alphaTest > 0) Object.assign(m, { map: from.map, alphaTest: from.alphaTest });
      m.colorNode = null;
      m.fragmentNode = null;
      m.outputNode = TSL.vec4(vec3(0, max(own, shared.mul(inBox)), 0), 1);
      flats.set(key, m);
    }
    return flats.get(key);
  };
  /** Does something while each mesh shows whether it is the thing. Never waits: a thing that gets its reaction then would find or lose its material. */
  const asMask = (of, act) => {
    body = of;
    const before = [];
    scene.traverse((o) => {
      if (!o.isMesh && !o.isPoints && !o.isSprite && !o.isLine) return;
      before.push([o, o.material, o.visible]);
      // What one sees through hides nothing.
      const clear = o.material.transparent || o.material.blending !== THREE.NormalBlending;
      if (!o.isMesh || (clear && !named(o, of.shared) && !named(o, of.own))) o.visible = false;
      else o.material = flat(o.material);
    });
    renderer.setRenderTarget(target);
    const result = act();
    renderer.setRenderTarget(null);
    for (const [o, material, visible] of before) Object.assign(o, { material, visible });
    return result;
  };
  const readMask = async () => {
    const data = await renderer.readRenderTargetPixelsAsync(target, 0, 0, W, H);
    const upsideDown = !renderer.backend.isWebGPUBackend;
    const row = data.length / 4 / H;
    const out = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) out[y * W + x] = data[((upsideDown ? H - 1 - y : y) * row + x) * 4 + 1] > 127 ? 1 : 0;
    return out;
  };
  /** Until two of them are equal, because a new program shows only from a later picture on. */
  const mask = async (of) => {
    await asMask(of, () => renderer.compileAsync(scene, camera));
    let last = null;
    for (let i = 0; i < 8; i++) {
      asMask(of, () => renderer.render(scene, camera));
      const now = await readMask();
      if (last?.every((v, n) => v === now[n])) break;
      last = now;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    return last;
  };
  /** 1 where any pixel within `r` is `value`. */
  const near = (from, value, r) => {
    const across = new Uint8Array(W * H);
    const out = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        for (let d = -r; d <= r; d++) if (x + d >= 0 && x + d < W && from[y * W + x + d] === value) across[y * W + x] = 1;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        for (let d = -r; d <= r; d++) if (y + d >= 0 && y + d < H && across[(y + d) * W + x]) out[y * W + x] = 1;
    return out;
  };

  const sheets = [];
  /** Pixels and their changes in green, for eight steps of brightness. */
  const byLight = Array.from({ length: 8 }, () => [0, 0]);
  let changes = null;
  const paste = (n, rest, shown, text, bad) => {
    const page = Math.floor(n / (columns * rows));
    if (!sheets[page]) {
      const c = document.createElement("canvas");
      [c.width, c.height] = [columns * TILE[0] * 2, Math.min(rows, Math.ceil(count / columns)) * (TILE[1] + 24)];
      sheets[page] = c;
    }
    const to = sheets[page].getContext("2d");
    const slot = n % (columns * rows);
    const [x0, y0] = [(slot % columns) * TILE[0] * 2, Math.floor(slot / columns) * (TILE[1] + 24)];
    [rest, shown].forEach((picture, side) => {
      pen.putImageData(picture, 0, 0);
      to.drawImage(grab, x0 + side * TILE[0], y0, TILE[0] - 2, TILE[1]);
    });
    to.fillStyle = bad ? "#7a1f1f" : "#111";
    to.fillRect(x0, y0 + TILE[1], TILE[0] * 2 - 2, 24);
    to.fillStyle = "#fff";
    to.font = "15px sans-serif";
    to.fillText(text, x0 + 6, y0 + TILE[1] + 17);
  };

  /** The part of the picture around the object, in the shape of the picture. */
  const cropOf = (of) => {
    let [l, r, t, b] = [W, 0, H, 0];
    for (let i = 0; i < of.length; i++) {
      if (!of[i]) continue;
      const [x, y] = [i % W, Math.floor(i / W)];
      [l, r, t, b] = [Math.min(l, x), Math.max(r, x), Math.min(t, y), Math.max(b, y)];
    }
    const wide = Math.min(W, Math.max((r - l) * 1.4, ((b - t) * 1.4 * W) / H, 100));
    const high = (wide * H) / W;
    const x = Math.min(W - wide, Math.max(0, (l + r) / 2 - wide / 2));
    const y = Math.min(H - high, Math.max(0, (t + b) / 2 - high / 2));
    return [x, y, wide, high];
  };

  const run = world.frame;
  const drone = scene.getObjectByName("Drone");
  window.hintCheck = {
    byLight,
    async measure(id, n) {
      camera.clearViewOffset();
      drone.visible = true;
      const it = window.officeObjects.find((o) => o.id === id);
      const { at, half } = it;
      const view = it.view ?? { at: [at[0] + 0.1, at[1] + 0.28, at[2] + 0.55], yaw: 0.18, pitch: -0.45 };
      world.frame = run;
      world.place(view.at, view.yaw, view.pitch);
      for (let i = 0; i < 16; i++) world.step(0.05, { forward: 0, right: 0, up: 0, boost: false }, { yaw: 0, pitch: 0 }, false);
      await new Promise((resolve) => setTimeout(resolve, 260));
      world.frame = () => undefined;
      await new Promise((resolve) => setTimeout(resolve, 40));
      // The crop below is a lens of its own. The page's lens bends the picture and draws past its rim; the mask has neither.
      camera.lens.spare = false;
      camera.lens.set(camera, 0, 1);
      pipeline.setSize(W, H, 1, 0);
      // The page's own choice is out of the way, and what one looks at is measured.
      hint.at.value.set(...(it.body.box?.at ?? at));
      hint.half.value.set(...(it.body.box?.half ?? half));
      drone.visible = false;
      camera.setViewOffset(W, H, ...cropOf(await mask(it.body)));
      draw(null, 0);
      const rest = draw(null, 0);
      const shown = draw(it.body, 1);
      const again = draw(null, 0);
      const of = await mask(it.body);
      const inner = near(of, 0, 1);
      const around = near(of, 1, 3);
      const sum = [0, 0, 0];
      const base = [0, 0, 0];
      const greens = [];
      let [pixels, leaks, worst, noise] = [0, 0, 0, 0];
      for (let i = 0; i < W * H; i++) {
        const d = [0, 1, 2].map((c) => shown.data[i * 4 + c] - rest.data[i * 4 + c]);
        const most = Math.max(...d.map(Math.abs));
        noise = Math.max(noise, Math.abs(again.data[i * 4 + 1] - rest.data[i * 4 + 1]));
        if (of[i] && !inner[i]) {
          pixels++;
          for (let c = 0; c < 3; c++) {
            sum[c] += d[c];
            base[c] += rest.data[i * 4 + c];
          }
          greens.push(d[1]);
          const bin = byLight[Math.floor(rest.data[i * 4 + 1] / 32)];
          bin[0]++;
          bin[1] += d[1];
        } else if (!around[i] && most > 3) {
          leaks++;
          worst = Math.max(worst, most);
        }
      }
      greens.sort((a, b) => a - b);
      const mean = sum.map((v) => v / Math.max(1, pixels));
      const result = {
        id,
        pixels,
        base: base.map((v) => Math.round(v / Math.max(1, pixels))),
        mean: mean.map((v) => Number(v.toFixed(1))),
        low: greens[Math.floor(greens.length * 0.05)] ?? 0,
        high: greens[Math.floor(greens.length * 0.95)] ?? 0,
        leaks,
        worst,
        noise,
      };
      const map = pen.createImageData(W, H);
      for (let i = 0; i < W * H; i++) {
        const d = shown.data[i * 4 + 1] - rest.data[i * 4 + 1];
        const beside = !around[i] && Math.abs(d) > 3;
        map.data.set(beside ? [255, 0, 0, 255] : [of[i] * 60, Math.min(255, Math.abs(d) * 16), of[i] * 60, 255], i * 4);
      }
      changes = map;
      result.bad = pixels < 60 || mean[1] < 5.5 || mean[1] > 12.5 || mean[0] > mean[1] - 2 || mean[2] > mean[1] || leaks > Math.max(60, pixels / 4000);
      if (pixels > 0) paste(n, rest, shown, `${id}   +${result.mean.join(" +")}   on ${result.base.join(",")}`, result.bad);
      return result;
    },
    changes: () => {
      pen.putImageData(changes, 0, 0);
      return grab.toDataURL("image/png");
    },
    page: (n) => sheets[n]?.toDataURL("image/jpeg", 0.93),
  };
}

const { browser, page, problems } = await openWorld({
  base: opt.base,
  backend: opt.backend,
  query: opt.query,
  viewport: { width: 1280, height: 720 },
});
let bad = 0;
try {
  await page.getByRole("button", { name: "Enter" }).click();
  await wholeWorld(page);
  await page.evaluate(({ light }) => {
    const world = window.officeWorld;
    world.setNight(light !== "day", true);
    const { weather } = world.context.scene.getObjectByName("Outside").userData;
    const wet = light === "rain" ? 1 : 0;
    weather.wish.rain = wet;
    weather.rain.value = weather.closed.value = weather.wet.value = wet;
  }, { light: opt.light });
  await page.waitForTimeout(1200);
  const ids = opt.ids ? opt.ids.split(",") : await page.evaluate(() => window.officeObjects.map((o) => o.id));
  const few = ids.length <= 4;
  const sheet = few ? { tile: [960, 540], columns: 1, rows: 4 } : { tile: [400, 225], columns: 3, rows: 4 };
  await page.evaluate(install, { count: ids.length, ...sheet });
  console.log(`${opt.backend}, ${opt.light}: ${ids.length} objects, ready after ${Math.round(performance.now() / 1000)} s`);
  for (const [n, id] of ids.entries()) {
    const it = await page.evaluate(([id, n]) => window.hintCheck.measure(id, n), [id, n]);
    if (it.bad) bad++;
    if (opt.changes) {
      const data = await page.evaluate(() => window.hintCheck.changes());
      writeFileSync(path.join(opt.to, `${id}-${opt.light}-changes.png`), Buffer.from(data.split(",")[1], "base64"));
    }
    const { pixels, base, mean, low, high, leaks, worst, noise } = it;
    console.log(
      `${id.padEnd(30)} ${String(pixels).padStart(7)} px  on ${base.join(",").padEnd(12)} +${mean.join(" +").padEnd(16)} green ${low}..${high}  beside ${leaks}${leaks ? ` (${worst})` : ""}${noise ? ` noise ${noise}` : ""}${it.bad ? "  BAD" : ""}`,
    );
  }
  const byLight = await page.evaluate(() => window.hintCheck.byLight);
  console.log(`green by brightness at rest, dark to light: ${byLight.map(([n, sum]) => (n ? `+${(sum / n).toFixed(1)}` : "-")).join(" ")}`);
  for (let n = 0; n * sheet.columns * sheet.rows < ids.length; n++) {
    const data = await page.evaluate((n) => window.hintCheck.page(n), n);
    if (data) writeFileSync(path.join(opt.to, `${few ? `${ids[0]}-` : ""}${opt.light}-${opt.backend}-${n + 1}.jpg`), Buffer.from(data.split(",")[1], "base64"));
  }
} finally {
  console.log(bad ? `${bad} BAD` : "all ok", `${Math.round(performance.now() / 1000)} s`, "problems:", JSON.stringify(problems).slice(0, 2500));
  // An empty page first: the browser takes long to end with the world still on the graphics card.
  await page.goto("about:blank").catch(() => undefined);
  await browser.close();
}
process.exitCode = bad || problems.length ? 1 : 0;
