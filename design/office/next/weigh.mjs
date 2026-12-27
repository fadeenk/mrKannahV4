import { parseArgs } from "node:util";
import { AT_NIGHT, AT_NOON, openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3000" },
    backend: { type: "string", default: "webgpu" },
    coat: { type: "string", default: "white" },
    light: { type: "string", default: "night" },
  },
});
const visit = { ...opt, clock: opt.light === "day" ? AT_NOON : AT_NIGHT, viewport: { width: 1280, height: 720 } };

const first = await openWorld({ ...visit, firstLight: true });
const list = (page) =>
  page.evaluate(() =>
    [...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")]
      .filter((e) => new URL(e.name).origin === location.origin)
      .map((e) => ({ name: new URL(e.name).pathname, sent: e.encodedBodySize, full: e.decodedBodySize })),
  );
const kind = (name) =>
  name.startsWith("/models/") ? "world files" : /\.js$/.test(name) ? "code" : /basis/.test(name) ? "texture decoder" : "page, styles, pictures";
const report = (title, files) => {
  const sums = {};
  for (const f of files) sums[kind(f.name)] = (sums[kind(f.name)] ?? 0) + f.sent;
  const total = files.reduce((n, f) => n + f.sent, 0);
  console.log(`${title}: ${(total / 1e6).toFixed(2)} MB in ${files.length} files`);
  for (const [k, v] of Object.entries(sums)) console.log(`  ${k}: ${v} bytes`);
};
const before = (await list(first.page)).filter((f) => f.sent > 0);
report("before Enter", before);
await first.browser.close();

const whole = await openWorld(visit);
await whole.page.waitForSelector('[data-later-light="here"]', { timeout: 40_000 });
for (let files = -1, now = 0; now !== files; now = (await list(whole.page)).length) {
  files = now;
  await whole.page.waitForTimeout(3000);
}
report("everything", (await list(whole.page)).filter((f) => f.sent > 0));
await whole.browser.close();
