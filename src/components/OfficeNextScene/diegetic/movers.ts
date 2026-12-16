import { useLayoutEffect, useMemo } from "react";
import { Box3, Euler, Matrix4, Mesh, Quaternion, Vector3, type Object3D } from "three";

/**
 * Finds the DYN_* mover nodes of office.glb (design/office/v2/RUNTIME_CONTRACT.md) and the pose
 * the diegetic layer draws its own meshes at.
 *
 * The placeholder GLB has no DYN_* nodes, so each mover also lists the Blender object names that
 * build_office.py gives the same prop. When neither exists, the pose comes from
 * design/office/v2/layout.py, converted from Blender (x, y, z) to three.js (x, z, -y).
 *
 * Every pose uses the build_office.py local frame: local +X is the printed face (the room side;
 * for binders the spine), local +Y is up, and the node origin sits on the prop.
 */

export type MoverName =
  | "DYN_screen"
  | "DYN_badge"
  | "DYN_lanyard"
  | `DYN_engcard_${"assessment" | "fixed" | "embedded"}`
  | `DYN_binder_${"agi" | "portico"}`
  | `DYN_pincard_${"luke" | "anthony" | "cathy"}`;

type Fallback = {
  zone: string;
  position: readonly [number, number, number];
  /** Euler angles in radians, XYZ order. */
  rotation?: readonly [number, number, number];
  size: readonly [number, number, number];
};

const DEG = Math.PI / 180;
const DESK_TOP = 0.73;

const FALLBACKS: Record<MoverName, Fallback> = {
  DYN_screen: { zone: "apps", position: [0.188, 1.014, -1.44], size: [0.0005, 0.336, 0.598] },
  DYN_badge: { zone: "contact", position: [0.028, 1.34, -2.595], size: [0.004, 0.13, 0.086] },
  DYN_lanyard: { zone: "contact", position: [0.03, 1.6, -2.595], size: [0.004, 0.4, 0.024] },
  DYN_engcard_assessment: engCard(-0.108, 0.006),
  DYN_engcard_fixed: engCard(0, 0),
  DYN_engcard_embedded: engCard(0.108, -0.006),
  DYN_binder_agi: binder(0, -2),
  DYN_binder_portico: binder(0.062, 3),
  DYN_pincard_luke: pinCard(-0.19, 0.012, -2),
  DYN_pincard_anthony: pinCard(0, -0.004, 1.5),
  DYN_pincard_cathy: pinCard(0.19, -0.014, -1),
};

function engCard(dy: number, dx: number): Fallback {
  return {
    zone: "clients",
    position: [0.25 + dx, DESK_TOP + 0.012 + 0.0675 + 0.0675, -(0.78 + dy)],
    rotation: [0, 0, 6 * DEG],
    size: [0.004, 0.135, 0.1],
  };
}

function binder(dz: number, rotDeg: number): Fallback {
  return {
    zone: "clients",
    position: [0.3, DESK_TOP + dz + 0.029, -0.42],
    rotation: [0, rotDeg * DEG, 0],
    size: [0.27, 0.058, 0.32],
  };
}

function pinCard(dy: number, dz: number, rotDeg: number): Fallback {
  return {
    zone: "clients",
    position: [0.035, 1.125 + dz - 0.02, -(0.56 + dy)],
    rotation: [rotDeg * DEG, 0, 0],
    size: [0.002, 0.108, 0.162],
  };
}

/** Names build_office.py gives the same props in the placeholder GLB. */
const LEGACY_NAMES: Record<MoverName, readonly string[]> = {
  DYN_screen: ["Display_Screen"],
  DYN_badge: ["Badge"],
  DYN_lanyard: ["Lanyard_Strap1", "Lanyard_Strap-1"],
  DYN_engcard_assessment: ["EngCard_assessment"],
  DYN_engcard_fixed: ["EngCard_fixed"],
  DYN_engcard_embedded: ["EngCard_embedded"],
  DYN_binder_agi: ["Binder_agi"],
  DYN_binder_portico: ["Binder_portico"],
  DYN_pincard_luke: ["PinCard_luke"],
  DYN_pincard_anthony: ["PinCard_anthony"],
  DYN_pincard_cathy: ["PinCard_cathy"],
};

