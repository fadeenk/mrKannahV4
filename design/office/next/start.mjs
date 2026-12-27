import { parseArgs } from "node:util";
import { AT_NIGHT, AT_NOON, openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    rounds: { type: "string", default: "3" },
    most: { type: "string", default: "70000" },
    coat: { type: "string", default: "white" },
    backend: { type: "string", default: "webgpu,webgl2" },
    light: { type: "string", default: "night" },
  },
});
const COATS = opt.coat.split(",");
const BACKENDS = opt.backend.split(",");
const LIGHTS = opt.light.split(",");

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
    for (const coat of COATS)
      for (const light of LIGHTS) {
        const { browser, page, readyMs } = await openWorld({
          base: opt.base,
          backend,
          viewport: { width: 1280, height: 720 },
          coat,
          clock: light === "day" ? AT_NOON : AT_NIGHT,
          before: (p) => p.addInitScript(watch),
        });
        (seconds[`${backend}, ${coat}, ${light}`] ??= []).push(readyMs / 1000);
        if (i === 0 && backend === "webgl2") shaders.push(...(await page.evaluate(() => window.programs.filter(({ from }) => from < window.readyAt))));
        await browser.close();
      }
for (const [name, list] of Object.entries(seconds)) console.log(`${name}: ready after ${list.map((s) => s.toFixed(1)).join(", ")} s`);
if (shaders.length === 0) process.exit(0);
const longest = [...shaders].sort((a, b) => b.size - a.size).slice(0, 5);
console.log(`webgl2: ${Math.round(shaders.length / COATS.length / LIGHTS.length)} surfaces before Enter; the longest:`);
for (const { size, took } of longest) console.log(`  ${size} characters, ${took === null ? "not ready yet" : `${Math.round(took)} ms`}`);
const tooLong = shaders.filter(({ size }) => size > Number(opt.most)).length;
console.log(tooLong ? `FAIL ${tooLong} shaders are longer than ${opt.most} characters: give each kind of surface its own draw` : "ok   no shader is too long");
process.exit(tooLong ? 1 : 0);
