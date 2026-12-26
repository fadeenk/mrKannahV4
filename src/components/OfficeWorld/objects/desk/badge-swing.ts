import { MathUtils, Vector3 } from "three";

/** Metres, from world.glb and design/office/v2/layout.py. The badge hangs flat on the wall that faces +X. */
export const HOOK = new Vector3(0.036, 1.425, -2.46);
export const STRAP = 0.336;
/** From the end of the strap down to the middle of the card. */
export const DROP = 0.094;

const GRAVITY = 9.81;
const SUBSTEP = 1 / 240;
/** Speed that the air takes, 1/s, and what a knock on the wall gives back. */
const DRAG = 1.9;
const BOUNCE = 0.28;
/** The pull that brings the badge up to the drone and lets it down again: stiffness and damping. */
const PULL = 150;
const PULL_DAMP = 21;
/** The end of the strap is light against the card. */
const STRAP_SHARE = 0.85;

/** Air from the rotors reaches this far, metres. */
const WASH = 0.42;
/** Faster than this, m/s, the drone moves the badge no more. */
const WASH_SPEED = 1.6;

type Bob = { at: Vector3; speed: Vector3 };

/** The end of the strap and the middle of the card, as two weights on a line that hangs from the hook. */
export class Swing {
  readonly end: Bob;
  readonly card: Bob;
  readonly restEnd: Vector3;
  readonly restCard: Vector3;
  /** Air that moves the badge, m/s². */
  readonly push = new Vector3();
  /** Where the pull wants the end of the strap and the card. */
  readonly wantedEnd = new Vector3();
  readonly wantedCard = new Vector3();
  private readonly link = new Vector3();
  private readonly endWas = new Vector3();
  private readonly cardWas = new Vector3();

  constructor() {
    this.restEnd = HOOK.clone().setY(HOOK.y - STRAP);
    this.restCard = HOOK.clone().setY(HOOK.y - STRAP - DROP);
    this.end = { at: this.restEnd.clone(), speed: new Vector3() };
    this.card = { at: this.restCard.clone(), speed: new Vector3() };
  }

  /** Metres per second of both together. */
  get speed(): number {
    return this.end.speed.length() + this.card.speed.length();
  }

  /** Sets the air of a drone that is near. Returns how strong it is, 0 to 1. */
  blow(drone: { position: Vector3; velocity: Vector3 }, time: number): number {
    const { push, card } = this;
    push.subVectors(card.at, drone.position);
    const near = Math.max(0, 1 - push.length() / WASH) ** 2;
    const side = Math.sign(push.z) || 1;
    const speed = Math.min(WASH_SPEED, drone.velocity.length());
    const along = MathUtils.clamp(drone.velocity.z, -WASH_SPEED, WASH_SPEED);
    const gust = 0.35 + 0.65 * Math.sin(time * 7.3) * Math.sin(time * 4.1 + 1.3);
    push.set(Math.max(0, gust) * (0.7 + 1.6 * speed), 0, side * (0.9 + 1.2 * speed) * gust + along * 2.4);
    push.multiplyScalar(near);
    return near;
  }

  /** `pull` is how firmly the badge is held where it is wanted, 0 to 1. */
  step(dt: number, pull: number): void {
    // Steps of one size: the speeds below are a way over a time, and a last short step would make them huge.
    const steps = Math.max(1, Math.ceil(dt / SUBSTEP));
    const h = dt / steps;
    if (h < 1e-5) return;
    for (let i = 0; i < steps; i++) {
      this.move(this.end, this.wantedEnd, this.endWas, 0.4, h, pull);
      this.move(this.card, this.wantedCard, this.cardWas, 1, h, pull);
      for (let round = 0; round < 6; round++) this.constrain();
      this.settle(this.end, this.endWas, h);
      this.settle(this.card, this.cardWas, h);
    }
  }

  /** Puts it where it is wanted, as far as the strap allows, without any movement. */
  place(): void {
    this.end.at.copy(this.wantedEnd);
    this.card.at.copy(this.wantedCard);
    for (let round = 0; round < 6; round++) this.constrain();
    this.end.speed.set(0, 0, 0);
    this.card.speed.set(0, 0, 0);
  }

  private move({ at, speed }: Bob, wanted: Vector3, was: Vector3, air: number, h: number, pull: number): void {
    was.copy(at);
    speed.y -= GRAVITY * h * (1 - pull);
    speed.addScaledVector(this.push, h * air);
    this.link.subVectors(wanted, at).multiplyScalar(PULL).addScaledVector(speed, -PULL_DAMP);
    speed.addScaledVector(this.link, h * pull);
    speed.multiplyScalar(1 - DRAG * h);
    at.addScaledVector(speed, h);
  }

  private constrain(): void {
    const { link, end, card } = this;
    link.subVectors(end.at, HOOK);
    if (link.length() > STRAP) end.at.copy(HOOK).add(link.setLength(STRAP));
    link.subVectors(card.at, end.at);
    const off = 1 - DROP / Math.max(link.length(), 1e-6);
    end.at.addScaledVector(link, off * STRAP_SHARE);
    card.at.addScaledVector(link, -off * (1 - STRAP_SHARE));
    end.at.x = Math.max(end.at.x, HOOK.x);
    card.at.x = Math.max(card.at.x, HOOK.x);
  }

  private settle({ at, speed }: Bob, was: Vector3, h: number): void {
    const into = speed.x;
    speed.subVectors(at, was).divideScalar(h);
    if (at.x <= HOOK.x + 1e-5 && into < -0.04) speed.x = -into * BOUNCE;
  }
}
