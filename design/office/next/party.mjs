// The party for the fifth goal and the gold trophy that stays: with real goals, the ball thrown into the net.
//
//   node design/office/next/party.mjs [--base http://localhost:3120] [--backend webgpu|webgl2]
//     [--part play,solid,waits,sound,calm,touch,again] [--light night|day] [--shots <folder>]
// play: five goals, the flashes in each second, the pace of the frames, the light afterwards, and no second party.
// solid: the drone and the ball fly into the trophy and get away, and R leaves it there. waits: the dragon and the
// fountain show go first. sound: the crowd follows the sound switch; nothing plays through the speakers. calm: a visitor
// who asked for less motion. touch: phones, where no word may cover a button, the drone or the line of news. again: the
// next visit starts without the trophy. Each part is a visit of its own, about 40 s long. open-world.mjs says how to
// point it at Playwright. Exits 1 when a check fails or the console has a problem.

import { mkdirSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { openWorld } from "./open-world.mjs";

const { values: opt } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3120" },
    backend: { type: "string", default: "webgpu" },
    part: { type: "string", default: "play,solid,waits,sound,calm,touch,again" },
    light: { type: "string", default: "night" },
    shots: { type: "string" },
  },
});
if (opt.shots) mkdirSync(opt.shots, { recursive: true });
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const AT_GOAL = [[2.5, 0.62, -1.75], Math.PI + 0.12, -0.28];
const TROPHY = { x: 3.195, z: -0.265, wide: 0.079, high: 0.4 };

/** Runs in the page before it: counts the shaders that are built while somebody waits, and the starts of the crowd. */
function watch() {
  window.built = 0;
  window.crowd = [];
  const count = (of, name) => {
    const real = of?.prototype[name];
    if (real)
      of.prototype[name] = function (...all) {
        window.built++;
        return real.apply(this, all);
      };
  };
  count(window.GPUDevice, "createRenderPipeline");
  count(window.WebGL2RenderingContext, "linkProgram");
  const { startRendering } = OfflineAudioContext.prototype;
  OfflineAudioContext.prototype.startRendering = async function () {
    const from = performance.now();
    const sound = await startRendering.call(this);
    window.drawn = performance.now() - from;
    return sound;
  };
  const { start, stop } = AudioBufferSourceNode.prototype;
  // No other sound is a single piece as long as the cheer.
  const cheers = (source) => source.buffer?.duration > 12 && !source.loop && source.context instanceof AudioContext;
  AudioBufferSourceNode.prototype.start = function (at, from) {
    if (cheers(this)) window.crowd.push({ from, ends: false });
    return start.call(this, at, from);
  };
  AudioBufferSourceNode.prototype.stop = function (at) {
    if (cheers(this)) window.crowd.at(-1).ends = true;
    return stop.call(this, at);
  };
}

async function visit({ viewport = { width: 1280, height: 720 }, dpr = 1, context = {} } = {}) {
  const opened = await openWorld({
    base: opt.base,
    backend: opt.backend,
    viewport,
    dpr,
    context,
    before: (page) => page.addInitScript(watch),
  });
  const { page, problems } = opened;
  const comes = (what, arg, timeout = 15_000) =>
    page.waitForFunction(what, arg, { timeout, polling: "raf" }).then(
      () => true,
      () => false,
    );
  const enter = async () => {
    await page.getByRole("button", { name: "Enter" }).click();
    await comes(() => ["party", "sound", "show"].every((name) => window.officeWorld.features.get(name)), null, 50_000);
    // What the room has under the confetti is known now, and nothing else compiles.
    await comes(() => window.officeWorld.features.get("party").laid && !window.officeWorld.turns.busy, null, 50_000);
    if (opt.light === "day") {
      await page.waitForSelector('[data-day="here"]', { timeout: 60_000 });
      await page.evaluate(() => window.officeWorld.context.signals.emit("askNight", false));
      await page.waitForTimeout(2500);
    }
    await page.evaluate(() => {
      const { signals } = window.officeWorld.context;
      window.heard = [];
      signals.on("party", (on) => window.heard.push(on));
    });
    await place(...AT_GOAL);
    await page.waitForTimeout(400);
  };
  const place = (...where) => page.evaluate((where) => window.officeWorld.place(...where), where);
  const throwBall = (at, speed) =>
    page.evaluate(
      ([at, speed]) => {
        const { ball } = window.officeWorld.state;
        ball.position.set(...at);
        ball.velocity.set(...speed);
        ball.spin.set(0, 0, 0);
        ball.resting = false;
      },
      [at, speed],
    );
  /** Goals with the ball itself. */
  const score = async (times) => {
    for (let i = 0; i < times; i++) {
      const before = await page.evaluate(() => window.officeWorld.state.goals);
      await throwBall([2.6 + 0.04 * i, 0.12, -0.8], [0, 0, 2.4]);
      if (!(await comes((g) => window.officeWorld.state.goals > g, before, 4000))) check("a thrown ball scores", false);
    }
  };
  const shot = (name) =>
    opt.shots ? page.screenshot({ path: path.join(opt.shots, `party-${name}-${opt.light}-${opt.backend}.png`) }) : undefined;
  const said = () => page.locator('[role="status"]').allTextContents().then((all) => all.filter(Boolean));
  const word = () => page.evaluate(() => [...document.querySelectorAll("p[data-party]")].map((p) => p.textContent).join());
  const trophy = () => page.evaluate(() => window.officeWorld.context.scene.getObjectByName("Trophy").visible);
  const finish = async (where) => {
    check(`the console is clean (${where})`, problems.length === 0, JSON.stringify(problems).slice(0, 800));
    await opened.browser.close();
  };
  return { ...opened, enter, place, throwBall, score, comes, shot, said, word, trophy, finish };
}

