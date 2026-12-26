import { Box3, CatmullRomCurve3, MathUtils, Mesh, Quaternion, Sphere, Vector3, type Material, type Object3D } from "three";
import type { Vec3 } from "@site/src/data/office-scene";
import type { Frame, MakeFeature, WorldContext } from "../scene/feature";
import { outdoors } from "../sim/airspace.ts";
import { CALL, CALL_PLACE } from "./call.ts";
import { DOOR, doorBall, rollOut, type Roll } from "./door.ts";
import { Glows } from "./glows";
import { orbAt, orbLight } from "./orb-light";
import { AMBER, Orbs } from "./orbs";
import { DOOR_STARS, HIDING_PLACES, ORB_COUNT, ORB_RADIUS, SHELF_STARS, SILL, type HidingPlace } from "./places.ts";
import { finds, nearness, sees } from "./sight.ts";
import { tumble } from "./tumble.ts";

/** Seconds after a find: the ball has risen, its light has crossed the room, the ball stands on the sill. */
const RISEN = 0.8;
const HOME = 2.3;
/** Metres. */
const RISE = 0.07;
/** Glow of a hidden ball, of one at rest on the sill, and of one that was just found. */
const HIDDEN_GLOW = 0.05;
const DARK_GLOW = 0.16;
const REST_GLOW = 0.22;
const FULL_GLOW = 1.35;
const TRAIL_SECONDS = 0.11;
/** The travelling light grows with its distance, so it still shows down in the street. */
const LIGHT_RADIUS = 0.055;
/** Glow of the ball that rolls out of the tiny door, and the seconds until that light is gone and its stars look up. */
const ROLL_GLOW = 0.5;
const LIE_DOWN = 1.6;
/** Seconds after a knock that opens nothing: then the ball lies on the deck all the same. */
const PATIENCE = 7;

const easeOut = (t: number): number => 1 - (1 - MathUtils.clamp(t, 0, 1)) ** 3;
const easeBoth = (t: number): number => MathUtils.smootherstep(t, 0, 1);
const bump = (t: number, middle: number, width: number): number => Math.exp(-(((t - middle) / width) ** 2));

type Orb = {
  stars: number;
  /** Seconds since it was found; -1 while it waits. */
  found: number;
  /** Null until the part of the world that holds it shows. */
  place: Vector3 | null;
  /** Behind the tiny door until the first knock: not in the world yet. */
  waits: boolean;
  home: Vector3;
  /** Way of its light to the sill, made at the find. */
  way: CatmullRomCurve3 | null;
  /** Way of its light down to the street. */
  call: CatmullRomCurve3;
  facing: number;
  glow: number;
  /** Room above its hiding place to rise in, metres. */
  headroom: number;
};

const toward = new Vector3();
const middle = new Vector3();
const turned = new Quaternion();
const DOWN = new Vector3(0, -1, 0);
const UP = new Vector3(0, 1, 0);

/** Lets a ball fall from a point onto what is below it, and moves it out of what it touches at the sides. */
function settle(world: WorldContext, above: Vec3): Vector3 {
  const at = new Vector3(...above);
  // Five feelers, because one alone can fall through the gap between two boards.
  let drop = 3;
  for (const [x, z] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    middle.set(at.x + x * ORB_RADIUS * 0.5, at.y, at.z + z * ORB_RADIUS * 0.5);
    drop = Math.min(drop, world.solids.cast(middle, DOWN, 3));
  }
  at.y += ORB_RADIUS - drop;
  for (let i = 0; i < 4; i++) for (const c of world.solids.forDrone) c.resolve(at, ORB_RADIUS * 0.99);
  return at;
}

