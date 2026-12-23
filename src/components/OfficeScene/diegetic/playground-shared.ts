import { Matrix4, Mesh, Quaternion, Vector3, type Object3D } from "three";

/** In-scene triggers the DOM action list calls; each 3D component registers its own handler. */
export type PlaygroundActions = {
  kick: (() => void) | null;
  powerUp: (() => void) | null;
};

export type Vec3 = [number, number, number];

export type HitBox = {
  position: Vector3;
  quaternion: Quaternion;
  scale: Vector3;
  size: Vec3;
};

export type HauntRoll = {
  /** Die face rolled, 1-6. */
  value: number;
  /** Index into HAUNTS. */
  haunt: number;
  nonce: number;
  landed: boolean;
};

export type HitName =
  | "HIT_dj"
  | "HIT_betrayal"
  | "HIT_tsuro"
  | "HIT_exit_cabin"
  | "HIT_exit_pharaoh"
  | "HIT_exit_advent"
  | "HIT_pi";

/** Box in metres centred on the bake empty, in the empty's local axes. */
type HitFallback = { center: Vec3; size: Vec3; shelfUp?: boolean; yawDeg?: number; pad?: number | Vec3 };

/** Design/office/v2/layout.py + props.py bounds. */
const HIT_FALLBACK: Record<HitName, HitFallback> = {
  HIT_dj: { center: [1.81, 0.527, -0.205], size: [0.46, 0.26, 0.054], shelfUp: true },
  // Upright board games, each turned by its own yaw: local +X width, +Y out of the front, +Z up. Tight padding avoids neighbor bleed.
  // HIT_exit_advent stands like a book, spine out: its +X is the thickness.
  HIT_betrayal: { center: [1.66, 0.257, -0.28], size: [0.304, 0.076, 0.304], shelfUp: true, yawDeg: -30, pad: [0.008, 0.02, 0.015] },
  HIT_tsuro: { center: [1.84, 0.215, -0.28], size: [0.22, 0.05, 0.22], shelfUp: true, yawDeg: -40, pad: [0.008, 0.02, 0.015] },
  HIT_exit_cabin: { center: [1.19, 0.195, -0.22], size: [0.13, 0.042, 0.18], shelfUp: true, yawDeg: -28, pad: [0.008, 0.02, 0.015] },
  HIT_exit_pharaoh: { center: [1.03, 0.195, -0.22], size: [0.13, 0.042, 0.18], shelfUp: true, yawDeg: -26, pad: [0.008, 0.02, 0.015] },
  HIT_exit_advent: { center: [1.34, 0.225, -0.25], size: [0.036, 0.176, 0.24], shelfUp: true, yawDeg: -22, pad: [0.008, 0.02, 0.015] },
  HIT_pi: { center: [1.21, 0.594, -0.20], size: [0.141, 0.119, 0.078], shelfUp: true },
};
/** Extra room around a hit box so the invisible target sits just outside the baked art and is easier to hit. */
const HIT_PAD = 0.03;
/** Same rotation as the shelf hit empties: local +Z points up in the room (+Y in three.js). */
const SHELF_UP = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

/** Die click target around DYN_die's rest pose in the left credenza cubby, in front of the Tsuro box. */
export const DIE_HIT_BOX: { center: Vec3; size: Vec3 } = {
  center: [1.85, 0.14, -0.35],
  size: [0.085, 0.075, 0.085],
};

/** Room inner bounds in the GLB's three.js frame: X 0..2.49, Y 0..2.70, Z -2.92..0. */
export const BALL_ROOM = { minX: 0, maxX: 2.49, minZ: -2.92, maxZ: 0 };
/**
 * Desk parts and the credenza as boxes for the ball to bounce off: min/max in metres.
 * The desk is top slab, two end panels and the oak apron panel, so the ball can roll underneath.
 */
export const BALL_OBSTACLES: readonly { min: Vec3; max: Vec3 }[] = [
  { min: [0.012, 0.685, -2.66], max: [0.78, 0.73, -0.18] }, // Desk top
  { min: [0.012, 0, -0.24], max: [0.78, 0.685, -0.18] }, // Desk_PanelL
  { min: [0.012, 0, -2.66], max: [0.78, 0.685, -2.6] }, // Desk_PanelR
  { min: [0.44, 0.5, -2.6], max: [0.465, 0.685, -0.24] }, // Desk_Modesty
  { min: [0.9, 0, -0.4], max: [2.08, 0.5, -0.012] }, // Credenza
];

/**
 * Pose of a bake hit empty (HIT_dj, HIT_betrayal, board-game and Pi hits) in the
 * GLB root frame, or the fallback box while the empty is not in the GLB. `size` is in the box's
 * local axes, metres.
 */
export function resolveHitBox(scene: Object3D, name: HitName): HitBox {
  const fb = HIT_FALLBACK[name];
  const extra = fb.pad ?? HIT_PAD;
  const e: Vec3 = typeof extra === "number" ? [extra, extra, extra] : extra;
  const pad = (s: Vec3): Vec3 => [s[0] + e[0], s[1] + e[1], s[2] + e[2]];
  const empty = scene.getObjectByName(name);
  if (!empty) {
    const q = fb.shelfUp ? SHELF_UP.clone() : new Quaternion();
    if (fb.yawDeg) {
      q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (fb.yawDeg * Math.PI) / 180));
    }
    return {
      position: new Vector3(...fb.center),
      quaternion: q,
      scale: new Vector3(1, 1, 1),
      size: pad(fb.size),
    };
  }
  scene.updateWorldMatrix(true, true);
  const relative = scene.matrixWorld.clone().invert().multiply(empty.matrixWorld);
  const position = new Vector3();
  const quaternion = new Quaternion();
  const scale = new Vector3();
  relative.decompose(position, quaternion, scale);
  const raw = empty.userData?.size as unknown;
  const size: Vec3 =
    Array.isArray(raw) && raw.length === 3 && raw.every((v) => typeof v === "number" && v > 0)
      ? [raw[0], raw[1], raw[2]]
      : [...fb.size];
  return { position, quaternion, scale, size: pad(size) };
}

/** A pointer that moved further than this between down and up was a drag, not a click. */
export const CLICK_SLOP_PX = 6;

/** Placeholder raycast for decorative meshes that must never catch a pointer click. */
export const RAYCAST_NONE = (): null => null;

/** The default mesh raycast, so a hit mesh outside its zone can pass clicks through to the baked zone meshes. */
export const MESH_RAYCAST = Mesh.prototype.raycast;
