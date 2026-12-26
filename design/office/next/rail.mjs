// Flies over the balcony's rail and out over the quarter, and looks at the place and the speed of every frame.
//
//   node design/office/next/rail.mjs [--base http://localhost:3120] [--backend webgpu|webgl2]
//     [--part out,hover,back,gap,wall,edges,mute,calm] [--log <file.json>] [--shots <folder>]
// out: over the rail, without and with boost: one push each, seen and heard. hover: to and fro on the line. back: into
// the room at full speed. gap: between two houses. wall and edges: straight at a wall and at each edge of the air. mute:
// the push with the sound off. calm: less motion keeps the speed and leaves the camera where it was.
// --log keeps every frame, --shots a strip of the push. open-world.mjs says how to point it at Playwright.
// Exits 1 when a check fails or the console has a problem.

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    part: { type: "string", default: "out,hover,back,gap,wall,edges,mute,calm" },
    log: { type: "string" },
    shots: { type: "string" },
  },
});
const parts = opt.part.split(",");
if (opt.shots) mkdirSync(opt.shots, { recursive: true });

/** Top speeds in the room, m/s (sim/drone.ts), the front rail, and where the button "Balcony" leaves the drone. */
const [CRUISE, BOOST] = [1.05, 2.7];
const RAIL_Z = 1.585;
const BALCONY = [1.62, 1.32, 0.95];
const OUT = Math.PI;
/** Between the motel and the houses behind it, over 20 m long and 8.6 m wide, and a free way of 33 m to a large wall. */
const GAP = { at: [33, -12, 57], yaw: Math.PI / 2 };
const WALL = { at: [-61, -7.5, 38], yaw: OUT };
/** Far enough before each edge of the air to get to the top speed: OPEN_AIR in outside/sites.ts. */
const EDGES = [
  { name: "left", at: [42, 4, 45], yaw: -Math.PI / 2, axis: 0, edge: 64, keys: ["w", "Shift"] },
  { name: "right", at: [-58, 4, 45], yaw: Math.PI / 2, axis: 0, edge: -80, keys: ["w", "Shift"] },
  { name: "far", at: [-8, 4, 64], yaw: OUT, axis: 2, edge: 86, keys: ["w", "Shift"] },
  { name: "upper", at: [-8, -4, 45], yaw: 0, axis: 1, edge: 8, keys: ["Space", "Shift"] },
  { name: "lower", at: [-8, 0, 45], yaw: 0, axis: 1, edge: -12.85, keys: ["c", "Shift"] },
];

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const n = (v, digits = 1) => v.toFixed(digits);
const log = {};

/** Notes each frame of the world, each push and how many sounds began with it. `strip` also keeps small pictures. */
function watchFlight() {
  const world = window.officeWorld;
  const { drone, camera, signals } = world.state;
  const flight = (window.flight = { frames: [], pushes: [], pictures: null, on: false });
  let [time, sounds] = [0, 0];
  signals.on("push", (strength) => flight.pushes.push({ time, strength, sounds: window.soundsMade - sounds }));
  const frame = world.frame.bind(world);
  world.frame = (delta, ...rest) => {
    const [was, z] = [drone.velocity.clone(), drone.position.z];
    sounds = window.soundsMade;
    frame(delta, ...rest);
    const dt = Math.min(delta, 0.05);
    time += dt;
    if (!flight.on) return;
    flight.frames.push({
      time,
      dt,
      at: drone.position.toArray(),
      crossed: z < 1.585 && drone.position.z >= 1.585,
      speed: drone.velocity.length(),
      pull: dt > 0 ? was.distanceTo(drone.velocity) / dt : 0,
      stretch: drone.stretch,
      push: drone.push,
      bump: drone.bump,
      behind: camera.position.distanceTo(drone.position),
    });
    if (!flight.pictures) return;
    const { domElement: from } = world.context.renderer;
    const small = new OffscreenCanvas(640, 360);
    small.getContext("2d").drawImage(from, 0, 0, 640, 360);
    flight.pictures.push({ time, z: drone.position.z, speed: drone.velocity.length(), small });
  };
}

