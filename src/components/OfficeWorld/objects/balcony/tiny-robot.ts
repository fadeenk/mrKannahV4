import {
  Bone,
  CapsuleGeometry,
  Group,
  MathUtils,
  Mesh,
  PlaneGeometry,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  abs,
  attribute,
  clamp,
  exp,
  float,
  Fn,
  max,
  mix,
  normalGeometry,
  positionGeometry,
  sign,
  smoothstep,
  step,
  uniform,
  uv,
  vec2,
  vec3,
} from "three/tsl";
import { spring, stepSpring, type Spring } from "@site/src/components/OfficeScene/diegetic/spring";
import type { Levels } from "../../render/levels";
import { doorLight, inShadowPlane } from "./tiny-door-light.ts";
import { DOOR, type Scene } from "./tiny-door-plan.ts";
import { block, drum, PAINT, plate, Shapes, turn } from "./tiny-shapes.ts";
import { TinySurface } from "./tiny-surface";

/** Millimetres, from the floor between the wheels. It faces +z. */
const WHEEL = 8;
const NECK = 38;
const SHOULDER = [17.4, 32, 0] as const;
const UPPER_ARM = 10.5;
const HAND = 14;
const EYES = 53.2;

/** What the shader draws: the face on the visor, and the stripes of the scarf. */
const FACE = 1;
const KNIT = 2;

/** Angles, radians. */
const ARM_UP = 1.95;
const ARM_REST = 0.17;
const FOREARM_UP = 0.8;
const WAVES = 0.46;
const WAVES_PER_SECOND = 2.1;
const TILT = 0.3;
const BODY_TURNS = 0.72;
const HEAD_TURNS = 1.1;

/** Its bones, in the order in which they are made. "near" is the arm at +x, which waves. */
const NAMES = ["root", "body", "wheels", "head", "antenna", "nearArm", "nearHand", "farArm", "farHand"] as const;
type Joint = (typeof NAMES)[number];
const joint = (name: Joint): number => NAMES.indexOf(name);

function wheels(s: Shapes): void {
  s.bone = joint("wheels");
  for (const side of [-1, 1]) {
    const lies = { at: [side * 13.2, WHEEL, 0], turn: [0, 0, (-side * Math.PI) / 2] } as const;
    s.add(turn([[4, 0], [6.4, 0], [7.5, 0.5], [WHEEL, 1.6], [WHEEL, 4], [7.5, 5.1], [6.4, 5.6], [5.4, 5.6], [5, 5]], 32), PAINT.rubber, lies);
    s.add(turn([[5.2, 4.6], [2.2, 4.6], [2, 5.1], [1.6, 5.5], [0, 5.6]], 28), PAINT.ceramic, lies);
    // Spokes show that it turns.
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      s.add(new SphereGeometry(0.95, 10, 8), PAINT.mint, {
        at: [side * 17.9, WHEEL + Math.cos(angle) * 3.7, Math.sin(angle) * 3.7],
        size: [0.45, 1, 1],
      });
    }
  }
}

