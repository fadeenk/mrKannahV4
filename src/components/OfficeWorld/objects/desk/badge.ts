import { BufferAttribute, BufferGeometry, DoubleSide, Group, MathUtils, Matrix4, Mesh, Quaternion, Vector3, type Object3D } from "three";
import { spring, stepSpring } from "@site/src/components/OfficeScene/diegetic/spring";
import type { Vec3 } from "@site/src/data/office-scene";
import type { ProbeLitSurface } from "../../render/surfaces";
import type { WorldContext } from "../../scene/feature";
import type { Reaction } from "../types";
import { BADGE_MM } from "./badge-art";
import { badgeSide } from "./badge-side";
import { DROP, HOOK, STRAP, Swing } from "./badge-swing.ts";
import type { Faces } from "./card-art";
import { Hold, Track, dropPrint, mover, part, printFace, printGlow, showPrint, type View } from "./held";

const STRAP_WIDTH = 0.0207;
/** The card hangs this far back from the strap, toward the wall. */
const SET_BACK = 0.004;
const CARD_THICK = 0.004;
const LIFT = 0.0002;

const RIBBON_STEPS = 18;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const REST_ACROSS = new Vector3(0, 0, -1);

/** The strap as a flat ribbon that bends between the hook and the badge. */
class Ribbon {
  readonly geometry = new BufferGeometry();
  private readonly at = new BufferAttribute(new Float32Array((RIBBON_STEPS + 1) * 6), 3);
  private readonly normal = new BufferAttribute(new Float32Array((RIBBON_STEPS + 1) * 6), 3);
  private readonly bend = new Vector3();
  private readonly point = new Vector3();
  private readonly along = new Vector3();
  private readonly across = new Vector3();
  private readonly face = new Vector3();