export type MoverPose = {
  /** Object the layer's meshes are portalled into, so picking and parallax still apply. */
  parent: Object3D;
  /** Pose of the mover in `parent`'s frame. */
  position: Vector3;
  quaternion: Quaternion;
  scale: Vector3;
  /** Bounding box of the mover in its own frame. */
  center: Vector3;
  size: Vector3;
  /** Original nodes, hidden while the layer draws the mover. */
  nodes: Object3D[];
};

function findByName(scene: Object3D, names: readonly string[]): Object3D[] {
  const found: Object3D[] = [];
  scene.traverse((o) => {
    if (names.includes(o.name)) found.push(o);
  });
  return found;
}

function zoneNode(scene: Object3D, zone: string): Object3D {
  return scene.getObjectByName(`ZONE_${zone}`) ?? scene;
}

/** Bounds of `node`'s meshes in `node`'s own frame. */
function localBounds(node: Object3D): Box3 {
  const inverse = node.matrixWorld.clone().invert();
  const box = new Box3();
  const part = new Box3();
  const m = new Matrix4();
  node.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    if (!bb) return;
    part.copy(bb).applyMatrix4(m.multiplyMatrices(inverse, o.matrixWorld));
    box.union(part);
  });
  return box;
}

export function resolveMover(scene: Object3D, name: MoverName): MoverPose {
  scene.updateWorldMatrix(true, true);
  const nodes = findByName(scene, [name]);
  if (nodes.length === 0) nodes.push(...findByName(scene, LEGACY_NAMES[name]));
  const first = nodes[0];
  if (first?.parent) {
    const bounds = localBounds(first);
    return {
      parent: first.parent,
      position: first.position.clone(),
      quaternion: first.quaternion.clone(),
      scale: first.scale.clone(),
      center: bounds.getCenter(new Vector3()),
      size: bounds.getSize(new Vector3()),
      nodes,
    };
  }
  const fb = FALLBACKS[name];
  const parent = zoneNode(scene, fb.zone);
  // Layout poses are in the scene's frame; re-express them in the zone node's frame.
  const sceneLocal = new Matrix4().compose(
    new Vector3(...fb.position),
    new Quaternion().setFromEuler(new Euler(...(fb.rotation ?? [0, 0, 0]))),
    new Vector3(1, 1, 1),
  );
  const local = parent.matrixWorld
    .clone()
    .invert()
    .multiply(scene.matrixWorld)
    .multiply(sceneLocal);
  const position = new Vector3();
  const quaternion = new Quaternion();
  const scale = new Vector3();
  local.decompose(position, quaternion, scale);
  return {
    parent,
    position,
    quaternion,
    scale,
    center: new Vector3(),
    size: new Vector3(...fb.size),
    nodes: [],
  };
}

/** Resolves a mover and hides its original nodes while the caller is mounted. */
export function useMover(scene: Object3D, name: MoverName): MoverPose {
  const pose = useMemo(() => resolveMover(scene, name), [scene, name]);
  useLayoutEffect(() => {
    const before = pose.nodes.map((n) => n.visible);
    for (const n of pose.nodes) n.visible = false;
    return () => {
      pose.nodes.forEach((n, i) => {
        n.visible = before[i] ?? true;
      });
    };
  }, [pose]);
  return pose;
}

/** Scene-frame position of the lanyard hook: Lanyard_Hook, the top of the lanyard, or layout.py. */
export function resolveHook(scene: Object3D, badge: MoverPose): Vector3 {
  scene.updateWorldMatrix(true, true);
  const toScene = scene.matrixWorld.clone().invert();
  const hook = scene.getObjectByName("Lanyard_Hook");
  if (hook) {
    const box = new Box3().setFromObject(hook).applyMatrix4(toScene);
    const c = box.getCenter(new Vector3());
    return new Vector3(box.max.x, c.y, c.z);
  }
  const lanyard = findByName(scene, ["DYN_lanyard", ...LEGACY_NAMES.DYN_lanyard]);
  if (lanyard.length) {
    const box = new Box3();
    for (const n of lanyard) box.expandByObject(n);
    box.applyMatrix4(toScene);
    const c = box.getCenter(new Vector3());
    return new Vector3(c.x, box.max.y, c.z);
  }
  const badgeScene = badge.position.clone().applyMatrix4(badge.parent.matrixWorld).applyMatrix4(toScene);
  return badgeScene.add(new Vector3(0, 0.46, 0));
}
