import { MathUtils } from "three";
import type { Feature, Frame, MakeFeature, WorldContext } from "../../scene/feature";
import { coat, recolor } from "../../scene/drone-coat";
import { overlayOf } from "../../use/overlay.ts";
import type { Reaction } from "../types";
import { PadBoost } from "./landing-boost.ts";
import { coatOf, notLoaded, PLAIN, refusal, rememberCoat, type Coat } from "./landing-coat.ts";
import { PadEye } from "./landing-eye";
import { NOSE_OUT, OUT, PadFlight, PLATE } from "./landing-flight.ts";
import { BOOST_SECONDS } from "./landing-plan.ts";
import { PadRing } from "./landing-ring";
import { boostLeft, padAnswer, padDark, padNews, wornCoat } from "./landing-state";

/** Seconds in which the ring fills, and in which the drone takes its light at the start. */
const FILLS = 1.5;
const EMPTIES = 0.75;
/** Less than this share of the ring gives no boost. */
const ENOUGH = 0.1;
/** The ring is lit and goes dark this fast, 1/s. */
const LIGHTS = 9;
/** A drone that hangs still for this long has arrived, seconds. */
const SETTLED = 0.35;
/** The panel of the pad opens first, and then the skins get ready, seconds. */
const PANEL_FIRST = 0.7;
/** How hard the belly meets the plate, for the sound, m/s. */
const TOUCH = 0.34;
/** The ring's light on the belly is half as strong at this height, metres. */
const HALF_LIGHT = 0.07;
/** With less motion the start is a cut in the dark: when it comes, and when the view is light again, seconds. */
const DARK_AFTER = 0.17;
const LIGHT_AFTER = 0.31;

/** The landing pad: it takes the drone in, paints it, charges it and lets it go again. */
class LandingPad implements Feature {
  private readonly flight: PadFlight;
  private readonly eye: PadEye;
  private readonly ring: PadRing;
  private readonly boost = new PadBoost();
  /** The last coat that the drone really wore: a skin that does not load gives way to it. */
  private sure: Coat = coatOf(wornCoat.read()) ?? PLAIN;
  /** The visitor asked for a landing, and the drone is not in front of the bay yet. */
  private wanted = false;
  /** The autopilot has the drone for a flight. Null until the first word of one: this can load while it flies. */
  private flying: boolean | null = null;
  /** Seconds that the drone hangs still. */
  private still = 0;
  /** Seconds since the pad took the drone. */
  private held = 0;
  private wasDown = false;
  private landed = false;
  /** Seconds since the start with less motion began, or null. */
  private cutting: number | null = null;
  private calm = false;
  private gone = false;
  private readonly stop: () => void;

  constructor(private readonly world: WorldContext) {
    const { drone, camera, signals } = world;
    this.flight = new PadFlight(drone);
    this.flight.onTaken = () => {
      this.eye.end();
      this.cutting = null;
      padDark.write(false);
    };
    this.eye = new PadEye(camera);
    this.ring = new PadRing(world);
    this.stop = signals.on("flying", (id) => {
      this.flying = id !== null;
      if (this.flying && this.flight.phase === "leaving") this.flight.hurried = true;
    });
  }

  async show(): Promise<void> {
    await this.world.compile(this.ring.root);
    this.world.scene.add(this.ring.root);
  }

  reaction(): Reaction {
    return {
      use: () => (this.wanted = this.flight.phase === "away" || this.flight.phase === "leaving"),
      act: (action) => this.paint(action.replace(/^paint:/, "")),
      close: () => this.leave(),
    };
  }

  private paint(id: string): void {
    const next = coatOf(id);
    if (!next) return;
    const why = refusal(next);
    padAnswer.write(why === null ? null : { coat: next.id, words: why, at: performance.now() });
    if (why !== null || next.id === wornCoat.read()) return;
    // Not before the drone wears it: a skin that breaks the page must not wait there at every visit.
    void this.dress(next).then((worn) => worn && rememberCoat(next.id));
  }

  /** Gives whether the drone wears it in the end. */
  private async dress(next: Coat): Promise<boolean> {
    wornCoat.write(next.id);
    // The next visit writes there too, and this one may still wait for a file.
    const over = (): boolean => this.gone || wornCoat.read() !== next.id;
    try {
      await this.world.wardrobe.wear(next.by ? next.id : null, () => recolor(next.color, this.calm));
    } catch (error) {
      if (!this.gone) console.warn(`[office-next] the skin "${next.id}" did not load.`, error);
      if (over()) return false;
      void this.dress(this.sure);
      padAnswer.write({ coat: next.id, words: notLoaded(next), at: performance.now() });
      return false;
    }
    if (over()) return false;
    this.sure = next;
    return true;
  }