/** Follows the middle of the four-star ball. The room's file draws it, and objects/play brings it to life. */
function shelfBall(room: Object3D): (out: Vector3) => Vector3 {
  const node = room.getObjectByName("DYN_dragonball");
  if (!node) throw new Error("world.glb has no DYN_dragonball");
  node.updateWorldMatrix(true, true);
  const box = new Box3();
  node.traverse((o) => {
    if (o instanceof Mesh && /^DragonBall(Amber|Glass)/.test((o.material as Material).name)) box.expandByObject(o);
  });
  if (box.isEmpty()) box.setFromObject(node);
  const local = node.worldToLocal(box.getBoundingSphere(new Sphere()).center);
  return (out) => {
    node.updateWorldMatrix(true, false);
    return node.localToWorld(out.copy(local));
  };
}

/** Seven balls: one on the shelf, six in hiding. A find sends a ball to the window sill; all seven call the dragon. */
class Hunt {
  private readonly orbs: Orb[];
  private readonly look;
  private readonly glows = new Glows();
  private readonly shelfCentre;
  private readonly stop: (() => void)[];
  private readonly cast: Parameters<typeof sees>[2];
  /** Seconds since the last ball was found; -1 while some are missing. */
  private sinceAll = -1;
  /** The way out of the tiny door, and the seconds since the ball set out on it. */
  private roll: Roll | null = null;
  private rolled = 0;
  /** Seconds since a knock that nobody has answered yet; -1 without one. */
  private knocked = -1;
  private gone = false;

  constructor(private readonly world: WorldContext) {
    const { scene, surfaces, levels, room, signals, solids } = world;
    this.cast = solids.cast.bind(solids);
    this.look = new Orbs(surfaces, levels);
    this.shelfCentre = shelfBall(room);
    this.orbs = Array.from({ length: ORB_COUNT }, (_, i) => this.makeOrb(i + 1));
    scene.add(this.look.mesh, this.glows.mesh);
    for (const place of HIDING_PLACES) this.hide(place).catch((e: unknown) => console.warn("[office-next] a ball has no place.", e));
    const shelf = this.orbs[SHELF_STARS - 1];
    shelf.place = this.shelfCentre(new Vector3());
    shelf.headroom = solids.cast(shelf.place, UP, 1);
    doorBall.write("inside");
    this.stop = [
      signals.on("used", (id) => {
        if (id === "dragonball") this.find(shelf);
        if (id === DOOR.id && this.knocked < 0) this.knocked = 0;
      }),
      // Somebody comes after all, and brings the ball.
      signals.on("tinyMoment", (moment) => {
        if (moment === "knock") this.knocked = -1;
      }),
      signals.on("tinyDoor", () => this.letOut(true)),
    ];
  }

  private makeOrb(stars: number): Orb {
    const seat = stars > SHELF_STARS ? stars - 2 : stars - 1;
    const home = new Vector3(MathUtils.lerp(SILL.x0, SILL.x1, seat / (HIDING_PLACES.length - 1)), SILL.y + ORB_RADIUS, SILL.z);
    if (stars === SHELF_STARS) this.shelfCentre(home);
    const [x, y, z] = CALL_PLACE;
    // Out through the raised sash, over the railing, and down between the towers, each a little apart.
    const apart = seat - 2.5;
    const call = new CatmullRomCurve3([
      home.clone(),
      new Vector3(MathUtils.lerp(home.x, 1.515, 0.8), 1.12, -0.12),
      new Vector3(1.515 + apart * 0.05, 1.3, 0.7),
      new Vector3(2.4 + apart * 0.5, 3.4 + Math.abs(apart) * 0.25, 7),
      new Vector3(x * 0.62 + apart * 1.3, 3 - Math.abs(apart), 27),
      new Vector3(x + apart * 1.6, -14, z - 3),
      new Vector3(x + apart * 0.5, y, z),
    ]);
    const waits = stars === DOOR_STARS;
    return { stars, found: -1, place: null, waits, home, way: null, call, facing: 0, glow: 0, headroom: 0 };
  }

