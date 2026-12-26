import { BoxGeometry, BufferGeometry, MathUtils, Mesh, Quaternion, Vector3, type Object3D } from "three";
import { abs, exp, floor, fract, max, mix, mod, sin, smoothstep, step, uniform, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";
import type { ProbeLitSurface } from "../../render/surfaces";
import type { Frame, WorldContext } from "../../scene/feature";
import { keepStep, tune } from "../../sound/tune.ts";
import { deckPlays } from "./deck-plays";
import { flat, lampMesh, type Lamp } from "./lamps";
import { free, hinge, meshesNamed, type Thing } from "./nodes";

type F = Node<"float">;

/** 33 1/3 turns a minute, rad/s. */
const TURNTABLE = (100 / 3 / 60) * Math.PI * 2;
/** How fast the motor pulls the platter up to speed, and how slowly it runs out, 1/s. */
const MOTOR = 3.2;
const RUN_OUT = 1.5;
/** The hand that stops the tune pulls the platter back, then lets it go. */
const SCRATCH = -9;

/** Places on the controller, measured on its model. The visitor's left is +X. */
const PLATTERS = [new Vector3(1.9495, 0.5492, -0.1968), new Vector3(1.6698, 0.5492, -0.1968)] as const;
const PAD_ROWS = [-0.2907, -0.31375] as const;
const PAD_FIRST = [1.98935, 1.70825] as const;
const PAD_STEP = 0.0258;
const METERS = [1.8156, 1.8049] as const;
const METER_FOOT = -0.2831;
const METER_STEP = 0.0082;
const METER_LAMPS = 5;
const BUTTONS_X = [2.0177, 1.7386] as const;
const PLAY_Z = -0.3072;
const CUE_Z = -0.2806;
const TOP = 0.5379;

/** What a patch of light on the deck stands for, first number of its `means`. */
const PAD = 0;
const METER = 1;
const PLAY = 2;
const CUE = 3;

function lampsOfDeck(): Lamp[] {
  const lamps: Lamp[] = [];
  for (const side of [0, 1] as const) {
    PAD_ROWS.forEach((z, row) => {
      for (let i = 0; i < 4; i++) {
        const at = new Vector3(PAD_FIRST[side] - i * PAD_STEP, TOP, z);
        lamps.push(flat(at, 0.0092, 0.0081, [PAD, row * 4 + i, side, 0]));
      }
    });
    for (let i = 0; i < METER_LAMPS; i++)
      lamps.push(flat(new Vector3(METERS[side], 0.5366, METER_FOOT + i * METER_STEP), 0.0018, 0.0028, [METER, i, side, 0]));
    lamps.push(flat(new Vector3(BUTTONS_X[side], 0.5386, PLAY_Z), 0.0145, 0.0145, [PLAY, 0, side, 0]));
    lamps.push(flat(new Vector3(BUTTONS_X[side], 0.5386, CUE_Z), 0.0145, 0.0145, [CUE, 0, side, 0]));
  }
  return lamps;
}

/** Takes the triangles on one side of the deck out of the mesh that holds both platters. */
function half(both: Mesh, left: boolean): Mesh {
  const { geometry } = both;
  const index = geometry.index;
  const at = geometry.getAttribute("position");
  if (!index) throw new Error("the platters have no index");
  const middle = (PLATTERS[0].x + PLATTERS[1].x) / 2;
  const p = new Vector3();
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    p.fromBufferAttribute(at, index.getX(i)).applyMatrix4(both.matrixWorld);
    if (p.x > middle === left) kept.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  const g = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) g.setAttribute(name, attribute);
  g.setIndex(kept);
  const mesh = new Mesh(g, both.material);
  mesh.name = `Platter_${left ? "left" : "right"}`;
  mesh.position.copy(both.position);
  mesh.quaternion.copy(both.quaternion);
  mesh.scale.copy(both.scale);
  mesh.castShadow = both.castShadow;
  mesh.receiveShadow = both.receiveShadow;
  both.parent?.add(mesh);
  return mesh;
}

/** The DJ controller: its platters turn and its lights run while it plays, wherever the visitor is by then. */
export class Deck implements Thing {
  private readonly platters: { hinge: Object3D; speed: number; angle: number }[];
  private readonly lights: Mesh;
  private readonly marks: Mesh[] = [];
  private readonly beat = uniform(0);
  private readonly power = uniform(0);
  /** 1 holds the pattern still, for visitors who asked for less motion. */
  private readonly still = uniform(0);

