import { MathUtils, Matrix4, Mesh, Plane, Quaternion, Vector3, type Object3D, type Ray } from "three";
import { MeshStandardNodeMaterial, type Node } from "three/webgpu";
import { dot, float, materialRoughness, max, mix, positionWorld, smoothstep, texture, userData, vec4 } from "three/tsl";
import { spring, stepSpring } from "@site/src/components/OfficeScene/diegetic/spring";
import { SHELF_BOOKS, type ShelfBook } from "@site/src/data/bookshelf";
import { LAMP_INNER, LAMP_OUTER } from "../../render/levels";
import type { Frame, WorldContext } from "../../scene/feature";
import { overlayOf } from "../../use/overlay.ts";
import { Hold, Track, part, type Pose } from "../desk/held";
import type { Reaction } from "../types";
import { PULL, SHELF_PITCH } from "./shelf";

/** Metres from its place at which a book has all the light of the open air. */
const AWAY = 0.05;
/** Air between a book that has come out and its neighbours, before it turns. */
const CLEAR = 0.025;
/** A book on a wire stand has to rise over the hooks that hold it. */
const HOOK = 0.02;
/** Metres from the camera per metre of height, so that the tallest book still has air over it. */
const TALL = 1.55;
/** A held book hides the shelf this far past its edges, metres: a click there still means the book. */
const MARGIN = 0.008;
/** Where a held book waits while the visitor looks for another: metres from the camera, and shares of the free picture. */
const ASIDE = { distance: 0.42, left: 0.98, down: 0.6 } as const;
/** The robot turns its head and body this far at most, radians. */
const ROBOT_TURN = 0.7;
const HOP_SECONDS = 0.42;

/** Light of its own that a book has in the hand, by day and by night: up there it turns away from the lamps. */
const READING = { day: 0.04, night: 0.2 } as const;

/** The most lux that a held book takes from the headlight: on a phone it is right in the beam, a hand away. */
const DAZZLED = { day: 0.6, night: 1.4 } as const;
/** About what the room itself throws on a held book, lux. */
const ROOM_LIGHT = { day: 2.6, night: 0.4 } as const;

const UP = new Vector3(0, 1, 0);
const none = new Quaternion();
const wanted = new Quaternion();
const spin = new Quaternion();
const loose = new Vector3();
const facing = new Plane();
const met = new Vector3();
const corner = new Vector3();
const eye = new Vector3();
const cornerTurn = new Quaternion();
const toEye = new Matrix4();

/** What a mesh of a book tells its material, by userData. */
type Lit = { reading: number; held: number };

type Volume = {
  book: ShelfBook;
  node: Object3D;
  rest: Vector3;
  /** Undoes the turn it stands in, so that its cover faces +Z. */
  upright: Quaternion;
  showsCover: boolean;
  track: Track;
  hold: Hold;
  /** Where it is held now, and how it is turned: up in front, or aside. */
  held: Pose;
  /** 1 while the visitor means it: it comes out of its row a little, as under a finger. */
  pull: ReturnType<typeof spring>;
  /** 1 while the spine is turned to the visitor. */
  spine: ReturnType<typeof spring>;
  wantsSpine: boolean;
};

function volume(world: WorldContext, root: Object3D, book: ShelfBook): Volume {
  const node = root.getObjectByName(`DYN_book_${book.id}`);
  if (!node) throw new Error(`back.glb has no DYN_book_${book.id}`);
  const [height, width] = book.size;
  const rest = new Quaternion(...book.rest);
  return {
    book,
    node,
    rest: node.position.clone(),
    upright: rest.clone().invert(),
    showsCover: Math.abs(rest.y) < 0.4,
    track: new Track(1.25, 0.95),
    hold: new Hold(world, { at: book.at, yaw: 0, pitch: SHELF_PITCH }, { distance: Math.max(0.37, height * TALL), width, height, raised: 0.27 }),
    held: { at: new Vector3(), turn: new Quaternion() },
    pull: spring(0),
    spine: spring(0),
    wantsSpine: false,
  };
}

/** The twelve books and the toy robot. A book leaves its place, turns its cover to the drone, and goes back. */
class Library {
  private readonly volumes = new Map<string, Volume>();
  private readonly robotNode: Object3D | undefined;
  private readonly robotRest = new Vector3();
  private readonly turn = spring(0);
  /** 1 while the book in the hand makes room for a look around. */
  private readonly aside = spring(0);
  private asked = false;
  private hop = HOP_SECONDS;
  /** The time of the last frame that ran: each reaction asks for the frame, and one of them is enough. */
  private seen = -1;

