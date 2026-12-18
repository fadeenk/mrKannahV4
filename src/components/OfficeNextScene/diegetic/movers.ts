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
 * Every pose uses one local frame: local +X is the printed face (the room side; for binders the
 * spine), local +Y is up (for binders the cover), and the scale is 1, so sizes are in metres.
 * Baked movers have identity rotations, quantization scales and the origin at the bounds centre,
 * so the frame of a tilted or crooked card is read from its printed mesh instead.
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
  DYN_screen: { zone: "apps", position: [0.198, 1.018, -1.46], size: [0.0005, 0.336, 0.598] },
  DYN_badge: { zone: "contact", position: [0.032, 0.995, -2.46], size: [0.004, 0.13, 0.086] },
  DYN_lanyard: { zone: "contact", position: [0.036, 1.255, -2.46], size: [0.0016, 0.34, 0.021] },
  DYN_engcard_assessment: engCard(-0.108, 0.006),
  DYN_engcard_fixed: engCard(0, 0),
  DYN_engcard_embedded: engCard(0.108, -0.006),
  DYN_binder_agi: binder(0.354),
  DYN_binder_portico: binder(0.31),
  DYN_pincard_luke: pinCard(-0.2, 0.004, -1.5),
  DYN_pincard_anthony: pinCard(0, -0.002, 0.8),
  DYN_pincard_cathy: pinCard(0.2, -0.005, -1),
};

function engCard(dy: number, dx: number): Fallback {
  return {
    zone: "clients",
    position: [0.28 + dx, DESK_TOP + 0.012 + 0.0675 + 0.0675, -(0.72 + dy)],
    rotation: [0, 0, 6 * DEG],
    size: [0.004, 0.135, 0.1],
  };
}

function binder(by: number): Fallback {
  return {
    zone: "clients",
    position: [0.33, DESK_TOP + 0.16, -by],
    rotation: [-Math.PI / 2, 0, 0],
    size: [0.27, 0.036, 0.32],
  };
}

