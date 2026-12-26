import { MathUtils, Vector3 } from "three";

export const HOOK = new Vector3(0.036, 1.425, -2.46);
export const STRAP = 0.336;
export const DROP = 0.094;

const GRAVITY = 9.81;
const SUBSTEP = 1 / 240;
const DRAG = 1.9;
const BOUNCE = 0.28;
const PULL = 150;
const PULL_DAMP = 21;
const STRAP_SHARE = 0.85;

const WASH = 0.42;
const WASH_SPEED = 1.6;

type Bob = { at: Vector3; speed: Vector3 };

export class Swing {
  readonly end: Bob;
  readonly card: Bob;
  readonly restEnd: Vector3;
  readonly restCard: Vector3;
  readonly push = new Vector3();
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

  get speed(): number {
    return this.end.speed.length() + this.card.speed.length();
  }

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

  step(dt: number, pull: number): void {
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