const { browser, page, problems } = await openWorld({
  base: opt.base,
  backend: opt.backend,
  viewport: { width: 1280, height: 720 },
  query: "features=use,sound",
  before: (page) =>
    page.addInitScript(() => {
      window.soundsMade = 0;
      for (const kind of ["OscillatorNode", "AudioBufferSourceNode"])
        window[kind] = new Proxy(window[kind], {
          construct(make, args) {
            window.soundsMade++;
            return new make(...args);
          },
        });
    }),
});
await page.getByRole("button", { name: "Enter" }).click();
// The quarter gets up in pieces after Enter, and the drone needs its walls.
await page.waitForFunction(() => ["use", "sound"].every((name) => window.officeWorld.features.has(name)) && window.officeWorld.arrivals.wanted === null && !window.officeWorld.turns.busy, null, { timeout: 60_000 });
await page.waitForTimeout(1000);
await page.evaluate(watchFlight);

/** Holds keys from a place on for some seconds. `stop` ends the flight early. */
async function fly({ at, yaw, keys, seconds, name, strip = false, stop = "false" }) {
  await page.evaluate(
    ([at, yaw, strip]) => {
      window.officeWorld.place(at, yaw, 0);
      Object.assign(window.flight, { frames: [], pushes: [], pictures: strip ? [] : null, on: true });
    },
    [at, yaw, strip],
  );
  await page.waitForTimeout(200);
  for (const key of keys) await page.keyboard.down(key);
  // Nothing counts from the moment on when the keys come up.
  await page.waitForFunction(([stop]) => new Function("frame", `return ${stop}`)(window.flight.frames.at(-1)) && !(window.flight.on = false), [stop], { timeout: seconds * 1000 }).catch(() => undefined);
  const flown = await page.evaluate(() => {
    window.flight.on = false;
    return { frames: window.flight.frames, pushes: window.flight.pushes };
  });
  for (const key of [...keys].reverse()) await page.keyboard.up(key);
  log[name] = flown;
  return flown;
}

const most = (frames, key) => frames.reduce((best, frame) => Math.max(best, frame[key]), 0);
/** What a flight over the rail shows: the speed on its way, how soon it is fast, and the hardest pull. */
function measure({ frames }) {
  const over = frames.findIndex(({ crossed }) => crossed);
  const past = frames.slice(over);
  // The push is as good as over at the end, and the drone is not yet at the motel's sign, where it slows down.
  const top = past.at(-1).speed;
  const full = past.find(({ speed }) => speed >= 0.95 * top);
  const at = [1, 2, 4, 8, 12].map((far) => past.find((frame) => frame.at[2] >= RAIL_Z + far)?.speed ?? NaN);
  return { at, top, most: most(past, "speed"), seconds: full.time - past[0].time, pull: most(past, "pull"), behind: [frames[over].behind, most(past, "behind")] };
}
const say = ({ at, top, most, seconds, pull, behind }) =>
  `at 1, 2, 4, 8 and 12 m: ${at.map((v) => n(v)).join(", ")} m/s; at most ${n(most)}, then ${n(top)}; fast after ${n(seconds, 2)} s; pull ${n(pull, 0)} m/s²; camera ${behind.map((v) => n(v, 2)).join(" to ")} m behind`;

