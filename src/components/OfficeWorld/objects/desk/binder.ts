import { BufferGeometry, Group, Mesh, Quaternion, Vector3, type Object3D } from "three";
import { spring, stepSpring } from "@site/src/components/OfficeScene/diegetic/spring";
import type { WorldContext } from "../../scene/feature";
import type { Reaction } from "../types";
import type { Faces } from "./card-art";
import { COVER_MM, PAGE_MM } from "./binder-art";
import { Hold, Track, dropPrint, mover, part, printFace, printGlow, printShade, showPrint, type Pose, type View } from "./held";

/**
 * A binder stands on the desk with its spine to the room (+X), its cover to the middle of the desk (-Z) and its
 * pages inside. Metres, as modelled in design/office/v2/build_office.py.
 */
const SIZE = { deep: 0.27, tall: 0.32, thick: 0.036, cover: 0.004 } as const;
const PAGE = { middle: -0.006, face: -0.012 } as const;
/** How far it slides before it can turn without touching its neighbour. */
const SLIDE = 0.285;
/** The open cover stops a little before flat, so the two halves lean toward the reader. */
const OPEN = Math.PI * 0.95;
const LIFT = 0.0003;
const AWAY = 0.05;

const Y = new Vector3(0, 1, 0);
/** Turns the binder's own axes to the ones of a held thing: its cover forward and its spine to the left. */
const COVER_FORWARD = new Quaternion().setFromAxisAngle(Y, Math.PI - (Math.PI - OPEN) / 2);
const HINGE = new Vector3(SIZE.deep / 2, 0, 0);

/** The front cover comes out of the shell of both covers as a mesh of its own, so that it can swing. */
function splitCover(shell: Mesh): BufferGeometry {
  const whole = shell.geometry;
  const at = whole.getAttribute("position");
  const index = Array.from(whole.index?.array ?? []);
  // The two covers are 28 mm apart, on both sides of the middle.
  const isFront = (vertex: number): boolean => at.getZ(vertex) < 0;
  const front = new BufferGeometry();
  const rest = new BufferGeometry();
  for (const name of Object.keys(whole.attributes)) {
    front.setAttribute(name, whole.getAttribute(name));
    rest.setAttribute(name, whole.getAttribute(name));
  }
  const [a, b]: [number[], number[]] = [[], []];
  for (let i = 0; i < index.length; i += 3) (isFront(index[i]) ? a : b).push(...index.slice(i, i + 3));
  front.setIndex(a);
  rest.setIndex(b);
  shell.geometry = rest;
  return front;
}

type BinderSpec = { name: string; pages: Faces; view: View };

/** A binder that slides out of its stand, turns its cover to the drone and opens. */
export function makeBinder(world: WorldContext, { name, pages, view }: BinderSpec): Reaction {
  const { surfaces, room } = world;
  const node = mover(room, name);
  const parent = node.parent as Object3D;
  const shell = node.children.find((o): o is Mesh => o instanceof Mesh && /BinderCover/.test((o.material as { name: string }).name));
  if (!shell) throw new Error(`${name} has no cover`);

  const rest: Pose = { at: node.getWorldPosition(new Vector3()), turn: new Quaternion() };
  const frame = new Group();
  // Its body, for the light on it: the cover and the pages hang here.
  frame.name = `${name} out`;
  frame.position.copy(rest.at);
  room.add(frame);

  const whole = shell.geometry;
  const cover = new Mesh(splitCover(shell), shell.material);
  cover.castShadow = cover.receiveShadow = true;
  frame.attach(node);
  const hinge = new Group();
  hinge.position.set(SIZE.deep / 2, 0, -SIZE.thick / 2 + SIZE.cover / 2);
  frame.add(hinge);
  node.add(cover);
  frame.updateWorldMatrix(true, true);
  hinge.attach(cover);

  const inside = printFace(surfaces, pages.front, COVER_MM.width / 1000, COVER_MM.height / 1000, 0);
  inside.mesh.position.set(-SIZE.deep / 2, 0, SIZE.cover / 2 + LIFT);
  hinge.add(inside.mesh);
  const page = printFace(surfaces, pages.back, PAGE_MM.width / 1000, PAGE_MM.height / 1000, 0);
  page.mesh.position.set(PAGE.middle, 0, PAGE.face - LIFT);
  page.mesh.rotation.y = Math.PI;
  frame.add(page.mesh);

  const track = new Track(1.45, 1.15);
  const swing = spring(0);
  // Open it is two covers wide around the spine. So high, the headlight goes under it.
  const hold = new Hold(world, view, { distance: 0.6, width: SIZE.deep * 2, height: SIZE.tall, raised: 0.34 });
  const heldTurn = new Quaternion();
  const out = new Vector3();
  const spine = new Vector3();

  const put = (t: number, time: number, night: number, calm: boolean): void => {
    const slide = part(t, 0, 0.44);
    const travel = part(t, 0.3, 0.95);
    heldTurn.copy(hold.pose.turn).multiply(COVER_FORWARD);
    frame.quaternion.slerpQuaternions(rest.turn, heldTurn, part(t, 0.34, 0.95));
    // Closed, its middle is at the held place; open, its spine is.
    spine.copy(HINGE).applyQuaternion(heldTurn).multiplyScalar(-swing.x).add(hold.pose.at);
    out.copy(rest.at);
    out.x += SLIDE * slide;
    frame.position.lerpVectors(out, spine, travel);
    if (!calm) frame.position.y += Math.sin(time * 1.5) * 0.002 * travel;
    hinge.rotation.y = -OPEN * swing.x;

    const away = Math.min(1, frame.position.distanceTo(rest.at) / AWAY);
    surfaces.loosen(frame, away);
    const glow = printGlow(night) * travel;
    const print = t > 0 ? 1 : 0;
    const shade = printShade(night, hold.pose.at.z);
    showPrint(inside, print, glow, shade);
    showPrint(page, print, glow, shade);
  };

  return {
    use: () => track.send(true),
    close: () => track.send(false),
    update: ({ dt, time, night, calm }) => {
      // It opens when it is nearly there, and shuts before it goes back in.
      const open = track.out && track.at > 0.72;
      stepSpring(swing, open ? 1 : 0, dt, open ? 46 : 150, open ? 11 : 24, calm);
      const shutting = !track.out && swing.x > 0.35;
      hold.follow(track, dt, calm);
      if (track.step(shutting ? 0 : dt, calm)) put(track.at, time, night, calm);
    },
    dispose: () => {
      shell.geometry.dispose();
      shell.geometry = whole;
      cover.removeFromParent();
      cover.geometry.dispose();
      parent.attach(node);
      dropPrint(inside);
      dropPrint(page);
      frame.removeFromParent();
    },
  };
}