  constructor(
    private readonly world: WorldContext,
    root: Object3D,
  ) {
    for (const book of SHELF_BOOKS) this.volumes.set(book.id, volume(world, root, book));
    this.robotNode = root.getObjectByName("DYN_robot");
    if (this.robotNode) this.robotRest.copy(this.robotNode.position);
    this.lightPages();
  }

  /** Whether a book in the hand is in the way of a line from the camera. */
  private readonly hides = (ray: Ray): boolean => {
    for (const { track, held, node, book, spine } of this.volumes.values()) {
      if (track.at < 0.4) continue;
      const { turn } = held;
      facing.setFromNormalAndCoplanarPoint(met.set(0, 0, 1).applyQuaternion(turn), node.position);
      if (!ray.intersectPlane(facing, met)) continue;
      met.sub(node.position).applyQuaternion(spin.copy(turn).invert());
      const [height, width, thick] = book.size;
      const across = MathUtils.lerp(width, thick, MathUtils.clamp(spine.x, 0, 1));
      if (Math.abs(met.x) < across / 2 + MARGIN && Math.abs(met.y) < height / 2 + MARGIN) return true;
    }
    return false;
  };

  /** Finds the corner of the free picture where a book is out of the way, but still in the hand. */
  private findCorner(): void {
    const { camera } = this.world;
    const right = (camera.view?.offsetX ?? 0) * 2;
    const bottom = (camera.view?.offsetY ?? 0) * 2;
    const tall = camera.lens.tall * ASIDE.distance;
    eye.setFromMatrixPosition(camera.matrixWorld);
    corner.set(-ASIDE.left * tall * camera.aspect * (1 - right), -ASIDE.down * tall * (1 - bottom), -ASIDE.distance);
    corner.applyMatrix4(camera.matrixWorld);
    cornerTurn.setFromRotationMatrix(toEye.lookAt(eye, corner, UP));
  }

