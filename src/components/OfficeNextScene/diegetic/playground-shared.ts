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

export type HitName = "HIT_dj" | "HIT_headphones" | "HIT_betrayal";

/** Box in metres centred on the bake empty, in the empty's local axes. */
type HitFallback = { center: Vec3; size: Vec3 };

/** Design/office/v2/layout.py + props.py bounds. */
const HIT_FALLBACK: Record<HitName, HitFallback> = {
  HIT_dj: { center: [1.87, 0.521, -0.21], size: [0.36, 0.2035, 0.0424] },
  // Headphone stand foot and headphones: HEADPHONES row at x 1.48, z -0.19, shelf 0.50 to top 0.76.
  HIT_headphones: { center: [1.48, 0.63, -0.19], size: [0.13, 0.26, 0.13] },
  HIT_betrayal: { center: [1.7, 0.143, -0.21], size: [0.304, 0.304, 0.076] },
};
/** Extra room around a hit box so the invisible target sits just outside the baked art and is easier to hit. */
const HIT_PAD = 0.03;

/** Visual bounds of the props (props.py fit sizes on layout.py positions), padded 1 cm for the glow. */
export const DJ_GLOW_BOX: { center: Vec3; size: Vec3 } = {
  center: [1.87, 0.521, -0.21],
  size: [0.385, 0.078, 0.228],
};
export const HEADPHONES_GLOW_BOX: { center: Vec3; size: Vec3 } = {
  center: [1.48, 0.63, -0.19],
  size: [0.152, 0.285, 0.152],
};
export const BETRAYAL_GLOW_BOX: { center: Vec3; size: Vec3 } = {
  center: [1.7, 0.143, -0.21],
  size: [0.345, 0.095, 0.345],
};

/** Die click target around DYN_die's rest pose on the credenza shelf (the die is only ~2.8 cm wide). */
export const DIE_HIT_BOX: { center: Vec3; size: Vec3 } = {
  center: [1.12, 0.14, -0.26],
  size: [0.085, 0.075, 0.085],
};

/** Room inner bounds in the GLB's three.js frame: X 0..2.49, Y 0..2.70, Z -2.92..0. */
export const BALL_ROOM = { minX: 0, maxX: 2.49, minZ: -2.92, maxZ: 0 };
/** Desk and credenza as solid boxes for the ball to bounce off: min/max in metres. */
export const BALL_OBSTACLES: readonly { min: Vec3; max: Vec3 }[] = [
  { min: [0.012, 0, -2.66], max: [0.78, 0.73, -0.18] },
  { min: [0.9, 0, -0.4], max: [2.08, 0.5, -0.012] },
];

/**
 * Pose of a bake hit empty (HIT_dj, HIT_headphones, HIT_betrayal) in the GLB root frame, or the
 * layout.py fallback box while the empty is not in the GLB. `size` is in the box's local axes, metres.
 */
export function resolveHitBox(scene: Object3D, name: HitName): HitBox {
  const fb = HIT_FALLBACK[name];
  const pad = (s: Vec3): Vec3 => [s[0] + HIT_PAD, s[1] + HIT_PAD, s[2] + HIT_PAD];
  const empty = scene.getObjectByName(name);
  if (!empty) {
    return {
      position: new Vector3(...fb.center),
      quaternion: new Quaternion(),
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