  constructor() {
    const uv = new Float32Array((RIBBON_STEPS + 1) * 4);
    const index: number[] = [];
    for (let i = 0; i <= RIBBON_STEPS; i++) {
      // The strap's print starts at the hook, its left edge first.
      uv.set([0, i / RIBBON_STEPS, 1, i / RIBBON_STEPS], i * 4);
      const a = i * 2;
      if (i < RIBBON_STEPS) index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    this.geometry.setAttribute("position", this.at);
    this.geometry.setAttribute("normal", this.normal);
    this.geometry.setAttribute("uv", new BufferAttribute(uv, 2));
    this.geometry.setIndex(index);
  }

  /** `end` is where the badge hangs, `right` the badge's own right. */
  lay(end: Vector3, right: Vector3): void {
    const { bend, point, along, across, face } = this;
    const straight = along.subVectors(end, HOOK).length();
    along.normalize();
    // A strap that is not taut hangs in a curve: down, or off the wall when it hangs straight.
    const sag = Math.sqrt(Math.max(0, STRAP - straight) * straight * 0.375);
    bend.set(0.35, -1, 0).addScaledVector(along, -bend.dot(along)).normalize();
    bend.multiplyScalar(sag * 2).addScaledVector(HOOK, 0.5).addScaledVector(end, 0.5);
    for (let i = 0; i <= RIBBON_STEPS; i++) {
      const t = i / RIBBON_STEPS;
      const u = 1 - t;
      point.copy(HOOK).multiplyScalar(u * u).addScaledVector(bend, 2 * u * t).addScaledVector(end, t * t);
      along.subVectors(bend, HOOK).multiplyScalar(u).addScaledVector(end, t).addScaledVector(bend, -t).normalize();
      across.lerpVectors(REST_ACROSS, right, t * t);
      across.addScaledVector(along, -across.dot(along)).normalize();
      face.crossVectors(along, across).normalize();
      for (const [side, k] of [
        [-0.5, i * 2],
        [0.5, i * 2 + 1],
      ]) {
        const s = side * STRAP_WIDTH;
        this.at.setXYZ(k, point.x + across.x * s, point.y + across.y * s, point.z + across.z * s);
        this.normal.setXYZ(k, face.x, face.y, face.z);
      }
    }
    this.at.needsUpdate = this.normal.needsUpdate = true;
  }
}

/** Half the depth of the box that a click on the held badge meets, metres. */
const HELD_DEPTH = 0.012;

/** The badge on its lanyard: the air of the drone moves it. Used, it comes up with its front, and then turns over. */
export function makeBadge(world: WorldContext, faces: Faces, view: View): Reaction {
  const { room, surfaces, drone } = world;
  const node = mover(room, "DYN_badge");
  const strap = mover(room, "DYN_lanyard");
  const parent = node.parent as Object3D;

  /** Hangs from the end of the strap: +X to its right, +Y up, +Z out of its printed face. */
  const tag = new Group();
  tag.name = "Badge";
  const swing = new Swing();
  const { end, card, wantedEnd, wantedCard } = swing;
  tag.position.copy(swing.restEnd);
  tag.quaternion.setFromAxisAngle(Y, Math.PI / 2);
  room.add(tag);
  tag.attach(node);

  const [w, h] = [BADGE_MM.width / 1000, BADGE_MM.height / 1000];
  const front = printFace(surfaces, faces.front, w, h, 0);
  const back = printFace(surfaces, faces.back, w, h, 0);
  front.mesh.position.set(0, -DROP, -SET_BACK + CARD_THICK / 2 + LIFT);
  back.mesh.position.set(0, -DROP, -SET_BACK - CARD_THICK / 2 - LIFT);
  back.mesh.rotation.y = Math.PI;
  for (const side of [front, back]) {
    // The canvas is clear outside the round corners.
    side.material.alphaTest = 0.5;
    tag.add(side.mesh);
  }

  const ribbon = new Ribbon();
  const cloth = surfaces.live();
  cloth.name = "Strap in motion";
  cloth.map = strap instanceof Mesh ? (strap.material as ProbeLitSurface).map : null;
  cloth.roughness = 0.75;
  cloth.side = DoubleSide;
  const band = new Mesh(ribbon.geometry, cloth);
  band.castShadow = band.receiveShadow = true;
  band.frustumCulled = false;
  // The baked strap hangs there until the one that moves can be drawn, and if it never can.
  let over = false;
  world.compile(band).then(
    () => {
      if (over) return;
      room.add(band);
      strap.visible = false;
    },
    () => undefined,
  );

  const track = new Track(0.9, 0.8);
  const twist = spring(0);
  let still = 0;

  const hold = new Hold(world, view, { distance: 0.22, width: w, height: h, raised: 0.16 });
  const held = hold.pose;
  const heldEnd = new Vector3();
  const facing = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  const out = new Vector3();
  const basis = new Matrix4();
  const turn = new Quaternion();

  const hang = (share: number): void => {
    up.subVectors(end.at, card.at).normalize();
    facing.set(0, 0, 1).applyQuaternion(held.turn);
    out.lerpVectors(X, facing, share);
    right.crossVectors(up, out).normalize();
    out.crossVectors(right, up);
    tag.position.copy(end.at);
    tag.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, out));
    ribbon.lay(end.at, right);
    tag.quaternion.multiply(turn.setFromAxisAngle(Y, Math.PI * twist.x));
  };

  const turnOver = (): void => badgeSide.write(badgeSide.read() === "front" ? "code" : "front");
  const box = { at: [0, 0, 0] as Vec3, half: [HELD_DEPTH, h / 2, w / 2] as Vec3 };

  return {
    use: () => {
      if (track.out) turnOver();
      else badgeSide.write("front");
      track.send(true);
      still = 0;
    },
    act: (action) => {
      if (action === "turn" && track.out) turnOver();
    },
    close: () => {
      track.send(false);
      badgeSide.write("hangs");
    },
    held: () => (track.out && track.at > 0.5 ? box : null),
    update: ({ dt, time, night, calm }) => {
      const moving = track.step(dt, calm);
      const share = part(track.at, 0, 1);
      const air = calm || moving ? 0 : swing.blow(drone, time);
      if (air === 0) swing.push.set(0, 0, 0);
      const speed = swing.speed + Math.abs(twist.v);
      still = moving || air > 0 || speed > 0.012 ? 0 : still + dt;
      if (still > 0.6 && !track.out) {
        if (front.mesh.visible) {
          showPrint(front, 0, 0);
          showPrint(back, 0, 0);
        }
        return;
      }

      hold.follow(track, dt, calm);
      heldEnd.copy(held.at).addScaledVector(up.copy(Y).applyQuaternion(held.turn), DROP);
      // On the way down the place where it is wanted goes from the drone to the wall.
      const down = track.out ? 0 : 1 - share;
      wantedEnd.lerpVectors(heldEnd, swing.restEnd, down);
      wantedCard.lerpVectors(held.at, swing.restCard, down);
      if (calm) swing.place();
      else swing.step(dt, share);
      // The strap untwists by itself; a gust turns the badge a little.
      twist.v += swing.push.z * dt * 0.12;
      const code = badgeSide.read() === "code";
      stepSpring(twist, code && track.at > 0.45 ? 1 : 0, dt, code ? 42 : 60, code ? 7.5 : 9, calm);
      hang(share);
      card.at.toArray(box.at);
      const glow = MathUtils.lerp(0.02, printGlow(night), share);
      showPrint(front, 1, glow);
      showPrint(back, 1, glow);
    },
    dispose: () => {
      badgeSide.write("hangs");
      over = true;
      strap.visible = true;
      band.removeFromParent();
      ribbon.geometry.dispose();
      cloth.dispose();
      parent.attach(node);
      dropPrint(front);
      dropPrint(back);
      tag.removeFromParent();
    },
  };
}
