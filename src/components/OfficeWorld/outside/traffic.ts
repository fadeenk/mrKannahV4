import { random } from "./random.ts";
import { buildRoads, LAST_STREET, LIGHT, pointOn, signalAt, type Junction, type Lane, type Point, type Roads, type Way } from "./traffic-roads.ts";

/**
 * The cars of the city. Each follows the one before it by the Intelligent Driver Model, stops at red lights, keeps
 * the junctions free, and waits for a gap before it turns left. Plain numbers in fixed steps, so that a test can
 * run hours of it. A step keeps its acceleration to its end, so a place between two steps is exact as well.
 */

/** Seconds of one step. */
export const TICK = 0.1;

export type Model = "saloon" | "hatchback" | "suv" | "pickup" | "taxi" | "van" | "lorry" | "bus";
type Kind = {
  model: Model;
  /** Metres: size, front bumper to front axle, and axle to axle. */
  long: number;
  wide: number;
  tall: number;
  nose: number;
  axles: number;
  /** How hard it can pull away, m/s2, and its usual top speed in the city, m/s. */
  pull: number;
  speed: number;
  share: number;
};
export const KINDS: readonly Kind[] = [
  { model: "saloon", long: 4.7, wide: 1.84, tall: 1.44, nose: 0.88, axles: 2.8, pull: 2.1, speed: 11.6, share: 0.26 },
  { model: "hatchback", long: 4.1, wide: 1.77, tall: 1.5, nose: 0.8, axles: 2.55, pull: 2.1, speed: 11.6, share: 0.12 },
  { model: "suv", long: 4.75, wide: 1.92, tall: 1.72, nose: 0.9, axles: 2.8, pull: 2, speed: 11.4, share: 0.25 },
  { model: "pickup", long: 5.6, wide: 2, tall: 1.84, nose: 0.95, axles: 3.6, pull: 1.9, speed: 11.2, share: 0.15 },
  { model: "taxi", long: 4.7, wide: 1.84, tall: 1.44, nose: 0.88, axles: 2.8, pull: 2.4, speed: 12.2, share: 0.08 },
  { model: "van", long: 5.7, wide: 2.05, tall: 2.35, nose: 0.95, axles: 3.5, pull: 1.7, speed: 10.9, share: 0.09 },
  { model: "lorry", long: 7.8, wide: 2.4, tall: 3.3, nose: 1.25, axles: 4.3, pull: 1.1, speed: 10, share: 0.045 },
  { model: "bus", long: 11.9, wide: 2.54, tall: 3.05, nose: 2.7, axles: 5.9, pull: 1.15, speed: 10, share: 0.035 },
];
const BUS = KINDS.length - 1;
/** From this kind on they are too long for the tight curve to the right: their tail would swing into the next lane. */
const STIFF = BUS - 1;
/** Metres that a bus needs more on each side of a crossing path than a car. */
const BULKY = 1.3;

/** Hardest braking, m/s2, and the change of it that a foot makes, m/s3. */
export const HARDEST = 6;
const PRESS = 22;
const EASE = 5;
/** Braking that a driver likes, the most with which he decides to stop for a light, and the most to keep to that. */
const GENTLE = 2;
const FIRM = 3;
const HARD = 4.6;
/** Speeds in a turn, m/s. */
const RIGHT = 4.3;
const LEFT = 6.2;
const topOf = (way: Way): number => (way.turn === 0 ? Infinity : way.turn === 1 ? RIGHT : LEFT);
/** Seconds from one car to the next where a lane enters the map, on average, with all cars there. */
const HEADWAY = { last: 14, street: 34, side: 60 } as const;
/** Share of the places that hold a car at the start, on the road and on the quiet streets. */
const AT_START = { road: 0.4, street: 0.14 } as const;
/** Metres before the line where someone who will turn switches the indicator on. */
const SIGNAL_FROM = 42;
/** Seconds that a car waits at a line before its driver looks for another way. */
const PATIENCE = 110;
/** Share of the cars in a lane that turn, where they could go straight on as well. */
const OFTEN = {
  usual: { right: 0.23, left: 0.085 },
  /** From our street into the boulevard, which has no other way in at this end. */
  into: { right: 0.65, left: 0.55 },
  /** From the streets across it, on the way out of the city. */
  join: { right: 0.4, left: 0.2 },
  /** From the street at the foot of the row, the one place where the lanes to our street begin. */
  arrive: { right: 0.38, left: 0.34 },
  /** On the boulevard: few leave it on the way out of the city, and many on the way in, because it ends at our street. */
  out: { right: 0.06, left: 0.02 },
  home: { right: 0.3, left: 0.1 },
  bus: 0.3,
} as const;

