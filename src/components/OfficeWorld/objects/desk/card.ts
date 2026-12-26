import { Group, MathUtils, Quaternion, Vector3, type Object3D } from "three";
import { spring, stepSpring } from "@site/src/components/OfficeScene/diegetic/spring";
import type { Vec3 } from "@site/src/data/office-scene";
import type { WorldContext } from "../../scene/feature";
import type { Reaction } from "../types";
import { TAB_MM, type Faces } from "./card-art";
import { Hold, Track, dropPrint, part, printFace, printGlow, printShade, showPrint, type Pose, type View } from "./held";

type CardSpec = {
  /** The thing that leaves: the whole card, or a pinned card without its pin. */
  node: (room: Object3D) => Object3D;
  faces: Faces;
  /** Metres: across, up, thick. */
  size: Vec3;
  /** Its middle at rest, and how it leans there: radians about X, Y or Z of the world. */
  rest: { at: Vec3; axis: Vec3; lean: number };
  /** Metres it goes along its own up and face directions before it leaves its place. */
  free: { up: number; out: number };
  /** A pinned card swings out under its pin first: radians, and the pin's height over the middle. */
  tug?: { angle: number; pin: number };
  /** The side that it shows when it is taken. */
  shows: "front" | "back";
  view: View;
  distance: number;
};

/** The art lies this far off the card, so the two never fight over a pixel. */
const LIFT = 0.0002;
/** Middle of the tab over the middle of its card, and half its thickness, metres. */
const TAB = { x: -0.012, y: 0.0755, half: 0.0025 } as const;
/** Metres from its place at which a card has all the light of the open air. */
const AWAY = 0.05;
const FACE_ROOM = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/** A card that comes to the drone, turns over, and goes back to its place. */
export function makeCard(world: WorldContext, spec: CardSpec): Reaction {
  const { surfaces, room } = world;
  const [width, height, depth] = spec.size;
  const node = spec.node(room);
  const parent = node.parent as Object3D;

  const rest: Pose = {
    at: new Vector3(...spec.rest.at),
    turn: new Quaternion().setFromAxisAngle(new Vector3(...spec.rest.axis), spec.rest.lean).multiply(FACE_ROOM),
  };
  const frame = new Group();
  // Its body, for the light on it: the prints hang here.
  frame.name = `${node.name} out`;
  frame.position.copy(rest.at);
  frame.quaternion.copy(rest.turn);
  room.add(frame);
  frame.attach(node);

  const { front, back, tab } = spec.faces;
  const prints = [printFace(surfaces, front, width, height, 0), printFace(surfaces, back, width, height, 0)];
  prints[0].mesh.position.z = depth / 2 + LIFT;
  prints[1].mesh.position.z = -depth / 2 - LIFT;
  prints[1].mesh.rotation.y = Math.PI;
  if (tab) {
    for (const side of [1, -1]) {
      const print = printFace(surfaces, tab, TAB_MM.width / 1000, TAB_MM.height / 1000, 0);
      print.mesh.position.set(TAB.x, TAB.y, side * (TAB.half + LIFT));
      print.mesh.rotation.y = side === 1 ? 0 : Math.PI;
      prints.push(print);
    }
  }
  for (const { mesh } of prints) frame.add(mesh);

  const track = new Track(1.15, 0.95);
  const over = spring(0);
  let side = spec.shows;
  const hold = new Hold(world, spec.view, { distance: spec.distance, width, height });
  const held = hold.pose;
  const loose = new Vector3();
  const up = Y.clone().applyQuaternion(rest.turn);
  const out = Z.clone().applyQuaternion(rest.turn);
  const turn = new Quaternion();
  const flip = (): void => {
    side = side === "front" ? "back" : "front";
  };

  const put = (t: number, time: number, night: number, calm: boolean): void => {
    const lift = part(t, 0, 0.4);
    const travel = part(t, 0.26, 1);
    loose.copy(rest.at).addScaledVector(up, spec.free.up * lift).addScaledVector(out, spec.free.out * lift);
    frame.quaternion.slerpQuaternions(rest.turn, held.turn, part(t, 0.3, 0.95));

    if (spec.tug) {
      const { angle, pin } = spec.tug;
      const swing = angle * part(t, 0, 0.2) * (1 - part(t, 0.24, 0.6));
      frame.quaternion.multiply(turn.setFromAxisAngle(X, -swing));
      loose.addScaledVector(up, pin * (1 - Math.cos(swing))).addScaledVector(out, pin * Math.sin(swing));
    } else {
      // The top of a card trails a little when it leaves the slot.
      frame.quaternion.multiply(turn.setFromAxisAngle(X, 0.2 * Math.sin(Math.PI * part(t, 0.15, 1))));
    }
    frame.quaternion.multiply(turn.setFromAxisAngle(Y, Math.PI * over.x * part(t, 0.2, 0.5)));

    frame.position.lerpVectors(loose, held.at, travel);
    if (!calm) frame.position.y += Math.sin(time * 1.7) * 0.0016 * travel;

    surfaces.loosen(node, Math.min(1, frame.position.distanceTo(rest.at) / AWAY));
    const print = part(t, 0.02, 0.3);
    const glow = printGlow(night) * travel;
    const shade = MathUtils.lerp(1, printShade(night, held.at.z), lift);
    for (const p of prints) showPrint(p, print, glow, shade);
  };

  return {
    use: () => {
      if (track.out) flip();
      else {
        side = spec.shows;
        track.send(true);
      }
    },
    act: (action) => {
      if (action === "turn") flip();
    },
    close: () => {
      track.send(false);
      side = "front";
    },
    update: ({ dt, time, night, calm }) => {
      stepSpring(over, side === "back" && (calm || track.at > 0.3 || !track.out) ? 1 : 0, dt, 90, 15, calm);
      hold.follow(track, dt, calm);
      if (track.step(dt, calm)) put(track.at, time, night, calm);
    },
    dispose: () => {
      parent.attach(node);
      prints.forEach(dropPrint);
      frame.removeFromParent();
    },
  };
}