/** Notes each frame from now on: how long it took, and the light of the room in it. */
const record = (page) =>
  page.evaluate(() => {
    const world = window.officeWorld;
    const { levels } = world.state;
    window.frames = [];
    let last = performance.now();
    const { frame } = world;
    world.frame = (...all) => {
      const from = performance.now();
      frame.apply(world, all);
      const { x, y, z } = levels.strips.value;
      window.frames.push({
        gap: from - last,
        work: performance.now() - from,
        time: levels.time.value,
        goals: world.state.goals,
        party: window.heard.at(-1) === true,
        house: levels.house.value,
        strips: levels.led.value * (0.2126 * x + 0.7152 * y + 0.0722 * z),
        goal: Math.max(levels.party.value, levels.goal.value) * (0.2126 * x + 0.7152 * y + 0.0722 * z),
      });
      last = from;
    };
  });

/** The seconds of the flashes: a rise and a fall by a tenth of the full range, or a fall and a rise (WCAG 2.3.1). */
function flashes(frames, light) {
  const turns = [];
  let [low, high, last] = [Infinity, -Infinity, ""];
  for (const f of frames) {
    const v = light(f);
    [low, high] = [Math.min(low, v), Math.max(high, v)];
    const turn = last !== "rise" && v - low >= 0.1 ? "rise" : last !== "fall" && high - v >= 0.1 ? "fall" : "";
    if (!turn) continue;
    last = turn;
    turns.push(f.time);
    low = high = v;
  }
  return turns.filter((_, i) => i % 2 === 1);
}
const mostInASecond = (at) => Math.max(0, ...at.map((from) => at.filter((t) => t >= from && t < from + 1).length));