export type Car = {
  id: number;
  kind: number;
  /** 0 to 1, its own for as long as it is on the map: paint, blinking. */
  seed: number;
  long: number;
  /** How this driver drives: speed, seconds behind the next, start, brake, metres left before a car and a line, seconds of gap to turn. */
  speed: number;
  behind: number;
  pull: number;
  brake: number;
  room: number;
  line: number;
  gap: number;
  /** Seconds until this driver sees that the light is green. */
  wakes: number;

  link: Lane | Way;
  /** What it drove on before, for its rear wheels. */
  last: Lane | Way | null;
  /** The way it takes at the end of its lane. */
  route: Way | null;
  /** Metres behind it before this link. */
  far: number;
  /** Front bumper, metres along the link; speed; acceleration of this step. */
  s: number;
  v: number;
  a: number;
  braking: boolean;
  /** May cross the junction; its place in the order there; a left turn that has begun. */
  cleared: boolean;
  /** Has decided to stop for the light. */
  stops: boolean;
  order: number;
  going: boolean;
  waited: number;
  /** The step it moved in last. */
  moved: number;
};

/** `steer` turns the front wheels to the left, in radians; `gone` is what the wheels have rolled, in metres. */
export type Pose = Point & { fx: number; fz: number; steer: number; gone: number };

/** Seconds to cover a way from this speed, pulling away up to a top speed. */
function secondsFor(way: number, v: number, pull: number, top: number): number {
  if (way <= 0) return 0;
  if (v >= top) return way / v;
  const toTop = (top * top - v * v) / (2 * pull);
  if (way <= toTop) return (Math.sqrt(v * v + 2 * pull * way) - v) / pull;
  return (top - v) / pull + (way - toTop) / top;
}

const bulk = (car: Car): number => (car.kind === BUS ? BULKY : 0);

export type TrafficOptions = {
  seed?: number;
  /** Share of all cars, 0 to 1, for a slower device. */
  share?: number;
  /** Seconds to drive before the first picture. */
  warmUp?: number;
};

export class Traffic {
  readonly roads: Roads = buildRoads();
  /** Cars on each link by its id, the first one first. */
  readonly on: Car[][];
  readonly cars: Car[] = [];
  /** Seconds that the traffic has run, in whole steps. */
  time = 0;
  /** Cars that took each turn, for the tests: left, straight on, right. */
  readonly turns = [0, 0, 0];
  private rnd: () => number;
  private readonly seed: number;
  private readonly share: number;
  private readonly warmUp: number;
  /** Metres on each lane that cars in the junction before it have taken. */
  private readonly taken: Float64Array;
  /** Seconds until the next car wants to enter, for each lane that begins at the edge of the map. */
  private readonly next: Float64Array;
  private readonly entries: Lane[];
  private count = 0;
  private ticks = 0;
  private lastOrder = 0;
  private offset = 0;

  constructor({ seed = 5, share = 1, warmUp = 20 }: TrafficOptions = {}) {
    this.rnd = random(seed);
    this.seed = seed;
    this.share = share;
    this.warmUp = warmUp;
    const { lanes, ways } = this.roads;
    this.on = Array.from({ length: lanes.length + ways.length }, () => []);
    this.taken = new Float64Array(this.on.length);
    this.next = new Float64Array(this.on.length);
    this.entries = lanes.filter((lane) => lane.entry);
    this.start(0);
  }

