import { MathUtils, Vector3 } from "three";
import { WINDOW } from "@site/src/data/office-world";
import { ShowButton } from "../objects/balcony/show-button";
import { ThroughWindow } from "../outside/through-window";
import { weatherOf, type Weather } from "../outside/weather";
import { tallIn } from "../render/lens.ts";
import type { Feature, Frame, Look, MakeFeature, WorldContext } from "../scene/feature";
import { BorrowedNight } from "../sim/borrowed-night.ts";
import type { Pilot } from "../sim/drone.ts";
import { Programme, secondsOf } from "./programme.ts";
import { showEye, stillEye, type Eye } from "./show-eye.ts";
import { forgetShow, fountainsNow, showDark, showNews } from "./show-now";
import { Water } from "./water";

/** Milliseconds a frame for the plan of all pieces, until it is written. */
const WRITES = 4;
/** The page is dark after this long, seconds, and the picture changes then. */
const DIP = 0.25;
/** A flight key that is down so soon after the press was down before it, seconds. */
const PRESS = 0.3;
/** Seconds that the page says why there is no show now. */
const REFUSES = 7;

/** `opens`: the page goes dark before the still view of a visitor who asked for less motion. `closes`: on the way back. */
type State = "idle" | "opens" | "plays" | "closes";

const facing = new Vector3();

/** The fountains with their show: what the button starts, where the eye goes meanwhile, and every way back. */
class FountainShow implements Feature {
  private readonly programme = new Programme();
  private readonly water: Water;
  private readonly weather: Weather;
  private readonly view = new ThroughWindow();
  private readonly night: BorrowedNight;
  private readonly leaving = new AbortController();
  private readonly off: (() => void)[];
  /** It answers the button from its first frame on, which brings the clock and the choice of less motion. */
  private answers = false;
  /** What else ends the show. It listens only then: a wish from before the start belongs to the use of objects. */
  private whileOn: (() => void)[] = [];
  private button: ShowButton | null = null;

  private state: State = "idle";
  /** Seconds in this state, and since the press. */
  private since = 0;
  private age = 0;
  /** The visitor asked for less motion, now and when this show began. */
  private calm = false;
  private still = false;
  private from: Eye = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  /** The clock of the world stands still for less motion, but the water of the calm show moves. */
  private extra = 0;
  private refused = 0;
  /** The show has the picture. */
  private leads = false;
  /** The visitor flew out of it. */
  private flown = false;

  private dragon = false;
  private panel = false;
  private flying = false;
  private locked = false;
  /** Flight keys that were down at the press: they count again once the visitor lets go of them. */
  private readonly held = { forward: 0, right: 0, up: 0 };
  private fresh = false;

  constructor(private readonly world: WorldContext) {
    const { levels, quality, signals } = world;
    this.weather = weatherOf(levels);
    this.water = new Water(levels, quality.jets);
    this.water.root.userData.programme = this.programme;
    this.view.add(this.water.root);
    this.night = new BorrowedNight(signals, levels.night.value > 0.5);
    this.off = [
      signals.on("dragon", (on) => (this.dragon = on)),
      signals.on("panel", (id) => (this.panel = id !== null)),
      signals.on("flying", (id) => (this.flying = id !== null)),
    ];
  }

  private listen(): void {
    const { signal } = this.leaving;
    window.addEventListener("keydown", (e) => e.code === "Escape" && this.finish(), { signal });
    document.addEventListener(
      "pointerlockchange",
      () => {
        const { locked } = this;
        this.locked = document.pointerLockElement !== null;
        // Escape frees the mouse and gives no key event. Another window that takes the focus frees it too.
        if (locked && !this.locked && document.hasFocus()) this.finish();
      },
      { signal },
    );
    // A hidden page draws no frame in which the view could go dark.
    document.addEventListener("visibilitychange", () => document.hidden && this.comeBack(), { signal });
  }

  /** Compiles everything ahead of the first press, and writes the plan of all pieces. */
  async prepare(): Promise<void> {
    const { world, water } = this;
    const write = async (): Promise<void> => {
      while (!water.prepare(WRITES)) await new Promise(requestAnimationFrame);
    };
    await Promise.all([world.compile(water.root), write()]);
    // Not earlier: a visitor who leaves stops the compile for good, and then nobody disposes this show.
    this.listen();
    world.scene.add(water.root);
    void world.part("balcony").then(
      async () => {
        if (this.leaving.signal.aborted) return;
        const button = new ShowButton(world);
        await world.compile(button.mesh, "outdoors");
        if (this.leaving.signal.aborted) return button.dispose();
        this.view.add(button.mesh);
        world.scene.add(button.mesh);
        this.button = button;
      },
      // The world reports a part that fails. Without a rail there is no button.
      () => undefined,
    );
  }

  private start(): void {
    if (this.state !== "idle") return;
    const { signals, camera } = this.world;
    if (this.dragon) {
      this.refused = REFUSES;
      showNews.write("refused");
      return;
    }
    this.still = this.calm;
    this.age = 0;
    this.fresh = true;
    this.flown = false;
    this.locked = document.pointerLockElement !== null;
    this.refused = 0;
    this.button?.press();
    camera.getWorldDirection(facing);
    const { x, y, z } = camera.position;
    this.from = { x, y, z, yaw: Math.atan2(-facing.x, -facing.z), pitch: Math.asin(MathUtils.clamp(facing.y, -1, 1)) };
    signals.emit("askClose");
    this.whileOn = [
      signals.on("askUse", () => this.finish()),
      signals.on("askPlace", () => this.finish(true)),
      signals.on("reset", () => this.finish(true)),
    ];
    this.night.take();
    signals.emit("show", true);
    showNews.write(this.still ? "calm" : "plays");
    this.enter(this.still ? "opens" : "plays");
    this.holdDrone();
  }