  /** All books share one node, which reads how much each of them is lit. */
  private lightPages(): void {
    let glow: Node<"vec3"> | null = null;
    let print: Node<"vec4"> | null = null;
    const told = (name: keyof Lit): Node<"float"> => userData(name, "float") as unknown as Node<"float">;
    const sheen = mix(materialRoughness, float(1), told("held"));
    for (const { node } of this.volumes.values()) {
      node.traverse((o) => {
        if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardNodeMaterial) || !o.material.map) return;
        Object.assign(o.userData, { reading: 0, held: 0 } satisfies Lit);
        glow ??= texture(o.material.map).rgb.mul(told("reading"));
        print ??= vec4(texture(o.material.map).rgb.mul(mix(float(1), this.shade(), told("held"))), 1);
        if (o.material.emissiveNode === glow) return;
        o.material.emissiveNode = glow;
        o.material.colorNode = print;
        // A hand away from the headlight, the sheen of a cover burns out before its colour does.
        o.material.roughnessNode = sheen;
        o.material.needsUpdate = true;
      });
    }
  }

  /** Takes one book out and puts the others back. */
  private take(id: string | null): void {
    for (const v of this.volumes.values()) {
      const out = v.book.id === id;
      if (out && !v.track.out) v.wantsSpine = false;
      v.track.send(out);
    }
  }

  book(id: string): Reaction {
    const v = this.volumes.get(id);
    if (!v) throw new Error(`No book "${id}" on the shelf`);
    return {
      use: () => this.take(id),
      act: (action) => {
        if (action === "spine" || action === "cover") v.wantsSpine = action === "spine";
        else if (action === "all") this.world.signals.emit("askUse", "bookshelf");
        else if (action === "next" || action === "previous")
          overlayOf(this.world.signals).step?.(action === "next" ? 1 : -1);
      },
      close: () => v.track.send(false),
      update: (frame) => this.update(frame),
    };
  }

  robot(): Reaction {
    return {
      use: () => {
        this.asked = true;
        this.hop = 0;
      },
      act: (action) => {
        const [verb, id] = action.split(":");
        if (verb !== "show") return;
        this.take(id || null);
        this.hop = 0;
      },
      close: () => {
        this.asked = false;
        this.take(null);
      },
      update: (frame) => this.update(frame),
    };
  }

  private update(frame: Frame): void {
    if (frame.time === this.seen) return;
    this.seen = frame.time;
    const overlay = overlayOf(this.world.signals);
    const { near } = overlay;
    const volumes = [...this.volumes.values()];
    overlay.hides = volumes.some((v) => v.track.out) ? this.hides : null;
    stepSpring(this.aside, overlay.looksAround ? 1 : 0, frame.dt, 90, 18, frame.calm);
    if (this.aside.x !== 0) this.findCorner();
    for (const v of volumes) {
      const pulled = v.pull.x !== 0;
      stepSpring(v.pull, near === `book-${v.book.id}` ? 1 : 0, frame.dt, 320, 27, frame.calm);
      stepSpring(v.spine, v.wantsSpine && v.track.out ? 1 : 0, frame.dt, 80, 16, frame.calm);
      v.hold.follow(v.track, frame.dt, frame.calm);
      if (v.track.step(frame.dt, frame.calm) || pulled || v.pull.x !== 0) this.place(v, frame);
    }
    this.moveRobot(frame);
  }

  private place(v: Volume, { time, night, calm }: Frame): void {
    const { node, rest, track, book } = v;
    const t = track.at;
    const pose = v.held;
    // On its way back it starts from where it was.
    if (track.out) {
      pose.at.copy(v.hold.pose.at).lerp(corner, this.aside.x);
      pose.turn.copy(v.hold.pose.turn).slerp(cornerTurn, this.aside.x);
    }
    const out = part(t, v.showsCover ? 0.1 : 0, 0.44);
    const travel = part(t, 0.36, 1);
    loose.copy(rest);
    loose.z += Math.max(out * (book.half[2] * 2 + CLEAR), v.showsCover ? 0 : v.pull.x * PULL.out);
    if (v.showsCover) loose.y += Math.max(HOOK * part(t, 0, 0.16), v.pull.x * PULL.up);
    node.position.lerpVectors(loose, pose.at, travel);

    // The binding is on the left of the cover, or on the right when the book reads from right to left.
    spin.setFromAxisAngle(UP, (Math.PI / 2) * v.spine.x * (book.binding === "left" ? 1 : -1));
    wanted.copy(pose.turn).multiply(spin).multiply(v.upright);
    node.quaternion.slerpQuaternions(none, wanted, part(t, 0.4, 0.95));
    // Side on, the book reaches half its width toward the camera: it moves back by as much.
    node.position.addScaledVector(loose.set(0, 0, 1).applyQuaternion(pose.turn), (-book.size[1] / 2) * v.spine.x * travel);
    if (!calm) node.position.y += Math.sin(time * 1.6) * 0.0018 * travel;
    this.world.surfaces.loosen(node, Math.min(1, node.position.distanceTo(rest) / AWAY));
    const reading = MathUtils.lerp(READING.day, READING.night, night) * travel;
    node.traverse((o) => {
      if (o.userData.held === undefined) return;
      o.userData.reading = reading;
      o.userData.held = travel;
    });
  }

  /** How much of its colour a point of a held print keeps: less, the more light the headlight throws on it. */
  private shade(): Node<"float"> {
    const { lampPosition, lampDirection, lampPower, night } = this.world.levels;
    const to = positionWorld.sub(lampPosition).toVar();
    const square = max(dot(to, to), 1e-4).toVar();
    const cone = smoothstep(Math.cos(LAMP_OUTER), Math.cos(LAMP_INNER), dot(to, lampDirection).div(square.sqrt()));
    const lux = lampPower.mul(Math.PI).mul(cone).div(square).toVar();
    const most = mix(float(DAZZLED.day), DAZZLED.night, night);
    const room = mix(float(ROOM_LIGHT.day), ROOM_LIGHT.night, night).toVar();
    return room.add(lux.mul(most).div(lux.add(most))).div(room.add(lux));
  }

  private moveRobot({ dt, time, calm }: Frame): void {
    const node = this.robotNode;
    if (!node) return;
    const { drone } = this.world;
    const toward = Math.atan2(drone.position.x - this.robotRest.x, drone.position.z - this.robotRest.z);
    stepSpring(this.turn, this.asked ? MathUtils.clamp(toward, -ROBOT_TURN, ROBOT_TURN) : 0, dt, 70, 13, calm);
    this.hop = calm ? HOP_SECONDS : Math.min(HOP_SECONDS, this.hop + dt);
    const jump = Math.sin((this.hop / HOP_SECONDS) * Math.PI);
    const sway = this.asked && !calm ? Math.sin(time * 2.1) * 0.03 : 0;
    node.position.copy(this.robotRest);
    node.position.y += jump * 0.022;
    node.rotation.set(0, this.turn.x, sway + jump * 0.08);
  }
}

const libraries = new WeakMap<WorldContext, Promise<Library>>();

/** The library of a world: every book and the robot share it. */
export function libraryOf(world: WorldContext): Promise<Library> {
  const known = libraries.get(world);
  if (known) return known;
  const made = world.part("back").then((root) => new Library(world, root));
  libraries.set(world, made);
  return made;
}