/** A row of pictures around the push, with the metres and the speed under each. */
async function strip(name) {
  const url = await page.evaluate(async () => {
    const { pictures, pushes } = window.flight;
    const from = pushes[0].time;
    const chosen = [-0.1, 0, 0.08, 0.16, 0.25, 0.35, 0.5, 0.8, 1.4].map((after) => pictures.reduce((a, b) => (Math.abs(b.time - from - after) < Math.abs(a.time - from - after) ? b : a)));
    const sheet = new OffscreenCanvas(640 * 3, 392 * 3);
    const g = sheet.getContext("2d");
    g.fillStyle = "#111";
    g.fillRect(0, 0, sheet.width, sheet.height);
    g.font = "20px sans-serif";
    g.fillStyle = "#fff";
    chosen.forEach(({ time, z, speed, small }, i) => {
      const [x, y] = [(i % 3) * 640, Math.floor(i / 3) * 392];
      g.drawImage(small, x, y);
      g.fillText(`${(time - from).toFixed(2)} s   ${(z - 1.585).toFixed(1)} m past the rail   ${speed.toFixed(1)} m/s`, x + 8, y + 383);
    });
    const blob = await sheet.convertToBlob({ type: "image/png" });
    return new Promise((done) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result);
      reader.readAsDataURL(blob);
    });
  });
  writeFileSync(path.join(opt.shots, name), Buffer.from(url.split(",")[1], "base64"));
}