  /** Puts a ball in its place, once the part of the world that holds it shows. */
  private async hide({ stars, above, part, spare }: HidingPlace): Promise<void> {
    let from: Vec3 = above;
    if (part) {
      try {
        await this.world.shown(part);
      } catch {
        if (!spare) throw new Error(`the ${part} part did not load`);
        from = spare;
      }
    }
    if (this.gone) return;
    const orb = this.orbs[stars - 1];
    if (stars !== DOOR_STARS || from === spare) orb.waits = false;
    const roll = orb.waits ? rollOut(this.world.solids.forBall) : null;
    if (roll) this.roll = roll;
    orb.place = roll ? roll.end.clone() : settle(this.world, from);
    orb.headroom = this.world.solids.cast(orb.place, UP, 1);
    orb.facing = Math.atan2(this.world.drone.position.x - orb.place.x, this.world.drone.position.z - orb.place.z);
  }

  /** The ball comes out of the tiny door, once. Without a way, or with less motion, it lies on the deck at once. */
  private letOut(rolls: boolean): void {
    const orb = this.orbs[DOOR_STARS - 1];
    if (!orb.waits) return;
    orb.waits = false;
    if (!rolls) this.roll = null;
    doorBall.write(this.roll ? "rolls" : "lies");
  }

  /** Whether it is still on its way out of the door. */
  private rolls(orb: Orb): boolean {
    return orb.stars === DOOR_STARS && this.roll !== null && this.rolled < this.roll.seconds;
  }

  private find(orb: Orb): void {
    if (orb.found >= 0 || !orb.place) return;
    orb.found = 0;
    const { drone, signals } = this.world;
    if (orb.stars !== SHELF_STARS) {
      const from = drone.position.clone().lerp(orb.place, 0.45);
      const turn = outdoors(from) ? new Vector3(1.5, 1.2, 0.75) : new Vector3(Math.max(1.35, from.x * 0.6 + 0.6), 1.35, -0.9);
      const last = orb.home.clone().add(new Vector3(0, 0.09, outdoors(from) ? 0.1 : -0.12));
      orb.way = new CatmullRomCurve3([from, turn, last, orb.home]);
    }
    const total = this.orbs.filter((o) => o.found >= 0).length;
    signals.emit("found", { stars: orb.stars, total });
    if (total === ORB_COUNT) this.sinceAll = 0;
  }

  update = (frame: Frame): void => {
    const { drone, levels } = this.world;
    if (this.sinceAll >= 0) this.sinceAll += frame.dt;
    if (this.knocked >= 0) this.knocked += frame.dt;
    if (this.knocked > PATIENCE) this.letOut(false);
    if (frame.calm) this.roll = null;
    if (!this.orbs[DOOR_STARS - 1].waits) this.rolled += frame.dt;
    let strongest = 0;
    orbLight.value.set(0, 0, 0);
    this.orbs.forEach((orb, i) => {
      const lies = orb.place && !orb.waits && !this.rolls(orb);
      if (orb.found < 0 && lies && finds(drone.position, orb.place as Vector3, this.cast)) this.find(orb);
      if (orb.found >= 0) orb.found += frame.dt;
      const shown = this.pose(orb, i, frame);
      if (shown <= 0) return;
      const seen = this.look.at[i];
      middle.set(seen.x, seen.y, seen.z);
      const weight = shown / (0.3 + middle.distanceTo(drone.position));
      if (weight <= strongest) return;
      strongest = weight;
      orbAt.value.copy(middle);
      orbLight.value.set(...AMBER).multiplyScalar(shown * 0.011 * MathUtils.lerp(0.35, 1, levels.night.value));
    });
  };