  /** Begins again from the seed, at a moment of the world's clock. */
  private start(clock: number): void {
    this.rnd = random(this.seed);
    for (const there of this.on) there.length = 0;
    this.cars.length = this.count = this.ticks = this.time = this.lastOrder = 0;
    this.taken.fill(0);
    for (const lane of this.entries) this.next[lane.id] = this.rnd() * this.headway(lane);
    this.fill();
    const warm = this.warmUp + (clock % (LIGHT.cycle * 2));
    for (let t = 0; t < warm; t += TICK) this.step();
    this.offset = this.time - clock;
  }

  /** Runs up to a moment of the world's clock. Returns the seconds left over, for `pose`. */
  advance(clock: number): number {
    let left = clock + this.offset - this.time;
    // The world runs in short frames. Only a tool sets its clock, and the same clock gives the same picture.
    if (left > 1 || left < -TICK) this.start(clock);
    if (left > 1 || left < 0) left = 0;
    while (left >= TICK) {
      this.step();
      left -= TICK;
    }
    return left;
  }

  /** Seconds that the lights are ahead of the world's clock. */
  get ahead(): number {
    return this.offset;
  }

  /** One fixed step of all cars. */
  step(): void {
    const { lanes, ways } = this.roads;
    for (const way of ways) if (this.on[way.id].length) this.driveWay(way);
    for (const lane of lanes) if (this.on[lane.id].length) this.driveLane(lane);
    this.time = ++this.ticks * TICK;
    for (const way of ways) if (this.on[way.id].length) this.move(way);
    for (const lane of lanes) if (this.on[lane.id].length) this.move(lane);
    for (const lane of this.entries) this.enter(lane);
  }

  /** Where the middle of a car is and where it points, `ahead` seconds after the last step. */
  pose(car: Car, ahead: number, out: Pose): Pose {
    const kind = KINDS[car.kind];
    let s = car.s;
    if (ahead > 0) {
      const t = car.a < 0 ? Math.min(ahead, -car.v / car.a) : ahead;
      s += car.v * t + 0.5 * car.a * t * t;
    }
    this.place(car, s - kind.nose, FRONT);
    this.place(car, s - kind.nose - kind.axles, REAR);
    const [dx, dz] = [FRONT.x - REAR.x, FRONT.z - REAR.z];
    const l = Math.hypot(dx, dz);
    out.fx = dx / l;
    out.fz = dz / l;
    // The axles stand on the path; the middle of the body lies between the bumpers.
    const back = kind.long / 2 - kind.nose;
    out.x = FRONT.x - out.fx * back;
    out.z = FRONT.z - out.fz * back;
    out.gone = car.far + s;
    // The front wheels point along the path under them.
    this.place(car, s - kind.nose - 0.4, REAR);
    this.place(car, s - kind.nose + 0.4, FRONT);
    out.steer = Math.asin(Math.max(-1, Math.min(1, ((FRONT.x - REAR.x) * out.fz - (FRONT.z - REAR.z) * out.fx) / 0.8)));
    return out;
  }

  /** -1 for the left indicator, 1 for the right one, 0 for none. */
  indicator(car: Car): number {
    const { link } = car;
    if (link.kind === "way") return car.s < link.length * 0.75 ? link.turn : 0;
    return car.route && link.length - car.s < SIGNAL_FROM ? car.route.turn : 0;
  }

  private place(car: Car, s: number, out: Point): Point {
    const { link, last } = car;
    if (s > link.length) {
      const next = link.kind === "way" ? link.into : car.route;
      if (next) return pointOn(next, s - link.length, out);
    }
    if (s < 0 && last) return pointOn(last, last.length + s, out);
    return pointOn(link, s, out);
  }

  private headway(lane: Lane): number {
    const { last, street, side } = HEADWAY;
    return (lane.far ? (lane.to?.j === 0 ? street : last) : side) / this.share;
  }

  /** Cars on every lane at the start; the first seconds sort them out. */
  private fill(): void {
    for (const lane of this.roads.lanes) {
      const every = lane.length > 45 ? 26 : 22;
      for (let s = lane.length - 4 - this.rnd() * 14; s > 8; s -= every * (0.6 + this.rnd() * 0.9)) {
        if (this.rnd() > this.share * (lane.heading % 2 === 1 ? AT_START.road : AT_START.street)) continue;
        this.add(lane, s, 5);
      }
    }
  }