  private enter(state: State): void {
    this.state = state;
    this.since = 0;
    showDark.write(state === "opens" || state === "closes");
    if (state !== "plays") return;
    this.programme.play(this.still ? "calm" : "show");
    this.leads = true;
    this.world.drone.watch = this.watch;
  }

  /** Goes dark and then back to the drone. `free`: something else flies the drone from now on. */
  private finish(free = false): void {
    if (this.state === "idle") return;
    if (free) this.freeDrone();
    if (this.state === "closes") return;
    this.programme.end();
    this.enter("closes");
  }

  /** The visitor has the drone again, in the dark. */
  private comeBack(): void {
    if (this.state === "idle") return;
    const { drone, signals, cut } = this.world;
    this.programme.end();
    this.leads = false;
    if (drone.watch === this.watch) drone.watch = null;
    this.freeDrone();
    cut();
    this.ignore();
    this.enter("idle");
    this.night.giveBack();
    signals.emit("show", false);
    showNews.write(this.flown ? "flown" : "over");
  }

  private ignore(): void {
    for (const end of this.whileOn) end();
    this.whileOn = [];
  }

  private readonly hold = (): void => undefined;
  /** The autopilot first ends the flight that led to the button. */
  private holdDrone(): void {
    const { drone } = this.world;
    if (this.flying || drone.guide) return;
    drone.guide = this.hold;
  }

  private freeDrone(): void {
    const { drone } = this.world;
    if (drone.guide !== this.hold) return;
    drone.guide = null;
    drone.velocity.set(0, 0, 0);
  }

  /** The eye of the frame that comes. The clock moves on in `update`, which no other object can take away. */
  private readonly watch = (dt: number): void => this.look(this.age + dt);

  private look(age: number): void {
    const { camera } = this.world;
    const across = tallIn(camera.aspect) * camera.aspect;
    const { x, y, z, yaw, pitch } = this.still ? stillEye(across) : showEye(this.from, age, across);
    camera.position.set(x, y, z);
    camera.up.set(0, 1, 0);
    const flat = Math.cos(pitch);
    camera.lookAt(x - Math.sin(yaw) * flat, y + Math.sin(pitch), z - Math.cos(yaw) * flat);
    camera.updateMatrixWorld();
  }

  steer = (_dt: number, pilot: Pilot, look: Look): boolean => {
    if (this.state === "idle") return false;
    if (this.takesOver(pilot)) {
      this.flown = true;
      this.finish();
    }
    pilot.forward = pilot.right = pilot.up = 0;
    look.yaw = look.pitch = 0;
    return this.world.drone.guide === this.hold;
  };

  private takesOver(pilot: Pilot): boolean {
    const { held } = this;
    let pressed = false;
    for (const axis of ["forward", "right", "up"] as const) {
      const now = pilot[axis];
      if (this.fresh && this.age < PRESS) held[axis] = now;
      else if (Math.abs(now) < 0.05) held[axis] = 0;
      else if (Math.abs(now - held[axis]) > 0.3) pressed = true;
    }
    this.fresh = false;
    return pressed;
  }

  click = (): boolean => this.state !== "idle";

  update = ({ dt, calm }: Frame): void => {
    const { programme, water, world, weather } = this;
    this.calm = calm;
    this.since += dt;
    if (this.state !== "idle") {
      this.age += dt;
      if (this.state !== "closes") this.holdDrone();
    }
    if (this.leads) {
      // An object with an eye of its own, such as the tiny door, may have taken the camera or moved it.
      world.drone.watch = this.watch;
      this.look(this.age);
    }
    if (calm && (this.state !== "idle" || programme.falls)) this.extra += dt;
    if (this.state === "opens" && this.since >= DIP) this.enter("plays");
    else if (this.state === "closes" && this.since >= DIP) this.comeBack();

    const quiet = this.state === "idle" && !this.panel && !this.dragon && !calm;
    programme.advance(weather.clock.value + this.extra, quiet);
    if (this.state === "plays" && this.since >= secondsOf(this.still ? "calm" : "show")) this.finish();
    water.update(programme);
    fountainsNow.piece = programme.playing.name;
    fountainsNow.seconds = programme.seconds;
    fountainsNow.rush = water.rush;
    this.view.update(world.camera.position.z < WINDOW.z && world.drone.position.z < WINDOW.z);
    this.button?.update(dt, programme.playing.name !== "rest", calm);
    if (!this.answers) this.off.push(world.signals.on("askShow", (on) => (on ? this.start() : this.finish())));
    this.answers = true;

    if (this.refused <= 0) return;
    this.refused -= dt;
    if (this.refused <= 0) showNews.write("none");
  };

  dispose = (): void => {
    this.leaving.abort();
    const { drone } = this.world;
    if (drone.watch === this.watch) drone.watch = null;
    this.freeDrone();
    for (const end of this.off) end();
    this.ignore();
    if (this.state !== "idle") this.world.signals.emit("show", false);
    this.night.dispose();
    forgetShow();
    this.button?.dispose();
    this.water.dispose();
  };
}

const make: MakeFeature = async (world) => {
  const show = new FountainShow(world);
  try {
    await show.prepare();
  } catch (error) {
    show.dispose();
    throw error;
  }
  return show;
};

export default make;