function trunk(s: Shapes): void {
  s.bone = joint("body");
  s.add(block(24, 9, 18, 4), PAINT.charcoal, { at: [0, 10.4, 0] });
  s.add(block(30, 25, 23, 7.5, 5), PAINT.ceramic, { at: [0, 23.4, 0] });
  // A seam runs around it, as around the big one.
  s.add(plate(29.9, 22.9, 7.4, 0.5), PAINT.charcoal, { at: [0, 15.6, 0] });

  s.add(block(18, 11.4, 2, 2.2), PAINT.cream, { at: [0, 25.2, 11] });
  s.add(drum(3.3, 1, 0.25), PAINT.charcoal, { at: [-4.2, 25.4, 11.7], turn: [Math.PI / 2, 0, 0] });
  s.add(new TorusGeometry(3.3, 0.5, 8, 24), PAINT.steel, { at: [-4.2, 25.4, 12.5] });
  s.add(block(0.55, 2.6, 0.4, 0.2, 1), { ...PAINT.terracotta, glow: 0.6 }, { at: [-3.6, 26.2, 12.9], turn: [0, 0, -0.5] });
  ([PAINT.mint, PAINT.charcoal, PAINT.terracotta] as const).forEach((paint, i) =>
    s.add(new SphereGeometry(1.15, 12, 8), paint, { at: [2.6 + (i % 2) * 3.6, 27.4 - (i >> 1) * 3.8, 12], size: [1, 1, 0.6] }),
  );
  s.add(block(3.4, 1.1, 0.8, 0.3, 1), PAINT.charcoal, { at: [6.2, 23.4, 12] });

  s.add(drum(5, 6, 0.6), PAINT.charcoal, { at: [0, 34.6, 0] });
  for (const side of [-1, 1]) s.add(new SphereGeometry(3.7, 16, 12), PAINT.charcoal, { at: [side * 15.7, SHOULDER[1], 0] });

  const wool = { color: [0.52, 0.135, 0.055], rough: 0.95, kind: KNIT } as const;
  s.add(new TorusGeometry(8.1, 2.5, 12, 36), wool, { at: [0, 37.4, 0.3], turn: [Math.PI / 2 - 0.05, 0, 0], size: [1.12, 1, 0.86] });
  s.add(block(5.2, 12, 1.8, 0.9), wool, { at: [7.7, 31.6, 11.9], turn: [0.05, 0.2, 0.16] });
  s.add(new SphereGeometry(2.7, 14, 10), wool, { at: [6.9, 37, 10], size: [1.1, 1, 0.8] });
}

function head(s: Shapes): void {
  s.bone = joint("head");
  s.add(block(36, 25, 26, 9, 5), PAINT.ceramic, { at: [0, 53, 0] });
  s.add(block(30, 17.4, 8, 4.6, 5), { color: [0.007, 0.0085, 0.01], rough: 0.14, kind: FACE }, { at: [0, 52.9, 10.1] });
  s.add(block(31.4, 18.8, 5, 5.2, 5), PAINT.charcoal, { at: [0, 52.9, 10.3] });
  for (const side of [-1, 1]) {
    const lies = { at: [side * 17.4, 53, 0], turn: [0, 0, (-side * Math.PI) / 2] } as const;
    s.add(turn([[4.5, 0], [4.4, 1.5], [3.8, 2.4], [2.4, 2.9], [0, 3]], 24), PAINT.mint, lies);
    s.add(turn([[5.6, 0], [5.5, 0.8], [4.9, 1.1], [4.4, 1.1]], 24), PAINT.steel, lies);
  }
  s.add(drum(2.7, 1.8, 0.6, 18), PAINT.charcoal, { at: [0, 64.6, -1.5] });

  s.bone = joint("antenna");
  s.add(drum(0.62, 11, 0.2, 10), PAINT.steel, { at: [0, 65.5, -1.5] });
  s.add(new SphereGeometry(2.2, 18, 14), { ...PAINT.mint, glow: 1 }, { at: [0, 77.4, -1.5] });
}

function arm(s: Shapes, side: number): void {
  const [x, y] = SHOULDER;
  const at = (dx: number, dy: number, z = 0): readonly [number, number, number] => [side * (x + dx), y + dy, z];
  s.bone = joint(side > 0 ? "nearArm" : "farArm");
  s.add(new CapsuleGeometry(1.75, UPPER_ARM - 2, 5, 14), PAINT.charcoal, { at: at(0, -UPPER_ARM / 2) });
  s.bone = joint(side > 0 ? "nearHand" : "farHand");
  s.add(new SphereGeometry(2.3, 14, 10), PAINT.steel, { at: at(0, -UPPER_ARM) });
  s.add(turn([[0, 0], [2.1, 0.1], [2.9, 1], [3, 6], [2.5, 7.2], [0, 7.4]], 20), PAINT.ceramic, { at: at(0, -UPPER_ARM - 8.4) });
  // A mitten: palm, three fingers and a thumb that points forward.
  s.add(block(4.6, 4.6, 3.2, 1.5), PAINT.mint, { at: at(0, -UPPER_ARM - 10) });
  for (const f of [-1, 0, 1])
    s.add(new CapsuleGeometry(0.82, 2.2, 4, 10), PAINT.mint, {
      at: at(f * 1.55, -UPPER_ARM - 13 + Math.abs(f) * 0.35),
      turn: [0, 0, side * f * 0.16],
    });
  s.add(new CapsuleGeometry(0.85, 1.8, 4, 10), PAINT.mint, { at: at(-2.6, -UPPER_ARM - 10.2, 0.6), turn: [0, 0, side * -0.75] });
}