  private add(lane: Lane, s: number, v: number): void {
    const { rnd } = this;
    let pick = rnd() * KINDS.reduce((sum, kind) => sum + kind.share, 0);
    let index = 0;
    while (index < BUS && pick > KINDS[index].share) pick -= KINDS[index++].share;
    // They come from far away, and beside the middle of the boulevard, because they turn left where it ends.
    if (index >= STIFF && !(lane.far && (lane.heading % 2 === 0 || lane.row === 0))) index = 0;
    const kind = KINDS[index];
    const calmness = rnd();
    const car: Car = {
      id: this.count++,
      kind: index,
      seed: rnd(),
      long: kind.long,
      speed: kind.speed * (0.88 + (1 - calmness) * 0.22),
      behind: 0.95 + calmness * 0.7,
      pull: kind.pull * (0.82 + rnd() * 0.36),
      brake: GENTLE * (0.9 + rnd() * 0.3),
      room: 1.7 + rnd() * 1.1,
      line: 0.35 + rnd() * 1.1,
      gap: 0.7 + calmness * 1.1,
      wakes: 0.3 + rnd() * 0.8,
      link: lane,
      last: null,
      route: null,
      far: 0,
      s,
      v,
      a: 0,
      braking: false,
      cleared: false,
      stops: false,
      order: 0,
      going: false,
      waited: 0,
      moved: this.ticks,
    };
    car.route = this.choose(car, lane);
    this.on[lane.id].push(car);
    this.cars.push(car);
  }

  /** The way a driver takes at the end of a lane. */
  private choose(car: Car, lane: Lane, not: Way | null = null): Way | null {
    const open = lane.ways.filter((way) => way !== not && (way.turn < 1 || car.kind < STIFF));
    if (open.length < 2) return open[0] ?? not;
    const straight = open.find((way) => way.turn === 0) as Way;
    const turn = open.find((way) => way.turn !== 0) as Way;
    const { i, j } = lane.to as Junction;
    // Left turns hold up a lane, so fewer people make them.
    const { usual, into, join, arrive, out, home } = OFTEN;
    const { right, left } = i !== 0 ? usual : lane.heading === 1 ? out : lane.heading === 3 ? home : j === 0 ? into : turn.into.heading === 1 ? join : j === LAST_STREET ? arrive : usual;
    const often = turn.turn === 1 ? right : car.kind !== BUS ? left : i === 0 ? OFTEN.bus : 0;
    return this.rnd() < often ? turn : straight;
  }

  /** What the Intelligent Driver Model does about something `gap` metres ahead that moves at `speed`. */
  private follow(car: Car, gap: number, speed: number): number {
    const { v, behind, pull, brake, room } = car;
    const wish = room + Math.max(0, v * behind + (v * (v - speed)) / (2 * Math.sqrt(pull * brake)));
    const near = wish / Math.max(gap, 0.1);
    return pull * (1 - near * near);
  }

  /** Braking for a line `way` metres ahead where the front bumper stops `car.line` before it. */
  private stopAt(car: Car, way: number): number {
    const soft = this.follow(car, way - car.line + car.room, 0);
    const need = (to: number, least: number): number => (car.v * car.v) / (2 * Math.max(to, least));
    // Nobody brakes much harder than it takes to stop where he likes, but whatever the model says, the line holds.
    const a = Math.max(soft, -Math.max(need(way - car.line, 0.3) * 1.15, car.brake));
    const hard = need(way - 0.12, 0.02);
    return hard > car.brake ? Math.min(a, -hard) : a;
  }

  private free(car: Car, top: number): number {
    const v = car.v / Math.min(car.speed, top);
    return v > 1 ? -Math.min(GENTLE, (v - 1) * 9) : car.pull * (1 - v ** 4);
  }

  /** Slows down in time for a curve that begins `way` metres ahead. */
  private before(car: Car, way: number, top: number): number {
    if (car.v <= top) return Infinity;
    const need = (car.v * car.v - top * top) / (2 * Math.max(way, 0.4));
    return need > 1.3 ? -Math.min(need, 4) : Infinity;
  }

