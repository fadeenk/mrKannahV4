// The contact badge is free of the pine in front of it, from the Contact and the Apps view, at every angle of its turn.
//
//   node design/office/next/badge.mjs [--backend webgpu|webgl2] [--size 1280x720] [--shots <folder>]
// It needs the test server (dev.mjs). open-world.mjs says how to find Playwright.
//
// The tree counts as the solid that its needles sweep in a full turn, with the lean and the bob of the moment. The
// check fails when a line from the camera to the badge comes nearer to that solid than ROOM.

import { mkdirSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    size: { type: "string", default: "1280x720" },
    shots: { type: "string" },
  },
});
/** Metres of air between the badge's outline and the tree. */
const ROOM = 0.004;
const VIEWS = { Contact: "4", Apps: "2" };

const [width, height] = opt.size.split("x").map(Number);
const { browser, page, problems } = await openWorld({ base: opt.base, backend: opt.backend, viewport: { width, height } });
let failed = 0;
const check = (name, ok, detail) => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}  (${detail})`);
};

await page.getByRole("button", { name: "Enter" }).click();
await page.waitForFunction(() => {
  const found = { tree: false, badge: false };
  window.officeWorld.context.scene.traverse((o) => {
    if (o.userData.spin === "bonsai") found.tree = true;
    if (/badge/i.test(o.name)) found.badge = true;
  });
  return found.tree && found.badge && window.officeWorld.features.has("use");
});

for (const [view, key] of Object.entries(VIEWS)) {
  await page.keyboard.press(key);
  await page.waitForTimeout(4500);
  const seen = await page.evaluate(async () => {
    const { camera, scene } = window.officeWorld.context;
    const V = camera.position.constructor;
    const tree = [];
    const badge = [];
    scene.traverse((o) => {
      if (o.userData.spin === "bonsai") tree.push(o);
      if (o.isMesh && /badge/i.test(o.name) && !/lanyard|cord/i.test(o.name)) badge.push(o);
    });
    // The tree's widest radius in slices of 4 mm, in the frame of the hinge that turns it.
    const hinge = tree[0].parent;
    hinge.updateWorldMatrix(true, true);
    const home = hinge.matrixWorld.clone().invert();
    const slices = {};
    for (const mesh of tree) {
      const at = mesh.geometry.attributes.position;
      const m = home.clone().multiply(mesh.matrixWorld);
      for (let i = 0; i < at.count; i++) {
        const v = new V().fromBufferAttribute(at, i).applyMatrix4(m);
        const k = Math.floor(v.y / 0.004);
        slices[k] = Math.max(slices[k] ?? 0, Math.hypot(v.x, v.z));
      }
    }
    const [min, max] = [new V(9, 9, 9), new V(-9, -9, -9)];
    for (const mesh of badge) {
      const at = mesh.geometry.attributes.position;
      mesh.updateWorldMatrix(true, false);
      for (let i = 0; i < at.count; i++) {
        const v = new V().fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
        min.min(v);
        max.max(v);
      }
    }
    // Where the camera is in the hinge's frame, for some moments of the bob and the lean.
    const moments = [];
    for (let i = 0; i < 16; i++) {
      hinge.updateWorldMatrix(true, false);
      moments.push({ eye: camera.position.toArray(), into: hinge.matrixWorld.clone().invert().elements.slice() });
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    return { slices, badge: { min: min.toArray(), max: max.toArray(), names: badge.map((o) => o.name) }, moments };
  });

  const { slices, badge, moments } = seen;
  const into = (e, [x, y, z]) => [0, 1, 2].map((r) => e[r] * x + e[4 + r] * y + e[8 + r] * z + e[12 + r]);
  let [hidden, all, least] = [0, 0, Infinity];
  for (let i = 0; i <= 8; i++)
    for (let j = 0; j <= 14; j++) {
      const target = [badge.max[0], badge.min[1] + ((badge.max[1] - badge.min[1]) * j) / 14, badge.min[2] + ((badge.max[2] - badge.min[2]) * i) / 8];
      let air = Infinity;
      for (const { eye, into: e } of moments) {
        const [from, to] = [into(e, eye), into(e, target)];
        for (let s = 0; s <= 1; s += 0.002) {
          const [x, y, z] = [0, 1, 2].map((k) => from[k] + (to[k] - from[k]) * s);
          const k = Math.floor(y / 0.004);
          const wide = Math.max(slices[k - 1] ?? 0, slices[k] ?? 0, slices[k + 1] ?? 0);
          if (wide > 0) air = Math.min(air, Math.hypot(x, z) - wide);
        }
      }
      all++;
      if (air < 0) hidden++;
      least = Math.min(least, air);
    }
  const air = least === Infinity ? "the tree is lower than every line" : `${(least * 1000).toFixed(0)} mm of air`;
  check(`${view} shows the whole badge at every angle of the pine`, least > ROOM, `${hidden} of ${all} points hidden, ${air}`);
  if (opt.shots) {
    mkdirSync(opt.shots, { recursive: true });
    await page.screenshot({ path: path.join(opt.shots, `badge_${opt.backend}_${opt.size}_${view}.png`) });
  }
}
check("no problems in the console", problems.length === 0, problems.join(" | ") || "none");
await browser.close();
process.exit(failed ? 1 : 0);
