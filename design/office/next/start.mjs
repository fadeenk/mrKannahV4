// What the visitor waits for before Enter: the seconds, and the shaders. The time to compile a shader grows much faster
// than its length: one that knows every surface of a building held WebGL2 back for eight seconds.
//
//   node design/office/next/start.mjs [--base http://localhost:3120] [--rounds 3] [--most 70000] [--coat white,galaxy]
//     [--backend webgpu|webgl2]
// --coat: what the drone wears since the last visit, in turn, because its skin compiles with the first picture.
// Exits 1 when a fragment shader of more than --most characters is compiled before Enter. The seconds depend on the
// computer: compare them only with another version on the same quiet one.

import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    rounds: { type: "string", default: "3" },
    most: { type: "string", default: "70000" },
    coat: { type: "string", default: "white" },
    backend: { type: "string", default: "webgpu,webgl2" },
  },
});
const COATS = opt.coat.split(",");
const BACKENDS = opt.backend.split(",");

/** Notes every surface whose shader WebGL2 links, with its length and the time until the driver says that it is ready. */
function watch() {
  new MutationObserver(() => {
    if (document.querySelector('[data-ready="true"]')) window.readyAt ??= performance.now();
  }).observe(document, { subtree: true, attributes: true, childList: true });
  const COMPLETION_STATUS = 0x91b1;
  const programs = (window.programs = []);
  const proto = WebGL2RenderingContext.prototype;
  const { linkProgram, getProgramParameter } = proto;
  proto.linkProgram = function (program) {
    const texts = this.getAttachedShaders(program).map((s) => this.getShaderSource(s));
    const fragment = texts.find((t) => !t.includes("gl_Position")) ?? "";
    // What fills a whole picture has no camera: it is no surface, and nobody waits for the clouds.
    const isSurface = texts.some((t) => t.includes("gl_Position") && t.includes("cameraProjectionMatrix"));
    const row = { from: performance.now(), size: fragment.length, took: null };
    if (isSurface) programs.push(row);
    linkProgram.call(this, program);
    const look = () => {
      if (this.isContextLost()) return;
      if (getProgramParameter.call(this, program, COMPLETION_STATUS)) row.took = performance.now() - row.from;
      else setTimeout(look, 4);
    };
    setTimeout(look);
  };
}

const seconds = {};
const shaders = [];
for (let i = 0; i < Number(opt.rounds); i++)
  for (const backend of BACKENDS)
    for (const coat of COATS) {
      const { browser, page, readyMs } = await openWorld({
        base: opt.base,
        backend,
        viewport: { width: 1280, height: 720 },
        coat,
        before: (p) => p.addInitScript(watch),
      });
      (seconds[`${backend}, ${coat}`] ??= []).push(readyMs / 1000);
      if (i === 0 && backend === "webgl2") shaders.push(...(await page.evaluate(() => window.programs.filter(({ from }) => from < window.readyAt))));
      await browser.close();
    }
for (const [name, list] of Object.entries(seconds)) console.log(`${name}: ready after ${list.map((s) => s.toFixed(1)).join(", ")} s`);
// Only WebGL2 shows the text of its shaders.
if (shaders.length === 0) process.exit(0);
const longest = [...shaders].sort((a, b) => b.size - a.size).slice(0, 5);
console.log(`webgl2: ${Math.round(shaders.length / COATS.length)} surfaces before Enter; the longest:`);
for (const { size, took } of longest) console.log(`  ${size} characters, ${took === null ? "not ready yet" : `${Math.round(took)} ms`}`);
const tooLong = shaders.filter(({ size }) => size > Number(opt.most)).length;
console.log(tooLong ? `FAIL ${tooLong} shaders are longer than ${opt.most} characters: give each kind of surface its own draw` : "ok   no shader is too long");
process.exit(tooLong ? 1 : 0);