  /** Metres free at the start of a lane once everyone there has stopped, less what others were promised. */
  private freeAt(lane: Lane): number {
    const there = this.on[lane.id];
    const last = there[there.length - 1];
    if (!lane.to && !last) return Infinity;
    const end = last ? last.s - last.long + (last.v * last.v) / (2 * FIRM) : lane.length;
    return end - this.taken[lane.id];
  }

  private driveLane(lane: Lane): void {
    const cars = this.on[lane.id];
    const { to } = lane;
    const light = to ? signalAt(to, lane.heading % 2, this.time) : "green";
    /** Everyone ahead may cross, so the next one looks at the junction too. */
    let open = to !== null;
    for (let k = 0; k < cars.length; k++) {
      const car = cars[k];
      let a = this.free(car, Infinity);
      const ahead = cars[k - 1];
      if (ahead) a = Math.min(a, this.follow(car, ahead.s - ahead.long - car.s, ahead.v));
      const { route } = car;
      if (route && to) {
        const way = lane.length - car.s;
        if (route.turn !== 0) a = Math.min(a, this.before(car, way + 1.5, topOf(route)));
        if (open) {
          open = this.askToCross(car, route, way, light);
          if (open) {
            a = Math.min(a, this.yieldTo(car, route, way));
          } else if (light !== "green" || way < this.sight(car)) {
            a = Math.min(a, this.stopAt(car, way));
          }
        }
        if (!ahead) a = Math.min(a, this.lookAhead(car, route, way));
        car.waited = car.v < 0.1 && !ahead ? car.waited + TICK : 0;
        if (car.waited > PATIENCE && !car.cleared) {
          car.route = this.choose(car, lane, route);
          car.waited = 0;
        }
      }
      this.press(car, a);
    }
  }

  /** Metres before a line where a driver decides whether to cross. */
  private sight(car: Car): number {
    return (car.v * car.v) / (2 * car.brake) + car.v * 0.4 + 3;
  }

  /** Whether a car may cross the junction. It keeps its place until the light changes while it can still stop. */
  private askToCross(car: Car, route: Way, way: number, light: "green" | "amber" | "red"): boolean {
    // Whoever has decided to stop for a light sticks to it, also when the foot was a little late.
    const canStop = way > (car.v * car.v) / (2 * (car.stops ? HARD : FIRM)) + 0.15 || car.v < 0.4;
    car.stops = light !== "green" && canStop;
    // Behind someone who waits to turn left, a car stays before the line and keeps the junction free.
    const held = this.isHeld(route.from);
    if (car.cleared) {
      if ((light === "green" && !held) || !canStop) return true;
      car.cleared = false;
      this.taken[route.into.id] -= car.long + car.room;
      return false;
    }
    if (way > this.sight(car)) return false;
    if (light !== "green" && canStop) return false;
    if (car.v < 0.2 && signalAt(route.from.to as Junction, route.heading % 2, this.time - car.wakes) !== "green") return false;
    const need = car.long + car.room;
    if (light === "green" && (held || this.freeAt(route.into) < need || !this.isEmpty(car, route, way))) return false;
    // Someone who can no longer stop goes on over the amber light.
    if (light === "red") return false;
    car.cleared = true;
    car.order = ++this.lastOrder;
    this.taken[route.into.id] += need;
    return true;
  }

  /** Someone from this lane stands in the junction and waits to turn left. */
  private isHeld(lane: Lane): boolean {
    for (const way of lane.ways) {
      if (way.turn !== -1) continue;
      for (const car of this.on[way.id]) if (!car.going && car.s < way.wait + 1) return true;
    }
    return false;
  }

  /** Nobody is left in the junction whom this car would meet. */
  private isEmpty(car: Car, route: Way, way: number): boolean {
    for (const clash of route.clashes) {
      for (const other of this.on[clash.with.id]) {
        const wide = bulk(car) + bulk(other);
        if (other.s - other.long > clash.b1 + wide) continue;
        // Someone who waits to turn left lets this car pass.
        if (clash.sameLight && clash.with.turn === -1 && !other.going && other.s < clash.b0 - wide) continue;
        if (clash.sameLight && route.turn === -1) continue;
        const reach = secondsFor(way + clash.a0 - wide, car.v, car.pull, car.speed);
        if (this.secondsToLeave(other, clash.b1 + wide) + 0.4 > reach) return false;
      }
    }
    return true;
  }