  /** Writes where one ball is and how it shines. Returns its glow. */
  private pose(orb: Orb, i: number, { dt, time, calm }: Frame): number {
    const { drone, levels } = this.world;
    const at = this.look.at[i];
    const [halo, light] = [i, i + ORB_COUNT];
    this.glows.head[light].w = this.glows.tail[light].w = 0;
    if (!orb.place || orb.waits) {
      at.w = 0;
      this.glows.head[halo].w = this.glows.tail[halo].w = 0;
      return 0;
    }
    const onShelf = orb.stars === SHELF_STARS;
    const t = orb.found;
    if (onShelf) this.shelfCentre(orb.place);
    const home = onShelf || t >= HOME;
    middle.copy(home && !onShelf ? orb.home : orb.place);
    const roll = orb.stars === DOOR_STARS && !home ? this.roll : null;
    if (t < 0) roll?.at(this.rolled, middle, turned);
    /** 0 while it rolls, to 1 when it has come to rest and looks like the others. */
    const calmed = roll ? easeBoth((this.rolled - roll.seconds) / LIE_DOWN) : 1;

    let size = 1;
    let glow = HIDDEN_GLOW;
    let ring = 0;
    let ringSize = 0;
    const near = nearness(drone.position, middle);
    if (t < 0) {
      // At night with the headlight off, only its own light can show it.
      glow += DARK_GLOW * levels.night.value * (1 - levels.lampOn.value);
      glow += near * (calm ? 0.55 : 0.5 + 0.22 * Math.sin(time * 4.1 + orb.stars));
      glow = Math.max(glow, ROLL_GLOW * (1 - calmed));
    } else if (onShelf) {
      const up = bump(t, 0.8, 0.6);
      glow = MathUtils.lerp(MathUtils.lerp(HIDDEN_GLOW, REST_GLOW, easeBoth(t - 1)), FULL_GLOW, up);
      ring = bump(t, RISEN, 0.3);
      ringSize = 0.05 + 0.15 * easeOut((t - 0.4) / 1.1);
    } else if (!home) {
      const lift = easeOut(t / RISEN);
      if (!calm) {
        toward.subVectors(drone.position, orb.place).setY(0).setLength(0.045 * lift);
        middle.add(toward);
        middle.y += Math.min(RISE, Math.max(0, orb.headroom - ORB_RADIUS * 1.2)) * lift;
        size = 1 - easeBoth((t - RISEN) / 0.28);
      } else size = t < RISEN + 0.3 ? 1 : 0;
      glow = MathUtils.lerp(0.55, FULL_GLOW, lift) * (1 - easeBoth((t - RISEN) / 0.7));
      ring = bump(t, RISEN + 0.12, 0.24) * 0.9;
      ringSize = calm ? 0.1 : 0.04 + 0.17 * easeOut((t - RISEN + 0.2) / 0.9);
    } else {
      const since = t - HOME;
      size = calm ? 1 : easeOut(since / 0.4);
      glow = MathUtils.lerp(1.1, REST_GLOW, easeBoth(since / 1.6)) + near * 0.2;
      ring = bump(since, 0.18, 0.2) * 0.35;
      ringSize = calm ? 0.07 : 0.03 + 0.07 * easeOut(since / 0.6);
    }
    glow = this.answer(orb, i, glow, calm);
    orb.glow = calm ? MathUtils.damp(orb.glow, glow, 6, dt) : glow;

    // The stars turn to the drone, and once around while the ball rises.
    toward.subVectors(drone.position, middle);
    const wanted = Math.atan2(toward.x, toward.z);
    const off = MathUtils.euclideanModulo(wanted - orb.facing + Math.PI, Math.PI * 2) - Math.PI;
    orb.facing += off * (1 - Math.exp(-3 * dt));
    const spin = !calm && t >= 0 && t < RISEN * 1.6 ? easeBoth(t / (RISEN * 1.6)) * Math.PI * 2 : 0;
    const tilt = MathUtils.clamp(Math.atan2(toward.y, Math.hypot(toward.x, toward.z)), -0.9, 0.9) * 0.7;
    const angle = orb.facing + spin;
    this.look.face[i].set(Math.sin(angle) * Math.cos(tilt), Math.sin(tilt), Math.cos(angle) * Math.cos(tilt), orb.stars);
    const lean = calmed < 1 ? tumble(this.look.face[i], turned, calmed) : 0;

    // The model of the room draws the ball on the shelf; here it only gets its light.
    at.set(middle.x, middle.y, middle.z, onShelf ? 0 : ORB_RADIUS * size);
    toward.subVectors(middle, levels.lampPosition.value);
    const far = toward.length();
    const cone = MathUtils.smoothstep(toward.divideScalar(Math.max(far, 1e-4)).dot(levels.lampDirection.value), 0.86, 0.97);
    const lit = cone > 0 && far < 4 && sees(drone.position, middle, this.cast) ? (cone * levels.lampPower.value) / (far * far + 0.25) : 0;
    this.look.shine[i].set(orb.glow, Math.min(1.6, lit), lean, 0);

    const night = MathUtils.lerp(0.4, 1, levels.night.value);
    this.glows.head[halo].set(middle.x, middle.y, middle.z, ORB_RADIUS * (3.1 + orb.glow * 1.3));
    this.glows.tail[halo].set(middle.x, middle.y, middle.z, orb.glow * (onShelf ? 0.3 : 0.5) * night);
    // Before the glass of the shelf ball, which has no light of its own for the hunt.
    const before = ORB_RADIUS * (onShelf ? 1.15 : 0.65);
    this.glows.ring[halo].set(ringSize, ring * 0.42 * night, before, t < 0 || home ? 1 : 0);
    if (!calm) this.travel(orb, light, t, onShelf);
    return orb.glow;
  }