  constructor(private readonly world: WorldContext) {
    const { room, surfaces } = world;
    const [both] = meshesNamed(room, "S_playground_HLdj_Main001");
    room.updateMatrixWorld(true);
    const paint = both.material as ProbeLitSurface;
    // The far half of the room, which the metal mirrors, is dark, so the gold needs more colour of its own.
    paint.color.setRGB(0.62, 0.43, 0.2);
    paint.metalness = 0.72;
    const level = new Quaternion();
    this.platters = [true, false].map((left, i) => {
      const at = PLATTERS[i];
      const mark = new Mesh(new BoxGeometry(0.0032, 0.0006, 0.021), surfaces.live());
      (mark.material as ProbeLitSurface).color.setRGB(0.86, 0.86, 0.82);
      mark.name = "PlatterMark";
      mark.position.set(at.x, at.y + 0.0002, at.z - 0.048);
      this.marks.push(mark);
      room.add(mark);
      return { hinge: hinge(room, at, level, [half(both, left), mark]), speed: 0, angle: 0 };
    });
    both.visible = false;
    this.lights = lampMesh("DeckLights", lampsOfDeck(), (at, means) => this.shine(at, means));
    this.lights.visible = false;
    room.add(this.lights);
  }

  private shine(at: Node<"vec2">, means: Node<"vec4">): Node<"vec3"> {
    const { beat, still } = this;
    const is = (kind: number): F => step(abs(means.x.sub(kind)), 0.5);
    const edge = max(abs(at.x), abs(at.y));
    const r = at.length();

    // Left: a light that walks over the pads in eighths, with a tail. Right: columns that answer on the beat.
    const eighth = beat.mul(2);
    const since = mod(floor(eighth).sub(means.y), 8).add(fract(eighth));
    const walk = exp(since.mul(-0.95));
    const column = mod(means.y, 4);
    const answer = step(abs(column.sub(mod(floor(beat), 4))), 0.5).mul(exp(fract(beat).mul(-2.6)));
    const pad = mix(mix(walk, answer, means.z), 0.35, still);
    const red = vec3(1, 0.045, 0.03);
    const amber = vec3(1, 0.32, 0.03);
    const padLight = mix(red, amber, pad.mul(pad)).mul(pad).mul(smoothstep(1, 0.55, edge)).mul(3.4);

    const swing = sin(beat.mul(means.z.mul(1.7).add(2.3))).mul(0.12);
    const loud = mix(exp(fract(beat).mul(-1.9)).mul(0.62).add(0.36).add(swing), 0.6, still);
    const lit = step(means.y.add(0.5).div(METER_LAMPS), loud);
    const green = vec3(0.12, 1, 0.16);
    const meter = mix(mix(green, amber, step(1.5, means.y)), red, step(3.5, means.y)).mul(lit).mul(2.6);

    const ring = smoothstep(0.16, 0.03, abs(r.sub(0.8)));
    const breathe = mix(exp(fract(beat).mul(-1.4)).mul(0.6).add(0.4), 0.7, still);
    const play = green.mul(ring.add(smoothstep(0.75, 0, r).mul(0.12))).mul(breathe).mul(2);
    const cue = amber.mul(ring).mul(0.45);

    return padLight
      .mul(is(PAD))
      .add(meter.mul(is(METER)))
      .add(play.mul(is(PLAY)))
      .add(cue.mul(is(CUE)))
      .mul(this.power) as Node<"vec3">;
  }

  use(): void {
    const on = !deckPlays.read();
    if (!on) for (const p of this.platters) p.speed = SCRATCH;
    this.play(on);
  }

  act(action: string): void {
    if (action === "play") this.play(true);
    if (action === "stop") this.play(false);
  }

  private play(on: boolean): void {
    if (deckPlays.read() === on) return;
    if (on) this.beat.value = 0;
    deckPlays.write(on);
    this.world.signals.emit("deck", on);
  }

  update({ dt, calm }: Frame): void {
    const on = deckPlays.read();
    this.still.value = calm ? 1 : 0;
    this.power.value = MathUtils.damp(this.power.value, on ? 1 : 0, on ? 9 : 4, dt);
    if (!on && this.power.value < 0.004) this.power.value = 0;
    this.lights.visible = this.power.value > 0;
    if (on) this.beat.value = keepStep(this.beat.value, tune.beat(), dt);
    for (const p of this.platters) {
      const wanted = on && !calm ? TURNTABLE : 0;
      p.speed = MathUtils.damp(p.speed, wanted, wanted ? MOTOR : RUN_OUT, dt);
      if (!wanted && Math.abs(p.speed) < 0.02) p.speed = 0;
      if (calm || p.speed === 0) continue;
      p.angle = (p.angle - p.speed * dt) % (Math.PI * 2);
      p.hinge.rotation.y = p.angle;
    }
  }

  dispose(): void {
    if (deckPlays.read()) this.play(false);
    free(this.lights);
    for (const mark of this.marks) free(mark);
  }
}