  private secondsToLeave(other: Car, end: number): number {
    const top = other.link.kind === "way" && other.link.turn !== 0 ? 4.3 : other.speed;
    if (other.link.kind === "way" && other.link.turn === -1 && !other.going) return Infinity;
    return secondsFor(end + other.long - other.s, other.v, 1.2, Math.max(other.v, top));
  }

  /** Follows whoever is in the junction, or in the lane behind it. `way` is negative inside the junction. */
  private lookAhead(car: Car, route: Way, way: number): number {
    let a = Infinity;
    const inWay = car.link === route;
    const inside = this.on[route.id];
    for (let k = inside.length - 1; k >= 0; k--) {
      const other = inside[k];
      if (inWay && other.s <= car.s) continue;
      a = this.follow(car, way + other.s - other.long, other.v);
      break;
    }
    if (a === Infinity) {
      const there = this.on[route.into.id];
      const last = there[there.length - 1];
      if (last) a = this.follow(car, way + route.length + last.s - last.long, last.v);
    }
    for (const { way: fork, until } of route.forks) {
      const others = this.on[fork.id];
      for (let k = others.length - 1; k >= 0; k--) {
        const other = others[k];
        if (inWay && other.s <= car.s) continue;
        if (other.s - other.long < until + bulk(other)) a = Math.min(a, this.follow(car, way + other.s - other.long, other.v));
        break;
      }
    }
    return a;
  }

  /** Stops short of the path of someone who crosses first, when he will still be there. */
  private yieldTo(car: Car, route: Way, way: number): number {
    let a = Infinity;
    for (const clash of route.clashes) {
      const others = this.on[clash.with.id];
      for (const other of others) {
        if (other.order > car.order) continue;
        const wide = bulk(car) + bulk(other);
        const left = way + clash.a0 - wide;
        if (left < -0.3 || other.s - other.long > clash.b1 + wide) continue;
        if (clash.sameLight && clash.with.turn === -1 && !other.going) continue;
        const reach = secondsFor(left, car.v, car.pull, car.speed);
        if (this.secondsToLeave(other, clash.b1 + wide) > reach) a = Math.min(a, this.stopAt(car, Math.max(left, 0.02)));
      }
    }
    return a;
  }

  private driveWay(way: Way): void {
    for (const car of this.on[way.id]) {
      let a = this.free(car, topOf(way));
      a = Math.min(a, this.lookAhead(car, way, -car.s));
      const { to, length } = way.into;
      // The next light is so near that it counts from here on.
      if (to && signalAt(to, way.into.heading % 2, this.time) !== "green") a = Math.min(a, this.stopAt(car, way.length - car.s + length));
      if (way.turn === -1 && !car.going) {
        car.going = way.wait === Infinity || (car.s > way.wait - 9 && this.mayTurn(car, way));
        if (!car.going) a = Math.min(a, this.stopAt(car, Math.max(way.wait + 0.3 - bulk(car) - car.s, 0.02)));
      }
      if (way.turn !== -1 || car.going) a = Math.min(a, this.yieldTo(car, way, -car.s));
      this.press(car, a);
    }
  }