/** Where each bone turns, millimetres, and the bone it hangs on. */
const JOINTS: Record<Joint, { at: readonly [number, number, number]; on?: Joint }> = {
  root: { at: [0, 0, 0] },
  body: { at: [0, WHEEL, 0], on: "root" },
  wheels: { at: [0, WHEEL, 0], on: "root" },
  head: { at: [0, NECK, 0], on: "body" },
  antenna: { at: [0, 65, -1.5], on: "head" },
  nearArm: { at: [SHOULDER[0], SHOULDER[1], 0], on: "body" },
  nearHand: { at: [SHOULDER[0], SHOULDER[1] - UPPER_ARM, 0], on: "nearArm" },
  farArm: { at: [-SHOULDER[0], SHOULDER[1], 0], on: "body" },
  farHand: { at: [-SHOULDER[0], SHOULDER[1] - UPPER_ARM, 0], on: "farArm" },
};

function skeleton(): Record<Joint, Bone> {
  const bones = {} as Record<Joint, Bone>;
  for (const name of NAMES) {
    const bone = new Bone();
    bone.name = name;
    const { at, on } = JOINTS[name];
    const from = on ? JOINTS[on].at : [0, 0, 0];
    bone.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]).multiplyScalar(0.001);
    if (on) bones[on].add(bone);
    bones[name] = bone;
  }
  return bones;
}

const shoulder = new Vector3();
const hand = new Vector3();
const flat = new Vector2();
const other = new Vector2();

/** The robot behind the tiny door: a small cousin of the one on the bookshelf. */
export class TinyRobot {
  readonly root = new Group();
  private readonly bones = skeleton();
  private readonly made: { dispose: () => void }[] = [];
  /** Lids shut, eyes happy, light of the face; where the eyes look on the visor, millimetres. */
  private readonly face = { shut: uniform(0), happy: uniform(0), power: uniform(1), look: uniform(new Vector2()) };
  private readonly at: Record<"turn" | "yaw" | "pitch" | "tilt" | "lean" | "wave" | "push" | "sway", Spring> = {
    turn: spring(),
    yaw: spring(),
    pitch: spring(),
    tilt: spring(),
    lean: spring(),
    wave: spring(),
    push: spring(),
    sway: spring(),
  };
  private lastZ = 0;
  private speed = 0;
  private here = 0;
  private waved = 0;
  private hopped = Infinity;
  private blinks = 1.4;

  constructor(levels: Levels) {
    const s = new Shapes();
    wheels(s);
    trunk(s);
    head(s);
    arm(s, 1);
    arm(s, -1);
    const geometry = s.build(true);
    const material = this.paint(levels);
    const mesh = new SkinnedMesh(geometry, material);
    mesh.name = "TinyRobot";
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.add(this.bones.root);
    mesh.updateMatrixWorld(true);
    mesh.bind(new Skeleton(NAMES.map((name) => this.bones[name])));
    const ground = this.shadow();
    this.root.add(mesh, ground);
    this.made.push(geometry, material, mesh.skeleton, ground.geometry, ground.material as MeshBasicNodeMaterial);
  }