function pinCard(dy: number, dz: number, rotDeg: number): Fallback {
  return {
    zone: "clients",
    position: [0.03, 1.195 + dz, -(0.61 + dy)],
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
  /** Meshes of the mover besides its printed part (the badge clip, pin heads, the card tab). */
  extras: Mesh[];
};

/** Movers whose extras stay in the room while the layer draws the printed part. */
const KEEP_EXTRAS: readonly MoverName[] = ["DYN_pincard_luke", "DYN_pincard_anthony", "DYN_pincard_cathy"];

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

function meshesOf(node: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  node.traverse((o) => {
    if (o instanceof Mesh) meshes.push(o);
  });
  return meshes;
}

/** The printed part: the first mesh with an image on it. */
function printedMesh(meshes: readonly Mesh[]): Mesh | undefined {
  const textured = meshes.find((m) => {
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    return Boolean(mat && ("map" in mat && mat.map || "emissiveMap" in mat && mat.emissiveMap));
  });
  return textured ?? meshes[0];
}

/** Eigenvectors of a symmetric 3x3 matrix (Jacobi rotations), as columns sorted by eigenvalue, largest first. */
function eigenvectors(a: number[][]): Vector3[] {
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const m = a.map((row) => [...row]);
  for (let sweep = 0; sweep < 24; sweep++) {
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ] as const) {
      if (Math.abs(m[p][q]) < 1e-14) continue;
      const theta = (m[q][q] - m[p][p]) / (2 * m[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      for (let k = 0; k < 3; k++) {
        const mkp = m[k][p];
        const mkq = m[k][q];
        m[k][p] = c * mkp - s * mkq;
        m[k][q] = s * mkp + c * mkq;
      }
      for (let k = 0; k < 3; k++) {
        const mpk = m[p][k];
        const mqk = m[q][k];
        m[p][k] = c * mpk - s * mqk;
        m[q][k] = s * mpk + c * mqk;
      }
      for (let k = 0; k < 3; k++) {
        const vkp = v[k][p];
        const vkq = v[k][q];
        v[k][p] = c * vkp - s * vkq;
        v[k][q] = s * vkp + c * vkq;
      }
    }
  }
  return [0, 1, 2]
    .sort((i, j) => m[j][j] - m[i][i])
    .map((i) => new Vector3(v[0][i], v[1][i], v[2][i]).normalize());
}

function convexHullXZ(points: readonly Vector3[]): Array<[number, number]> {
  const raw: Array<[number, number]> = [];
  for (const p of points) {
    const x = Math.round(p.x * 1e5) / 1e5;
    const z = Math.round(p.z * 1e5) / 1e5;
    if (!raw.some((q) => q[0] === x && q[1] === z)) raw.push([x, z]);
  }
  raw.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Array<[number, number]> = [];
  for (const p of raw) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Array<[number, number]> = [];
  for (let i = raw.length - 1; i >= 0; i--) {
    const p = raw[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/**
 * Long axis of the minimum-area rectangle around the points in the XZ plane. Vertex-density
 * covariance skews the axes of bevelled meshes (binders), so test each hull edge direction instead.
 */
function flatAxis(points: readonly Vector3[], toward: Vector3): Vector3 {
  const hull = convexHullXZ(points);
  let best: { area: number; c: number; s: number } | null = null;
  const edges = hull.length >= 2 ? hull.map((p, i) => [hull[(i + 1) % hull.length], p] as const) : [];
  for (const [a, b] of edges) {
    let dx = b[0] - a[0];
    let dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1e-9) continue;
    let c = dx / len;
    let s = dz / len;
    if (c < 0) {
      c = -c;
      s = -s;
    }
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const p of points) {
      const u = p.x * c + p.z * s;
      const v = -p.x * s + p.z * c;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const area = (maxU - minU) * (maxV - minV);
    const tie = best ? Math.abs(best.area) * 1e-4 : 0;
    if (!best || area < best.area - tie || (Math.abs(area - best.area) <= tie && c > best.c + 1e-9)) {
      best = { area, c, s };
    }
  }
  if (!best) {
    const fallback = new Vector3(1, 0, 0);
    return toward.x < 0 ? fallback.negate() : fallback;
  }
  return new Vector3(best.c, 0, best.s);
}

/** Vertices of `mesh` in `parent`'s frame. */
function pointsIn(mesh: Mesh, parent: Object3D): Vector3[] {
  const toParent = parent.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  const pos = mesh.geometry.getAttribute("position");
  const points: Vector3[] = [];
  for (let i = 0; i < pos.count; i++) points.push(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(toParent));
  return points;
}

/**
 * Pose of a baked mover in its parent's frame, in the layer's local frame: the thinnest axis of
 * the printed mesh becomes the face axis, the axis nearest the node's own second axis the other.
 */
function bakedPose(node: Object3D, printed: Mesh, thin: "x" | "y"): Omit<MoverPose, "parent" | "nodes" | "extras"> {
  const parent = node.parent ?? node;
  const points = pointsIn(printed, parent);
  const mean = points.reduce((acc, p) => acc.add(p), new Vector3()).divideScalar(points.length);
  const cov = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const p of points) {
    const d = [p.x - mean.x, p.y - mean.y, p.z - mean.z];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i][j] += d[i] * d[j];
  }
  const [major, middle, minor] = eigenvectors(cov);
  const nodeX = new Vector3(1, 0, 0).applyQuaternion(node.quaternion);
  const nodeY = new Vector3(0, 1, 0).applyQuaternion(node.quaternion);
  const faceAxis = thin === "x" ? nodeX : nodeY;
  const otherAxis = thin === "x" ? nodeY : nodeX;
  const normal = minor.clone().multiplyScalar(Math.sign(minor.dot(faceAxis)) || 1);
  let ex: Vector3;
  let ey: Vector3;
  let ez: Vector3;
  if (thin === "y") {
    if (Math.abs(minor.y) > 0.7) {
      // Flat binder resting on the desk: cover normal +Y, spine +X.
      ex = flatAxis(points, otherAxis);
      ey = normal;
      ex.addScaledVector(ey, -ex.dot(ey));
      if (ex.lengthSq() < 1e-12) ex.set(1, 0, 0);
      else ex.normalize();
      ez = new Vector3().crossVectors(ex, ey).normalize();
      ey = new Vector3().crossVectors(ez, ex).normalize();
    } else {
      // Standing upright in the bookend: spine still faces +X, cover normal faces -Z (toward desk centre),
      // so ez = ex x ey points +Y (up) and the binder keeps its native (0.27, 0.036, 0.32) local frame.
      const negZ = new Vector3(0, 0, -1);
      ey = minor.clone().multiplyScalar(Math.sign(minor.dot(negZ)) || 1);
      ex = new Vector3(1, 0, 0);
      ex.addScaledVector(ey, -ex.dot(ey));
      if (ex.lengthSq() < 1e-12) ex.set(1, 0, 0);
      else ex.normalize();
      ez = new Vector3().crossVectors(ex, ey).normalize();
      ey = new Vector3().crossVectors(ez, ex).normalize();
    }
  } else {
    const second = Math.abs(major.dot(otherAxis)) >= Math.abs(middle.dot(otherAxis)) ? major : middle;
    const along = second.clone().multiplyScalar(Math.sign(second.dot(otherAxis)) || 1);
    ex = normal;
    ey = along;
    ez = new Vector3().crossVectors(ex, ey);
  }
  const quaternion = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(ex, ey, ez));
  const position = node.position.clone();
  const inverse = quaternion.clone().invert();
  const box = new Box3();
  for (const p of points) box.expandByPoint(p.clone().sub(position).applyQuaternion(inverse));
  return {
    position,
    quaternion,
    scale: new Vector3(1, 1, 1),
    center: box.getCenter(new Vector3()),
    size: box.getSize(new Vector3()),
  };
}

export function resolveMover(scene: Object3D, name: MoverName): MoverPose {
  scene.updateWorldMatrix(true, true);
  const nodes = findByName(scene, [name]);
  if (nodes.length === 0) nodes.push(...findByName(scene, LEGACY_NAMES[name]));
  const first = nodes[0];
  if (first?.parent && first.name === name) {
    const meshes = meshesOf(first);
    const printed = printedMesh(meshes);
    if (printed) {
      const extras = meshes.filter((m) => m !== printed);
      const thin = name.startsWith("DYN_binder_") ? "y" : "x";
      return {
        parent: first.parent,
        ...bakedPose(first, printed, thin),
        nodes: KEEP_EXTRAS.includes(name) ? [printed] : nodes,
        extras,
      };
    }
  }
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
      extras: [],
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
    extras: [],
  };
}

/** Resolves a mover and, while `hide` is set, hides its original nodes. */
export function useMover(scene: Object3D, name: MoverName, hide = true): MoverPose {
  const pose = useMemo(() => resolveMover(scene, name), [scene, name]);
  useLayoutEffect(() => {
    if (!hide) return;
    const before = pose.nodes.map((n) => n.visible);
    for (const n of pose.nodes) n.visible = false;
    return () => {
      pose.nodes.forEach((n, i) => {
        n.visible = before[i] ?? true;
      });
    };
  }, [pose, hide]);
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