  /** Whether the gap in the traffic that comes the other way is long enough for this driver to turn left. */
  private mayTurn(car: Car, way: Way): boolean {
    for (const clash of way.clashes) {
      if (!clash.sameLight) continue;
      const wide = bulk(car);
      const mine = secondsFor(clash.a1 + wide + car.long - car.s, car.v, Math.min(car.pull, 1.8), LEFT * 0.9);
      const other = clash.with;
      const held = this.isHeld(other.from);
      for (const one of this.on[other.id]) {
        const extra = wide + bulk(one);
        if (one.s - one.long > clash.b1 + extra) continue;
        // It stands behind someone who waits as well, so it will not come.
        if (held && one.v < 0.3 && one.s < clash.b0 - extra) continue;
        if (other.turn === -1 && !one.going && one.s < clash.b0 - extra) continue;
        return false;
      }
      if (other.turn === -1 || held) continue;
      const lane = other.from;
      const light = lane.to ? signalAt(lane.to, lane.heading % 2, this.time) : "green";
      for (const one of this.on[lane.id]) {
        const far = lane.length - one.s;
        if (far > 75 || (light !== "green" && !one.cleared)) break;
        if (one.route !== other) continue;
        const comes = secondsFor(far + clash.b0 - wide - bulk(one), one.v, one.pull, one.speed);
        if (comes < mine + car.gap) return false;
      }
    }
    car.order = ++this.lastOrder;
    // Those who come later have seen this car turn, and go after it.
    for (const clash of way.clashes) {
      if (!clash.sameLight || clash.with.turn === -1) continue;
      for (const one of this.on[clash.with.id]) if (one.s < clash.b0) one.order = ++this.lastOrder;
      for (const one of this.on[clash.with.from.id]) if (one.cleared && one.route === clash.with) one.order = ++this.lastOrder;
    }
    return true;
  }

  /** The foot on the pedals: it moves fast, but not at once. */
  private press(car: Car, wish: number): void {
    const a = Math.max(-HARDEST, Math.min(car.pull, wish));
    car.a = Math.max(car.a - PRESS * TICK, Math.min(car.a + EASE * TICK, a));
    if (car.v <= 0 && car.a < 0) car.a = 0;
    if (car.a < -0.55 || (car.v < 0.15 && car.a < 0.2)) car.braking = true;
    else if (car.a > -0.15) car.braking = false;
  }

  private move(link: Lane | Way): void {
    const cars = this.on[link.id];
    let gone = 0;
    for (const car of cars) {
      // One that came from another link in this step has moved.
      if (car.moved === this.ticks) continue;
      car.moved = this.ticks;
      const t = car.a < 0 ? Math.min(TICK, -car.v / car.a) : TICK;
      car.s += car.v * t + 0.5 * car.a * t * t;
      car.v = Math.max(0, car.v + car.a * t);
      if (car.s > link.length && link.kind === "lane" && car.route && !car.cleared) {
        car.s = link.length;
        car.v = 0;
      }
      if (car.s <= link.length) continue;
      if (link.kind === "way") {
        gone++;
        this.taken[link.into.id] -= car.long + car.room;
        car.cleared = car.going = false;
        this.hand(car, link.into);
        car.route = this.choose(car, link.into);
      } else if (car.route) {
        gone++;
        this.turns[car.route.turn + 1]++;
        this.hand(car, car.route);
      } else if (car.s - car.long > link.length) {
        gone++;
        this.cars[this.cars.indexOf(car)] = this.cars[this.cars.length - 1];
        this.cars.pop();
      }
    }
    if (gone) cars.splice(0, gone);
  }

  /** A car goes on to the next link in the same step, and moves there from the next one on. */
  private hand(car: Car, to: Lane | Way): void {
    car.s -= car.link.length;
    car.far += car.link.length;
    car.last = car.link;
    car.link = to;
    car.waited = 0;
    this.on[to.id].push(car);
  }

  private enter(lane: Lane): void {
    this.next[lane.id] -= TICK;
    if (this.next[lane.id] > 0) return;
    const cars = this.on[lane.id];
    const last = cars[cars.length - 1];
    const room = last ? last.s - last.long : lane.length;
    if (room < 9) return;
    // As fast as whoever goes ahead allows.
    const safe = Math.sqrt((last ? last.v * last.v : 0) + 2 * 1.6 * Math.max(0, room - 6));
    this.add(lane, 0, Math.min(10.5, safe));
    const mean = this.headway(lane);
    this.next[lane.id] = 1.6 - Math.log(1 - this.rnd() * 0.98) * (mean - 1.6);
  }

  /** What the light at a junction shows now, for the tests. */
  signal(junction: Junction, axis: number): "green" | "amber" | "red" {
    return signalAt(junction, axis, this.time);
  }
}

const FRONT: Point = { x: 0, z: 0 };
const REAR: Point = { x: 0, z: 0 };
