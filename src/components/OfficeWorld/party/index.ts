import { Box3, Group, MathUtils, Vector3 } from "three";
import { weatherOf, type Weather } from "../outside/weather";
import type { Feature, Frame, MakeFeature, WorldContext } from "../scene/feature";
import { Confetti } from "./confetti";
import { TOP } from "./confetti-plan.ts";
import { partyLight } from "./party-light.ts";
import { PartyTime } from "./party-time.ts";
import { Trophy } from "./trophy";
import { placeIsFree, standSolid } from "./trophy-place.ts";

/** Specks of dust in the room for each piece of confetti: a weak computer gets fewer of both. */
const DUST_PER_PIECE = 5;
/** Milliseconds a frame in which the confetti finds out what is under it, until it knows. */
const LOOKS = 1.2;
/** A piece lies where the thing under it is this even, metres, this far around it. */
const EVEN = 0.004;
const AROUND = 0.012;
/** Seconds in which the light goes back when the dragon or the show cuts the party short. */
const QUICK = 0.5;
/** Things that move when they are used: a piece on one of them would stay in the air. */
const MOVES = /^DYN_/;

const DOWN = new Vector3(0, -1, 0);
const from = new Vector3();

/** The party for the fifth goal: the light of the room, the confetti, and the trophy that stays. */
class Party implements Feature {
  private readonly time: PartyTime;
  private readonly weather: Weather;
  private readonly root = new Group();
  private readonly confetti: Confetti;
  private readonly trophy: Trophy;
  private solid: (() => void) | null = null;
  /** Boxes of the things that move; null until the room is whole. */
  private moving: Box3[] | null = null;
  private laid = false;
  /** Seconds since the party began, also after its end. */
  private age = 0;
  /** What is left of the light of a party that was cut short. */
  private left = 0;

  constructor(private readonly world: WorldContext) {
    this.time = new PartyTime(world.signals);
    this.weather = weatherOf(world.levels);
    this.confetti = new Confetti(world.surfaces, world.levels, Math.round(world.quality.dust / DUST_PER_PIECE));
    this.trophy = new Trophy(world.surfaces, world.levels);
    this.root.name = "Party";
    this.root.add(this.confetti.mesh, this.trophy.root);
  }

  /** Compiles everything long before the fifth goal. */
  async prepare(): Promise<void> {
    const { world, confetti, trophy } = this;
    await world.compile(this.root);
    confetti.mesh.visible = trophy.root.visible = false;
    world.scene.add(this.root);
    void Promise.allSettled([world.whole, world.shown("back")]).then(() => (this.moving = this.boxes()));
  }

  private boxes(): Box3[] {
    const boxes: Box3[] = [];
    this.world.scene.traverse((o) => {
      if (MOVES.test(o.name)) boxes.push(new Box3().setFromObject(o).expandByScalar(AROUND));
    });
    return boxes;
  }

  /** Height of the thing at this place, or null where a piece would not lie flat and still. */
  private under(x: number, z: number): number | null {
    const down = (dx: number, dz: number): number =>
      TOP - this.world.solids.cast(from.set(x + dx, TOP, z + dz), DOWN, TOP + 0.05);
    const y = down(0, 0);
    for (const [dx, dz] of [[AROUND, 0], [-AROUND, 0], [0, AROUND], [0, -AROUND]])
      if (Math.abs(down(dx, dz) - y) > EVEN) return null;
    from.set(x, y, z);
    if (this.moving?.some((box) => box.containsPoint(from))) return null;
    return y;
  }

  update(frame: Frame): void {
    const { time, world, trophy } = this;
    time.update(frame.dt, this.weather.flash.value > 0);
    if (!time.began) {
      if (this.moving && !this.laid) this.laid = this.confetti.place((x, z) => this.under(x, z), LOOKS);
      return;
    }
    this.age = time.on ? time.age : this.age + frame.dt;
    this.light(frame);
    if (!this.confetti.update(this.age) || frame.calm) this.confetti.mesh.visible = false;
    if (!trophy.there && placeIsFree({ drone: world.drone.position, eye: world.camera.position, ball: world.ball.position })) {
      this.solid = standSolid(world.solids);
      trophy.appear();
    }
    trophy.update(frame.dt, frame.calm);
  }

  private light({ dt, night, calm }: Frame): void {
    if (!this.time.on && this.left === 0) return;
    this.left = this.time.on ? 1 : Math.max(0, this.left - dt / QUICK);
    const { levels } = this.world;
    const { house, strips, goal, color } = partyLight(this.age, night, calm);
    const { mint } = levels;
    levels.house.value = MathUtils.lerp(1, house, this.left);
    levels.led.value = levels.monitor.value = MathUtils.lerp(night, strips, this.left);
    levels.party.value = goal * this.left;
    levels.strips.value.set(...color).lerp(mint.value, 1 - this.left);
  }

  dispose(): void {
    this.time.dispose();
    this.solid?.();
    const { levels } = this.world;
    levels.house.value = 1;
    levels.party.value = 0;
    levels.strips.value.copy(levels.mint.value);
    this.root.removeFromParent();
    this.confetti.dispose();
    this.trophy.dispose();
  }
}

const makeParty: MakeFeature = async (world) => {
  const party = new Party(world);
  await party.prepare();
  return party;
};

export default makeParty;