  private paint(levels: Levels): TinySurface {
    const { face } = this;
    const color = vec3(attribute<"vec3">("color", "vec3"));
    const look = attribute<"vec4">("look", "vec4");
    const is = (kind: number): Node<"float"> => step(abs(look.w.sub(kind)), 0.5);
    const p = positionGeometry.mul(1000);

    const eyes = Fn(() => {
      const side = sign(p.x);
      const e = vec2(p.x.sub(side.mul(6.5)), p.y.sub(EYES)).sub(face.look).toVar();
      const soft = max(p.x.fwidth(), p.y.fwidth()).mul(0.8).clamp(0.05, 1.5).toVar();
      const oval = e.div(vec2(1, mix(float(1.18), float(0.1), face.shut))).length().toVar();
      const round = smoothstep(soft, soft.negate(), oval.sub(3.1));
      const c = e.add(vec2(0, 1.5)).toVar();
      const arc = smoothstep(soft, soft.negate(), c.length().sub(3.3).abs().sub(0.85)).mul(smoothstep(0, 0.9, c.y));
      const lit = mix(round.mul(oval.mul(-0.1).add(1.25)), arc.mul(1.15), face.happy);
      const halo = exp(oval.sub(3).max(0).mul(-0.55)).mul(0.075);
      const cheeks = smoothstep(1.7, 0.4, vec2(p.x.abs().sub(11), p.y.sub(EYES - 4.4)).length()).mul(face.happy);
      const front = smoothstep(0.35, 0.7, normalGeometry.z).mul(is(FACE));
      return levels.mint.mul(lit.mul(3.1).add(halo)).add(vec3(1, 0.16, 0.08).mul(cheeks.mul(0.34))).mul(face.power).mul(front);
    })();

    const m = new TinySurface(levels, "door");
    m.name = "TinyRobot";
    m.colorNode = Fn(() => {
      // Rows of stitches, and a cream stripe now and then.
      const along = p.x.atan(p.z).mul(8.1).mul(is(KNIT)).toVar();
      const rows = along.mul(1.15).add(p.y.mul(0.8)).fract().sub(0.5).abs().mul(2);
      const stripe = smoothstep(0.42, 0.5, along.add(p.y.mul(0.55)).mul(0.16).fract().sub(0.5).abs());
      const wool = mix(color, vec3(0.66, 0.54, 0.37), stripe).mul(rows.mul(0.35).add(0.72));
      return mix(color, wool, is(KNIT));
    })();
    m.roughnessNode = look.x;
    m.metalnessNode = look.y;
    m.emissiveNode = color.mul(look.z.mul(1.6)).add(eyes);
    return m;
  }

  /** The dark spot below it, which the light of the lamp alone does not give. */
  private shadow(): Mesh {
    const m = new MeshBasicNodeMaterial();
    m.name = "TinyRobotGround";
    const at = uv().sub(0.5).mul(vec2(56, 40)).toVar();
    const body = smoothstep(1, 0.2, at.div(vec2(24, 16)).length()).mul(0.5);
    const tyres = smoothstep(1, 0.1, vec2(at.x.abs().sub(16.4), at.y).div(vec2(4.6, 6.4)).length()).mul(0.75);
    m.colorNode = vec3(0);
    m.opacityNode = body.oneMinus().mul(tyres.oneMinus()).oneMinus();
    m.transparent = true;
    m.depthWrite = false;
    const mesh = new Mesh(new PlaneGeometry(0.056, 0.04).rotateX(-Math.PI / 2), m);
    mesh.position.y = 0.0005;
    return mesh;
  }

  /** It jumps for joy, on a second knock. */
  hop(): void {
    this.hopped = 0;
  }

  /** Before it comes in sight again. */
  rest(): void {
    for (const s of Object.values(this.at)) s.x = s.v = 0;
    this.speed = this.here = this.waved = 0;
    this.hopped = Infinity;
    this.lastZ = NaN;
  }

