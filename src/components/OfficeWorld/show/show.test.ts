// Run with: npm run test:office
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { PerspectiveCamera, Scene, Vector3 } from "three";
import { loadFile } from "../objects/load-registry.ts";
import type { Feature, MakeFeature, WorldContext } from "../scene/feature";
import { createDrone, type Drone } from "../sim/drone.ts";
import { Signals } from "../sim/signals.ts";

/** The states of the show, in a world that has only what the show asks for. */

type Files = {
  show: { default: MakeFeature };
  now: typeof import("./show-now");
  levels: typeof import("../render/levels");
  weather: typeof import("../outside/weather");
};
const { default: make } = await loadFile<Files["show"]>("show/index.ts");
const { showNews, fountainsNow } = await loadFile<Files["now"]>("show/show-now.ts");
const { createLevels } = await loadFile<Files["levels"]>("render/levels.ts");
const { weatherOf } = await loadFile<Files["weather"]>("outside/weather.ts");

const TICK = 1 / 60;
const RAIL = new Vector3(2.5, 1.34, 1.18);

const page = new EventTarget();
Object.assign(globalThis, {
  window: new EventTarget(),
  document: Object.assign(page, { hidden: false, pointerLockElement: null, hasFocus: () => true }),
  requestAnimationFrame: setImmediate,
});

/** Counts who still listens. */
class CountedSignals extends Signals {
  open = 0;
  override on: Signals["on"] = (name, listener) => {
    const end = super.on(name, listener);
    this.open++;
    return () => {
      this.open--;
      end();
    };
  };
}

let signals: CountedSignals;
let drone: Drone;
let camera: PerspectiveCamera;
let world: WorldContext;
/** Lets the water compile, or fail. */
let compiled: { resolve: () => void; reject: (error: Error) => void };
let shows: boolean[];
let made: Feature | null;
let time: number;

beforeEach(() => {
  signals = new CountedSignals();
  shows = [];
  signals.on("show", (on) => shows.push(on));
  drone = createDrone(RAIL, Math.PI);
  camera = new PerspectiveCamera(60, 16 / 9);
  camera.position.copy(RAIL).z -= 0.3;
  camera.lookAt(RAIL);
  const levels = createLevels();
  const wait = new Promise<void>((resolve, reject) => (compiled = { resolve, reject }));
  world = {
    levels,
    signals,
    drone,
    camera,
    scene: new Scene(),
    quality: { jets: 80 },
    cut: () => camera.position.copy(drone.position),
    compile: () => wait,
    part: () => new Promise(() => undefined),
  } as unknown as WorldContext;
  made = null;
  // The visitor has been here for a while.
  time = 100;
});

afterEach(() => made?.dispose());

/** The world for some seconds. `meanwhile` stands for the other features. */
function run(seconds: number, calm = false, meanwhile: () => void = () => undefined): void {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    time += calm ? 0 : TICK;
    weatherOf(world.levels).clock.value = time;
    drone.watch?.(TICK);
    meanwhile();
    made?.update?.({ dt: TICK, time, night: 1, calm });
  }
}

async function ready(): Promise<void> {
  const coming = make(world);
  compiled.resolve();
  made = await coming;
}

test("a show that is not ready takes neither the drone nor the picture", async () => {
  const coming = make(world);
  signals.emit("askShow", true);
  assert.deepEqual(shows, []);
  assert.equal(drone.guide ?? drone.watch, null);
  compiled.resolve();
  made = await coming;
  signals.emit("askShow", true);
  assert.deepEqual(shows, [], "it does not know yet what time it is, and whether the visitor wants less motion");
  run(TICK);
  signals.emit("askShow", true);
  assert.deepEqual(shows, [true]);
});

test("a start right after the first frame plays from the beginning to the end", async () => {
  for (const [calm, piece, seconds] of [[false, "show", 40], [true, "calm", 20]] as const) {
    shows.length = 0;
    await ready();
    run(TICK, calm);
    signals.emit("askShow", true);
    run(1, calm);
    assert.equal(fountainsNow.piece, piece);
    assert.ok(fountainsNow.seconds < 1.1, `${fountainsNow.seconds} s after one second`);
    run(seconds - 2, calm);
    assert.deepEqual(shows, [true]);
    run(2, calm);
    assert.deepEqual(shows, [true, false]);
    assert.equal(showNews.read(), "over");
    made?.dispose();
  }
});

test("water that does not compile leaves nobody listening", async () => {
  const before = signals.open;
  const coming = make(world);
  assert.ok(signals.open > before);
  compiled.reject(new Error("a test"));
  await assert.rejects(Promise.resolve(coming), /a test/);
  assert.equal(signals.open, before);
});

test("the page has no listener before the water is ready: a visitor who leaves stops the compile for good", async (t) => {
  const heard: string[] = [];
  for (const target of [window, document])
    t.mock.method(target, "addEventListener", (name: string) => heard.push(name));
  const coming = make(world);
  await new Promise(setImmediate);
  assert.deepEqual(heard, []);
  compiled.resolve();
  made = await coming;
  assert.deepEqual(heard.sort(), ["keydown", "pointerlockchange", "visibilitychange"]);
});

test("an object with an eye of its own does not take the picture from the show", async () => {
  const eyes: Vector3[] = [];
  for (const meanwhile of [undefined, () => (drone.watch = () => camera.position.copy(RAIL))]) {
    camera.position.copy(RAIL);
    camera.lookAt(0, 0, 100);
    await ready();
    run(TICK);
    signals.emit("askShow", true);
    run(4, false, meanwhile);
    eyes.push(camera.position.clone());
    made?.dispose();
    drone.watch = null;
  }
  const [alone, both] = eyes;
  assert.ok(alone.z > 60, `the eye is at ${alone.z.toFixed(0)} m`);
  assert.ok(alone.distanceTo(both) < 0.01, `${alone.toArray()} and ${both.toArray()}`);
});