  private land(): void {
    this.wanted = false;
    this.eye.go(this.calm);
    if (this.calm) {
      this.flight.stand();
      // The drone stands there in this picture already.
      this.watch(0);
    } else this.flight.land();
  }

  private readonly watch = (dt: number): void => {
    const { drone, levels, signals } = this.world;
    this.eye.update(dt, levels.time.value, drone, overlayOf(signals).covered, this.calm);
  };

  private leave(): void {
    this.wanted = false;
    // With less motion the drone does not fly out: it is there while the view is dark.
    if (this.calm && this.flight.phase === "standing") {
      this.cutting ??= 0;
      return;
    }
    this.flight.leave();
    this.eye.leave();
  }

  /** The start of a visitor who asked for less motion. */
  private cutOut(dt: number): void {
    // The autopilot darkens the view itself and then takes the drone to its place.
    if (this.cutting === null || this.flying) return;
    const before = this.cutting;
    this.cutting += dt;
    padDark.write(this.cutting < LIGHT_AFTER);
    if (before <= DARK_AFTER && this.cutting > DARK_AFTER) {
      const { drone, cut } = this.world;
      this.flight.letGo();
      this.eye.end();
      drone.position.copy(OUT);
      drone.velocity.set(0, 0, 0);
      drone.yaw = NOSE_OUT;
      cut();
    }
    if (this.cutting >= LIGHT_AFTER) this.cutting = null;
  }

  update({ dt, calm }: Frame): void {
    this.calm = calm;
    const { flight, eye, world } = this;
    this.still = world.drone.velocity.length() < 0.05 ? this.still + dt : 0;
    const there = this.flying === null ? this.still > SETTLED : !this.flying;
    if (this.wanted && there && flight.phase === "away" && this.cutting === null) this.land();
    this.cutOut(dt);
    this.charge(dt);
    // Whoever lands comes to pick a coat: the skins get ready on the way.
    this.held = flight.phase === "away" ? 0 : this.held + dt;
    if (this.held > PANEL_FIRST) void world.wardrobe.fill();
    // Another object may hold the camera.
    if (eye.on) world.drone.watch = this.watch;
    else if (world.drone.watch === this.watch) world.drone.watch = null;
    this.tell();
  }

  private charge(dt: number): void {
    const { flight, ring, boost, world, calm } = this;
    const { down } = flight;
    if (down && !this.wasDown && !calm) world.signals.emit("bump", TOUCH);
    if (!down && this.wasDown && ring.fill.value >= ENOUGH) boost.take(ring.fill.value);
    this.wasDown = down;

    const { fill, power } = ring;
    if (calm) fill.value = down ? 1 : 0;
    else fill.value = MathUtils.clamp(fill.value + (down ? dt / FILLS : -dt / EMPTIES), 0, 1);
    power.value = MathUtils.damp(power.value, down || fill.value > 0 ? 1 : 0, LIGHTS, dt);
    ring.update();

    const free = flight.phase === "away" && !this.flying;
    boost.update(dt, free);
    world.drone.charge = free ? boost.level : 0;

    const high = (world.drone.position.y - PLATE.y) / HALF_LIGHT;
    const over = flight.phase === "away" ? 0 : 1 / (1 + high * high);
    coat.under.value = fill.value * power.value * over;
    coat.charge.value = Math.max(boost.level, fill.value);
    coat.left.value = Math.max(fill.value, boost.left / BOOST_SECONDS);
    coat.runs.value = calm ? 0 : 1;
  }

  private tell(): void {
    const { phase } = this.flight;
    const landed = phase === "standing" && this.cutting === null;
    if (landed !== this.landed) {
      this.landed = landed;
      this.world.signals.emit("landed", landed);
    }
    padNews.write(landed ? "landed" : phase === "landing" ? "coming" : phase === "away" ? "away" : "leaving");
    boostLeft.write(phase === "away" ? Math.ceil(this.boost.left) : 0);
  }

  dispose(): void {
    const { flight, world } = this;
    this.gone = true;
    this.stop();
    if (flight.phase !== "away") flight.letGo();
    if (this.landed) world.signals.emit("landed", false);
    world.drone.charge = 0;
    if (world.drone.watch === this.watch) world.drone.watch = null;
    coat.under.value = coat.charge.value = coat.left.value = 0;
    padNews.write("away");
    boostLeft.write(0);
    padDark.write(false);
    this.ring.dispose();
  }
}

const pads = new WeakMap<WorldContext, Promise<LandingPad>>();

/** The landing pad of a world, made on the first call. */
export function padOf(world: WorldContext): Promise<LandingPad> {
  const known = pads.get(world);
  if (known) return known;
  const made = world.part("back").then(async () => {
    const pad = new LandingPad(world);
    await pad.show();
    return pad;
  });
  pads.set(world, made);
  return made;
}

const make: MakeFeature = padOf;

export default make;