if (parts.includes("out")) {
  const slow = await fly({ at: BALCONY, yaw: OUT, keys: ["w"], seconds: 6, stop: `frame.at[2] > ${RAIL_Z + 14}`, name: "out" });
  if (opt.shots) await fly({ at: BALCONY, yaw: OUT, keys: ["Shift", "w"], seconds: 2.2, strip: true, name: "strip" }).then(() => strip(`push-${opt.backend}.png`));
  const fast = await fly({ at: BALCONY, yaw: OUT, keys: ["Shift", "w"], seconds: 6, stop: `frame.at[2] > ${RAIL_Z + 20}`, name: "out boost" });
  const [a, b] = [slow, fast].map(measure);
  check("over the rail there is one push", slow.pushes.length === 1 && fast.pushes.length === 1, `${slow.pushes.length} and ${fast.pushes.length}`);
  check("it is stronger with boost", fast.pushes[0]?.strength > slow.pushes[0]?.strength, [slow, fast].map(({ pushes }) => n(pushes[0]?.strength ?? 0, 2)).join(", "));
  check("one hears it", slow.pushes[0]?.sounds > 0 && fast.pushes[0]?.sounds > 0, `${slow.pushes[0]?.sounds} and ${fast.pushes[0]?.sounds} sounds begin with it`);
  check("four metres past the rail it is fast", a.at[2] > 3.5 * CRUISE && b.at[2] > 3.5 * BOOST);
  check("far out it is four times as fast as in the room", a.top > 4 * CRUISE && b.top > 4 * BOOST);
  check("the camera falls behind with the push", b.behind[1] > b.behind[0] + 0.12);
  console.log(`      without boost: ${say(a)}\n      with boost: ${say(b)}`);
}
if (parts.includes("hover")) {
  await page.evaluate(([at, yaw]) => {
    window.officeWorld.place(at, yaw, 0);
    Object.assign(window.flight, { frames: [], pushes: [], pictures: null, on: true });
  }, [[1.62, 1.32, RAIL_Z - 0.2], OUT]);
  for (let turn = 0; turn < 9; turn++) {
    const key = await page.evaluate((line) => (window.officeWorld.state.drone.position.z < line ? "w" : "s"), RAIL_Z);
    await page.keyboard.down(key);
    await page.waitForTimeout(350);
    await page.keyboard.up(key);
  }
  const { crossings, pushes, z } = await page.evaluate(() => ({ crossings: window.flight.frames.filter(({ crossed }) => crossed).length, pushes: window.flight.pushes.length, z: window.officeWorld.state.drone.position.z }));
  check("to and fro on the line there is no row of pushes", crossings > 1 && pushes <= 1 && Math.abs(z - RAIL_Z) < 0.8, `${crossings} ways out, ${pushes} pushes`);
}
if (parts.includes("back")) {
  const { frames, pushes } = await fly({ at: [1.515, 1.25, 42], yaw: 0, keys: ["Shift", "w"], seconds: 9, stop: "frame.at[2] < -0.1", name: "back" });
  // The start of the flight is not the way back.
  const way = frames.filter(({ at, time }) => at[2] > 0 && time > frames[0].time + 1.5);
  const hard = way.reduce((a, b) => (b.pull > a.pull ? b : a));
  const atRail = frames.find(({ at }) => at[2] < RAIL_Z);
  check("at full speed it comes back into the room", frames.at(-1).at[2] < 0 && most(frames, "speed") > 4 * BOOST, `${n(most(frames, "speed"))} m/s, ${n(atRail?.speed ?? NaN)} m/s at the rail`);
  check("the way in is no jolt", hard.pull < 25 && most(way, "bump") === 0, `at most ${n(hard.pull)} m/s², ${n(hard.at[2] - RAIL_Z)} m before the rail`);
  check("flying in gives no push", pushes.length === 0);
}
if (parts.includes("gap")) {
  const { frames } = await fly({ ...GAP, keys: ["Shift", "w"], seconds: 6, stop: `frame.at[0] < ${GAP.at[0] - 24}`, name: "gap" });
  const inside = frames.filter(({ time }) => time > frames[0].time + 1.2);
  check("between two houses it is faster than in the room and touches nothing", most(inside, "speed") > 1.3 * BOOST && most(frames, "bump") === 0, `${n(Math.min(...inside.map(({ speed }) => speed)))} to ${n(most(inside, "speed"))} m/s, the 24 m in ${n(frames.at(-1).time - frames[0].time)} s`);
}
if (parts.includes("wall")) {
  const { frames } = await fly({ ...WALL, keys: ["Shift", "w"], seconds: 9, stop: "frame.bump > 0", name: "wall" });
  check("a wall meets it slowly, however fast it came", most(frames, "speed") > 4 * BOOST && most(frames, "bump") > 0.5 && most(frames, "bump") < 1.3 * BOOST, `${n(most(frames, "speed"))} m/s on the way, ${n(most(frames, "bump"))} m/s at the wall`);
}
if (parts.includes("edges"))
  for (const { name, at, yaw, axis, edge, keys } of EDGES) {
    const { frames } = await fly({ at, yaw, keys, seconds: 8, stop: `frame.speed < 0.3 && Math.abs(frame.at[${axis}] - ${edge}) < 0.5`, name: `edge ${name}` });
    const slows = frames.slice(frames.findIndex(({ speed }) => speed === most(frames, "speed")));
    const over = Math.max(...frames.map(({ at }) => (at[axis] - edge) * Math.sign(edge - frames[0].at[axis])));
    check(`the ${name} edge of the air stops it softly`, Math.abs(frames.at(-1).at[axis] - edge) < 0.5 && most(slows, "pull") < 15, `from ${n(most(frames, "speed"))} m/s in ${n(slows.at(-1).time - slows[0].time)} s, at most ${n(most(slows, "pull"))} m/s²${over > 0.05 ? `, ${n(over, 2)} m over it` : ""}`);
  }
if (parts.includes("mute")) {
  await page.keyboard.press("m");
  await page.waitForTimeout(500);
  const { pushes } = await fly({ at: BALCONY, yaw: OUT, keys: ["Shift", "w"], seconds: 2, name: "mute" });
  check("with the sound off the push is silent", pushes.length === 1 && pushes[0].sounds === 0, `${pushes[0]?.sounds} sounds`);
  await page.keyboard.press("m");
}
if (parts.includes("calm")) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(300);
  const flown = await fly({ at: BALCONY, yaw: OUT, keys: ["Shift", "w"], seconds: 6, stop: `frame.at[2] > ${RAIL_Z + 20}`, name: "calm" });
  const it = measure(flown);
  check("with less motion the push and the speed are the same", flown.pushes.length === 1 && it.at[2] > 3.5 * BOOST && it.top > 4 * BOOST);
  check("and the camera stays where it is", it.behind[1] < it.behind[0] + 0.08, say(it));
}
await browser.close();

if (opt.log) writeFileSync(opt.log, JSON.stringify(log));
check("the console is clean", problems.length === 0, problems.join(" | "));
console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