  /** The seven answer each other: they pulse in the order of their stars, swell, and let their lights go. */
  private answer(orb: Orb, i: number, glow: number, calm: boolean): number {
    const t = this.sinceAll - CALL.answer;
    if (t < 0) return glow;
    const span = CALL.leave - CALL.answer;
    if (calm) return MathUtils.lerp(glow, 1, easeBoth(t / 1.5) * (1 - easeBoth((t - span) / 4)));
    const pulse = bump(t, 0.25 + i * 0.17, 0.13) * 1.1;
    const swell = easeBoth((t - 1.35) / (span - 1.35)) * 1.5;
    const spent = easeBoth((t - span - i * 0.1) / 0.8);
    return MathUtils.lerp(glow + pulse + swell, REST_GLOW * 0.7, spent);
  }

  /** The light that leaves a ball: to the sill after a find, and to the street when all seven call. */
  private travel(orb: Orb, slot: number, t: number, onShelf: boolean): void {
    let way: CatmullRomCurve3 | null = null;
    let along = 0;
    let before = 0;
    if (!onShelf && t > RISEN && t < HOME + 0.15) {
      way = orb.way;
      const span = HOME - RISEN;
      along = easeBoth((t - RISEN) / span);
      before = easeBoth((t - RISEN - TRAIL_SECONDS * 1.6) / span);
    }
    const leaving = this.sinceAll - CALL.leave - (orb.stars - 1) * 0.1;
    if (leaving > 0) {
      way = orb.call;
      const span = CALL.arrive - CALL.leave;
      along = (leaving / span) ** 1.7;
      before = (Math.max(0, leaving - TRAIL_SECONDS * 2) / span) ** 1.7;
    }
    if (!way || before >= 1) return;
    const head = way.getPointAt(Math.min(1, along), toward);
    const far = head.distanceTo(this.world.camera.position);
    const radius = LIGHT_RADIUS * (1 + Math.max(0, far - 1) * 0.42);
    this.glows.head[slot].set(head.x, head.y, head.z, radius);
    const tail = way.getPointAt(before, middle);
    this.glows.tail[slot].set(tail.x, tail.y, tail.z, 1.5);
  }

  dispose = (): void => {
    this.gone = true;
    for (const end of this.stop) end();
    this.look.dispose();
    this.glows.dispose();
    orbLight.value.set(0, 0, 0);
  };
}

const make: MakeFeature = (world) => new Hunt(world);

export default make;