  /** Moves it to where the scene has it. It looks at `drone`, or before it while it pushes the ball. */
  update(dt: number, time: number, { robot, moment, waves }: Scene, drone: Vector3, calm: boolean): void {
    const { bones, at, root, face } = this;
    root.position.set(robot.x, DOOR.sill, robot.z);
    const ran = Number.isNaN(this.lastZ) ? 0 : robot.z - this.lastZ;
    this.lastZ = robot.z;
    if (dt > 0) this.speed = MathUtils.damp(this.speed, ran / dt, 30, dt);
    bones.wheels.rotation.x += (ran * 1000) / WHEEL;
    this.here = moment === "stays" ? this.here + dt : 0;
    this.waved = waves ? this.waved + dt : 0;
    this.hopped += dt;

    const eyes = DOOR.sill + EYES / 1000;
    const [dx, dy, dz] = [drone.x - robot.x, drone.y - eyes, Math.max(drone.z - robot.z, 0.02)];
    const pushes = moment === "pushes";
    const heading = pushes ? -0.15 : Math.atan2(dx, dz);
    const turns = moment === "stays" ? 0.8 : moment === "leaves" ? 0.45 : 0.3;
    const go = (s: Spring, to: number, stiff: number, damp: number): number => stepSpring(s, to, dt, stiff, damp, calm);
    const turned = go(at.turn, MathUtils.clamp(heading * turns, -BODY_TURNS, BODY_TURNS), 70, 15);
    const yaw = go(at.yaw, MathUtils.clamp(heading - turned, -HEAD_TURNS, HEAD_TURNS), 150, 21);
    const up = pushes ? 0.18 : Math.atan2(dy, Math.hypot(dx, dz));
    const pitch = go(at.pitch, MathUtils.clamp(up, -0.4, 0.75), 120, 18);
    // First it looks with its head to one side, then it knows its guest.
    const asks = this.here > 0.12 && this.here < 0.75;
    const tilt = go(at.tilt, asks ? TILT : waves ? -0.1 : 0, 110, 13);
    const lean = go(at.lean, MathUtils.clamp(this.speed * 0.9, -0.3, 0.3) + (pushes ? 0.1 : 0), 190, 15);
    const wave = go(at.wave, waves ? 1 : 0, 105, 14);
    const push = go(at.push, pushes ? 1 : 0, 130, 19);
    const sway = go(at.sway, lean * -0.8 + at.yaw.v * 0.02, 240, 6);

    const hop = this.hopped < 0.3 ? Math.sin((this.hopped / 0.3) * Math.PI) : 0;
    root.position.y += calm ? 0 : hop * 0.006;
    root.rotation.y = turned;
    bones.body.rotation.x = lean;
    bones.head.rotation.set(-pitch - lean, yaw, tilt, "YXZ");
    bones.antenna.rotation.set(sway, 0, -tilt * 0.4 + at.tilt.v * -0.05);
    const swing = calm ? 0 : Math.sin(this.waved * Math.PI * 2 * WAVES_PER_SECOND) * WAVES;
    const trails = MathUtils.clamp(this.speed * 1.4, -0.5, 0.5) * (1 - push);
    bones.nearArm.rotation.set(-Math.PI * 0.47 * push + trails * (1 - wave), 0, MathUtils.lerp(ARM_REST * (1 - push), ARM_UP, wave));
    bones.nearHand.rotation.set(-0.25 * (1 - wave) * (1 - push), 0, wave * (FOREARM_UP + swing));
    const joy = hop * 0.7;
    bones.farArm.rotation.set(-Math.PI * 0.47 * push + trails, 0, -(ARM_REST + joy) * (1 - push));
    bones.farHand.rotation.set(-0.25 * (1 - push), 0, 0);

    this.blinks -= dt;
    if (this.blinks < 0) this.blinks = 1.6 + Math.random() * 2.2;
    face.shut.value = calm ? 0 : MathUtils.smoothstep(0.13 - Math.abs(this.blinks - 0.13), 0, 0.09);
    face.happy.value = MathUtils.damp(face.happy.value, this.waved > 0.2 ? 1 : 0, calm ? 1000 : 22, dt);
    face.look.value.set(MathUtils.clamp(heading - turned - yaw, -0.6, 0.6) * 2.4, MathUtils.clamp(up - pitch, -0.5, 0.5) * 2.2);
    face.power.value = calm ? 1 : 0.94 + 0.06 * Math.sin(time * 5);
    this.castOnDeck();
  }

  /** Tells the light of the doorway where the robot and its raised hand stand in it. */
  private castOnDeck(): void {
    const { root, bones } = this;
    root.updateMatrixWorld(true);
    const { robot, arm: limb } = doorLight;
    robot.value.set(root.position.x, root.position.z);
    inShadowPlane(shoulder.setFromMatrixPosition(bones.nearArm.matrixWorld), root.position, flat);
    inShadowPlane(hand.set(0, -HAND / 1000, 0).applyMatrix4(bones.nearHand.matrixWorld), root.position, other);
    limb.value.set(flat.x, flat.y, other.x, other.y);
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const thing of this.made) thing.dispose();
  }
}