const PARTS = {
  async play() {
    const v = await visit();
    const { page } = v;
    await v.enter();
    await v.score(4);
    check("four goals bring neither a party nor a trophy", (await page.evaluate(() => window.heard.length)) === 0 && !(await v.trophy()));
    check('the word is "Goal"', (await v.word()) === "Goal", await v.word());
    await page.waitForTimeout(1800);
    await record(page);
    await page.waitForTimeout(3000);
    const built = await page.evaluate(() => window.built);
    await v.score(1);
    check('at once the word is "5 goals!"', (await v.comes(() => document.querySelector("p[data-party]")?.textContent === "5 goals!", null, 600)), await v.word());
    check("the party begins", await v.comes(() => window.heard.length === 1, null, 3000));
    const noLightning = () => page.evaluate(() => {
      let weather = null;
      window.officeWorld.context.scene.traverse((o) => (weather ??= o.userData.weather ?? null));
      return weather.noLightning;
    });
    check("lightning waits for its end", await noLightning());
    await page.waitForTimeout(700);
    await v.shot("large");
    const said = await v.said();
    check("a screen reader hears the count once, and of the trophy", said.filter((s) => s.includes("5 goals")).length === 1 && said.some((s) => s.includes("trophy")), said.join(" | "));
    check("the trophy stands there", await v.trophy());
    await page.waitForTimeout(1900);
    await v.shot("small");
    check("no shader is built for it", (await page.evaluate(() => window.built)) === built, `${(await page.evaluate(() => window.built)) - built} built`);
    check("the party ends", await v.comes(() => window.heard.length === 2, null, 12_000));
    check("and lightning may come again", !(await noLightning()));
    await page.waitForTimeout(400);
    const { frames, light, draws } = await page.evaluate(() => {
      const { levels } = window.officeWorld.state;
      const draws = [];
      window.officeWorld.context.scene.getObjectByName("Party").traverse((o) => {
        if (!o.isMesh) return;
        const { index, instanceCount, attributes } = o.geometry;
        draws.push([o.name, Math.round((index ?? attributes.position).count / 3) * (Number.isFinite(instanceCount) ? instanceCount : 1)]);
      });
      const { house, party, led, night, strips, mint } = levels;
      const back = { house: house.value, party: party.value, strips: strips.value.distanceTo(mint.value), led: led.value - night.value };
      return { frames: window.frames, light: back, draws };
    });
    check("then the room has its own light again", light.house === 1 && light.party === 0 && light.strips < 1e-6 && light.led === 0, JSON.stringify(light));
    const start = frames.findIndex((f) => f.goals === 5);
    const during = frames.slice(start - 1);
    for (const [name, of] of [["far wall", (f) => f.house * (0.5 + 0.12 * f.strips)], ["wall behind the goal", (f) => f.house * 0.25 + f.goal]]) {
      const at = flashes(during, of);
      check(`the ${name} flashes, at most three times in a second`, at.length >= 8 && mostInASecond(at) <= 3, `${at.length} flashes, ${mostInASecond(at)} in the busiest second`);
    }
    const pace = (list) => {
      const by = (key) => list.map((f) => f[key]).sort((a, b) => a - b);
      const [gap, work] = [by("gap"), by("work")];
      const ms = (all, share) => all[Math.min(all.length - 1, Math.floor(all.length * share))].toFixed(1);
      return `gap ${ms(gap, 0.5)} ms, longest ${ms(gap, 1)}; code ${ms(work, 0.5)} ms, longest ${ms(work, 1)}; ${list.length} frames`;
    };
    const first = during.findIndex((f) => f.party);
    console.log(`before    ${pace(frames.slice(0, start - 1))}`);
    console.log(`its start ${pace(during.slice(0, during.findIndex((f) => f.time > during[first].time + 1.5)))}`);
    console.log(`all of it ${pace(during)}`);
    console.log(`draws     ${draws.map(([name, triangles]) => `${name} ${triangles}`).join(", ")} triangles`);
    check("a frame at its start keeps the pace", Math.max(...during.slice(1, 120).map((f) => f.work)) < 30);
    await v.score(2);
    await page.waitForTimeout(1200);
    check("more goals bring no second party", (await page.evaluate(() => window.heard.length)) === 2 && (await v.word()) !== "5 goals!");
    await v.shot("after");
    await v.finish("play");
  },

  async solid() {
    const v = await visit();
    const { page } = v;
    await v.enter();
    await v.score(5);
    check("the trophy comes", await v.comes(() => window.officeWorld.features.get("party").solid, null, 4000));
    const { x, z } = TROPHY;
    let nearest = Infinity;
    for (const [name, from, yaw] of [
      ["the front", [x - 0.05, 0.25, z - 0.9], Math.PI],
      ["the side of the room", [x - 0.62, 0.62, z - 0.7], Math.PI + 0.72],
    ]) {
      await v.place(from, yaw, -0.05);
      await page.keyboard.down("w");
      await page.waitForTimeout(1300);
      const { d, y } = await page.evaluate(([x, z]) => {
        const { position } = window.officeWorld.state.drone;
        return { d: Math.hypot(position.x - x, position.z - z), y: position.y };
      }, [x, z]);
      nearest = Math.min(nearest, y < TROPHY.high ? d : Infinity);
      await page.keyboard.up("w");
      await page.keyboard.down("s");
      await page.waitForTimeout(1100);
      await page.keyboard.up("s");
      const away = await page.evaluate(([x, z]) => Math.hypot(window.officeWorld.state.drone.position.x - x, window.officeWorld.state.drone.position.z - z), [x, z]);
      check(`the drone meets it from ${name} and flies away again`, away > 0.45, `${d.toFixed(2)} m at the trophy, ${away.toFixed(2)} m after`);
    }
    check("the drone never gets inside", nearest > TROPHY.wide, `${nearest.toFixed(3)} m from its middle`);
    await v.place(...AT_GOAL);
    for (const [name, at, speed] of [
      ["from above", [x, 0.75, z], [0, 0, 0]],
      ["from the front", [x - 0.03, 0.14, z - 1], [0, 0.4, 3]],
    ]) {
      await v.throwBall(at, speed);
      await page.waitForTimeout(3600);
      const ball = await page.evaluate(() => window.officeWorld.state.ball.position.toArray());
      check(`a ball ${name} rolls back into the room`, ball[1] < 0.14 && ball[2] < -0.42, ball.map((n) => n.toFixed(2)).join(", "));
    }
    await page.keyboard.press("r");
    await page.waitForTimeout(500);
    check("R leaves it there, and solid", (await v.trophy()) && (await page.evaluate(() => window.officeWorld.features.get("party").solid !== null)));
    await v.finish("solid");
  },

  async waits() {
    const v = await visit();
    const { page } = v;
    await v.enter();
    await v.score(4);
    await page.evaluate(() => window.officeWorld.context.signals.emit("askShow", true));
    check("the show begins", await v.comes(() => document.querySelector('[data-show="true"]'), null, 15_000));
    await v.score(1);
    check('the fifth goal has its word during the show', (await v.word()) === "5 goals!", await v.word());
    await page.waitForTimeout(3000);
    check("no party beside the show", (await page.evaluate(() => window.heard.length)) === 0 && !(await v.trophy()));
    await page.evaluate(() => {
      const { signals } = window.officeWorld.context;
      signals.emit("dragon", true);
      signals.emit("askShow", false);
    });
    check("the show ends", await v.comes(() => !document.querySelector('[data-show="true"]'), null, 8000));
    await page.waitForTimeout(2000);
    check("no party beside the dragon", (await page.evaluate(() => window.heard.length)) === 0);
    await page.evaluate(() => window.officeWorld.context.signals.emit("dragon", false));
    check("then it comes, with its word", (await v.comes(() => window.heard[0] === true, null, 3000)) && (await v.comes(() => document.querySelector("p[data-party]")?.textContent === "5 goals!", null, 1000)));
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.officeWorld.context.signals.emit("dragon", true));
    check("a dragon that rises meanwhile ends it", await v.comes(() => window.heard[1] === false, null, 1000));
    await page.waitForTimeout(700);
    const light = await page.evaluate(() => [window.officeWorld.state.levels.house.value, window.officeWorld.state.levels.party.value]);
    check("and has the light for itself", light.join() === "1,0", light.join());
    check("the trophy stays", await v.trophy());
    await v.finish("waits");
  },

  async sound() {
    const v = await visit();
    const { page } = v;
    await v.enter();
    const crowd = () => page.evaluate(() => window.crowd);
    await record(page);
    await v.score(1);
    check("the first goal has the crowd drawn", await v.comes(() => window.drawn, null, 8000), `${Math.round(await page.evaluate(() => window.drawn))} ms`);
    await page.waitForTimeout(300);
    const longest = await page.evaluate(() => Math.max(...window.frames.slice(1).map((f) => f.gap)));
    check("and no frame waits for it", longest < 50, `longest ${longest.toFixed(1)} ms`);
    await v.score(4);
    check("the crowd cheers", await v.comes(() => window.crowd.length === 1, null, 3000));
    let [now] = await crowd();
    check("from the start of the cheer", now?.from < 0.2, `${now?.from}`);
    await page.waitForTimeout(1500);
    await page.keyboard.press("m");
    await page.waitForTimeout(500);
    [now] = await crowd();
    check("it stops when the sound goes off", now?.ends === true);
    await page.waitForTimeout(700);
    check("and stays silent", (await crowd()).length === 1);
    await page.keyboard.press("m");
    check("it comes back with the sound", await v.comes(() => window.crowd.length === 2, null, 2000));
    now = (await crowd())[1];
    check("at the place where the party is", now?.from > 2.4 && now?.from < 6, `${now?.from?.toFixed(1)} s`);
    await v.comes(() => window.heard.length === 2, null, 12_000);
    await page.waitForTimeout(200);
    check("it fades with the end of the party", (await crowd())[1].ends);
    await page.keyboard.press("m");
    await page.waitForTimeout(400);
    await page.keyboard.press("m");
    await page.waitForTimeout(700);
    check("and does not come again", (await crowd()).length === 2);
    await v.finish("sound");
  },

  async calm() {
    const v = await visit({ context: { reducedMotion: "reduce" } });
    const { page } = v;
    await v.enter();
    await v.score(4);
    await record(page);
    await v.score(1);
    check("the party begins", await v.comes(() => window.heard[0] === true, null, 3000));
    await page.waitForTimeout(2600);
    await v.shot("calm");
    check("the word shows and does not move", await page.evaluate(() => {
      const word = document.querySelector("p[data-party]");
      return word?.textContent === "5 goals!" && getComputedStyle(word).animationName === "none";
    }));
    check("the trophy stands there", await v.trophy());
    check("no confetti falls", await page.evaluate(() => !window.officeWorld.context.scene.getObjectByName("Confetti").visible));
    check("the crowd cheers", await v.comes(() => window.crowd.length === 1, null, 4000));
    await v.comes(() => window.heard.length === 2, null, 12_000);
    const frames = await page.evaluate(() => window.frames);
    const party = frames.filter((f) => f.party);
    const steady = party.filter((f) => f.time > party[0].time + 1.7 && f.time < party.at(-1).time - 1.8).map((f) => f.house * (0.5 + 0.12 * f.strips));
    check("its light is steady", Math.max(...steady) - Math.min(...steady) < 1e-3 && flashes(party, (f) => f.house * 0.25 + f.goal).length <= 1, `${steady.length} frames`);
    await v.finish("calm");
  },

  async touch() {
    for (const [width, height] of [[390, 844], [844, 390]]) {
      const v = await visit({ viewport: { width, height }, dpr: 2, context: { hasTouch: true, isMobile: true } });
      const { page } = v;
      await v.enter();
      await page.touchscreen.tap(width / 2, height * 0.7);
      await v.score(5);
      await v.comes(() => window.heard[0] === true, null, 3000);
      // As long as the line of news that comes with the party.
      await page.evaluate(() => window.officeWorld.context.signals.emit("lost", "test"));
      for (const [size, wait] of [["large", 700], ["small", 1900]]) {
        await page.waitForTimeout(wait);
        await v.shot(`${width}x${height}-${size}`);
        const covers = await page.evaluate(() => {
          const box = (e) => e.getBoundingClientRect();
          const word = box(document.querySelector("p[data-party]"));
          const meets = (r) => r.width > 0 && r.left < word.right && r.right > word.left && r.top < word.bottom && r.bottom > word.top;
          const shows = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
          const things = [...document.querySelectorAll('main button, main a, [data-party] ~ a, nav, [class*="notice"], [class*="pill"]')].filter(shows);
          const hit = things.filter((e) => meets(box(e))).map((e) => e.textContent.slice(0, 30));
          const { camera, drone } = window.officeWorld.state;
          const at = camera.toWindow(drone.position.clone().project(camera));
          if (((1 - at.y) / 2) * innerHeight < word.bottom + 8) hit.push("the drone");
          if (word.left < 0 || word.right > innerWidth) hit.push("the edge");
          return hit;
        });
        check(`${width}x${height}: the ${size} word covers nothing`, covers.length === 0, covers.join(", "));
      }
      await v.finish(`${width}x${height}`);
    }
  },

  async again() {
    const v = await visit();
    const { page } = v;
    await v.enter();
    await v.score(5);
    await v.comes(() => window.heard[0] === true, null, 3000);
    await page.waitForTimeout(1200);
    await page.evaluate(() => void (window.firstWorld = window.officeWorld));
    await page.evaluate(() => document.exitPointerLock());
    // Leaves in the middle of the party, and comes back without a new load of the page. The test server has no other pages.
    const gone = () => v.comes(() => !document.querySelector("[data-backend]"), null, 8000);
    if (await page.evaluate(() => "officePage" in window)) {
      await page.evaluate(() => window.officePage.leave());
      check("the world is gone", await gone());
      await page.evaluate(() => window.officePage.visit());
    } else {
      await page.getByRole("link", { name: "Mr. Kannah" }).first().click();
      check("the world is gone", await gone());
      await page.goBack();
    }
    await page.waitForSelector(`[data-ready="true"][data-backend="${opt.backend}"]`, { timeout: 60_000 });
    check("the next visit is another world", await page.evaluate(() => window.officeWorld !== window.firstWorld));
    await v.enter();
    check("it starts without the trophy, the party and the goals", !(await v.trophy()) && (await page.evaluate(() => window.officeWorld.state.goals)) === 0 && (await v.word()) === "");
    await v.score(4);
    check("four goals of the new visit bring no party", (await page.evaluate(() => window.heard.length)) === 0);
    await v.score(1);
    check("its fifth does", await v.comes(() => window.heard[0] === true, null, 3000));
    await v.finish("again");
  },
};

for (const name of opt.part.split(",")) {
  console.log(`-- ${name}, ${opt.backend}, ${opt.light}`);
  await PARTS[name]();
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
