import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX } from "react";
import { RoundedBox } from "@react-three/drei";
import { createPortal, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  BallCollider,
  CuboidCollider,
  RigidBody,
  useRopeJoint,
  useSphericalJoint,
  type RapierRigidBody,
} from "@react-three/rapier";
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  DoubleSide,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type MeshBasicMaterial,
  Plane,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  Group,
  type Object3D,
  type Texture,
} from "three";
import type { ActionRegistry } from "./actions";
import {
  BACK,
  FRONT,
  PERSONAL_LINKS,
  WORK_LINKS,
  drawBadgeFaces,
  faceCenter,
  litPrint,
  liveStrapCanvas,
  liveStrapReady,
} from "./badge-face";
import DragHint from "./badge-hint";
import { registerHintTarget } from "./hint-pulse";
import { applyPrintShading } from "./badge-shading";
import { resolveHook, useMover } from "./movers";
import { FACE_GAP, HitArea, setCursor } from "./primitives";
import { spring, stepSpring } from "./spring";

/**
 * The lanyard badge, after Vercel's Ship '24 badge (design/office/RESEARCH.md §4.3): three rope
 * joints and a spherical joint in Rapier, a flat ribbon along a Catmull-Rom curve, and a
 * kinematic card while it is dragged. The rig is authored facing +Z and turned to face the room
 * (+X); the visual card turns a real 180° inside its body to show the QR side.
 */

/** The rig remounts on every camera move, so the "dragged once" flag lives for the page visit. */
let badgeDraggedOnce = false;

export type LanyardBadgeProps = {
  scene: Object3D;
  interactive: boolean;
  /** True while the physics world runs; the band freezes with it. */
  running: boolean;
  flipped: boolean;
  reduced: boolean;
  shareLabel: string;
  actions: ActionRegistry;
  onFlip: () => void;
  nightMix: number;
};

const SEGMENT = {
  type: "dynamic",
  canSleep: true,
  colliders: false,
  angularDamping: 2,
  linearDamping: 2,
} as const;

/** Heavier rope segments keep the joints from stretching under the card (mass ratio near Vercel's). */
const SEGMENT_DENSITY = 60;
const CLIP = 0.012;
/** The placeholder GLB keeps the clip apart from the card; the bake puts it in DYN_badge. */
const CLIP_NODE = "PROP_clip";
/** layout.py badge card: 86 x 130 x 4 mm. */
const CARD_SIZE = { w: 0.086, h: 0.13, d: 0.004 } as const;
/** Interior face of the desk wall in the scene frame (layout.py: the wall plane X = 0). */
const WALL_X = 0.002;
const FACE_ROOM = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
/** build_office.py strap box: 21 mm wide. */
const STRAP_WIDTH = 0.021;
const STRAP_SEGMENTS = 32;

/** Map of the printed card in DYN_badge, already decoded with office.glb. */
function printedMap(nodes: readonly Object3D[]): Texture | null {
  const stack = [...nodes];
  while (stack.length) {
    const o = stack.pop();
    if (!o) continue;
    if (o instanceof Mesh) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const mat of mats) {
        const map = (mat as { map?: Texture | null }).map;
        if (map) return map;
      }
    }
    stack.push(...o.children);
  }
  return null;
}

/** Edge colour of the card body; the face print covers everything inside the rounded corners. */
const CARD_EDGE = "#f1f2f1";

type DragState = { offset: Vector3; plane: Plane; x: number; y: number; moved: boolean };

export default function LanyardBadge({
  scene,
  interactive,
  running,
  flipped,
  reduced,
  shareLabel,
  actions,
  onFlip,
  nightMix,
}: LanyardBadgeProps): JSX.Element {
  const badge = useMover(scene, "DYN_badge");
  useMover(scene, "DYN_lanyard");
  const { gl } = useThree();

  /** The clip rides on the physics card: DYN_badge's own clip mesh, or the placeholder's PROP_clip. */
  const clipParts = useMemo<Object3D[]>(() => {
    if (badge.extras.length) return badge.extras;
    const node = scene.getObjectByName(CLIP_NODE);
    return node ? [node] : [];
  }, [scene, badge]);
  const clipNode = badge.extras.length ? null : (clipParts[0] ?? null);

  const clipMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        name: "badge-clip-steel",
        color: "#e7e7ea",
        metalness: 1,
        roughness: 0.22,
        envMapIntensity: 1,
        side: DoubleSide,
      }),
    [],
  );
  useEffect(() => () => clipMaterial.dispose(), [clipMaterial]);

  const rig = useMemo(() => {
    scene.updateWorldMatrix(true, true);
    const toParent = badge.parent.matrixWorld.clone().invert().multiply(scene.matrixWorld);
    const hook = resolveHook(scene, badge).applyMatrix4(toParent);
    const centre = badge.center.clone().multiply(badge.scale).applyQuaternion(badge.quaternion).add(badge.position);
    // DYN_badge holds the clip as well as the card; layout.py's card size applies when it does.
    const cardOnly = badge.size.y * badge.scale.y < 0.15;
    const w = cardOnly ? badge.size.z * badge.scale.z : CARD_SIZE.w;
    const h = cardOnly ? badge.size.y * badge.scale.y : CARD_SIZE.h;
    const d = cardOnly ? Math.max(badge.size.x * badge.scale.x, 0.003) : CARD_SIZE.d;
    const quaternion = badge.quaternion.clone().multiply(FACE_ROOM);

    // The band ties on at the clip's strap anchor, in the card rig's local frame.
    const anchor = new Vector3(0, h / 2 + CLIP, 0);
    let clip: Object3D | null = null;
    if (clipParts.length) {
      const toParentFromWorld = badge.parent.matrixWorld.clone().invert();
      const box = new Box3();
      for (const part of clipParts) box.expandByObject(part);
      box.applyMatrix4(toParentFromWorld);
      const topCentre = new Vector3((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2);
      anchor.copy(topCentre.sub(centre).applyQuaternion(quaternion.clone().invert()));
      const fromCard = badge.parent.matrixWorld
        .clone()
        .multiply(new Matrix4().compose(centre, quaternion, new Vector3(1, 1, 1)))
        .invert();
      clip = new Group();
      for (const part of clipParts) {
        const copy = part.clone(true);
        copy.visible = true;
        copy.matrixAutoUpdate = false;
        copy.matrix.copy(fromCard.clone().multiply(part.matrixWorld));
        // Hint overlays can be attached to the baked clip meshes; never clone them into the live badge.
        copy.traverse((o) => {
          for (const child of [...o.children]) {
            if (child.userData?.hintOverlay === true) o.remove(child);
          }
        });
        copy.traverse((o) => {
          o.raycast = () => undefined;
          if (o instanceof Mesh) o.material = clipMaterial;
        });
        clip.add(copy);
      }
    }
    // DYN_badge carries the strap's attachment point on the clip in node extras.
    const badgeNode = scene.getObjectByName("DYN_badge");
    const strapAnchor = badgeNode?.userData?.strapAnchor;
    if (Array.isArray(strapAnchor) && strapAnchor.length === 3 && strapAnchor.every((v) => typeof v === "number")) {
      const point = new Vector3(strapAnchor[0], strapAnchor[1], strapAnchor[2])
        .applyQuaternion(badgeNode!.quaternion)
        .add(badgeNode!.position);
      anchor.copy(point.sub(centre).applyQuaternion(quaternion.clone().invert()));
    }
    const segment = Math.max((hook.y - centre.y - anchor.y) / 3, 0.03);
    const hookScene = hook.clone().applyMatrix4(toParent.clone().invert());
    return { hook, quaternion, w, h, d, anchor, clip, segment, wallZ: WALL_X - hookScene.x };
  }, [scene, badge, clipParts, clipMaterial]);

  useLayoutEffect(() => {
    if (!clipNode) return;
    const before = clipNode.visible;
    clipNode.visible = false;
    return () => {
      clipNode.visible = before;
    };
  }, [clipNode]);

  const fixed = useRef<RapierRigidBody>(null);
  const j1 = useRef<RapierRigidBody>(null);
  const j2 = useRef<RapierRigidBody>(null);
  const j3 = useRef<RapierRigidBody>(null);
  const card = useRef<RapierRigidBody>(null);
  const rigGroup = useRef<Group>(null);
  const flipGroup = useRef<Group>(null);
  const badgeTarget = useRef<Group>(null);
  const strapTarget = useRef<Mesh>(null);
  useEffect(() => {
    const badgeNode = badgeTarget.current;
    const strapNode = strapTarget.current;
    const clearBadge = badgeNode ? registerHintTarget("DYN_badge", badgeNode) : undefined;
    const clearStrap = strapNode ? registerHintTarget("DYN_lanyard", strapNode) : undefined;
    return () => {
      clearBadge?.();
      clearStrap?.();
    };
  }, []);

  const seg = rig.segment;
  const top = -seg * 3;
  const anchorX = rig.anchor.x;
  const anchorY = rig.anchor.y;
  const anchorZ = rig.anchor.z;
  const cardY = top - anchorY;
  /** Rest position of the card body: its strap anchor sits at the bottom rope joint. */
  const cardRest = useMemo<[number, number, number]>(
    () => [-anchorX, cardY, -anchorZ],
    [anchorX, cardY, anchorZ],
  );
  useRopeJoint(fixed as React.RefObject<RapierRigidBody>, j1 as React.RefObject<RapierRigidBody>, [[0, 0, 0], [0, 0, 0], seg]);
  useRopeJoint(j1 as React.RefObject<RapierRigidBody>, j2 as React.RefObject<RapierRigidBody>, [[0, 0, 0], [0, 0, 0], seg]);
  useRopeJoint(j2 as React.RefObject<RapierRigidBody>, j3 as React.RefObject<RapierRigidBody>, [[0, 0, 0], [0, 0, 0], seg]);
  useSphericalJoint(j3 as React.RefObject<RapierRigidBody>, card as React.RefObject<RapierRigidBody>, [
    [0, 0, 0],
    [anchorX, anchorY, anchorZ],
  ]);

  const [faces, setFaces] = useState<{ front: Texture; back: Texture } | null>(null);
  const facesRef = useRef<{ front: Texture; back: Texture } | null>(null);
  const frontMat = useRef<MeshBasicMaterial>(null);
  const backMat = useRef<MeshBasicMaterial>(null);
  const restMat = useRef<MeshBasicMaterial>(null);
  const [wanted, setWanted] = useState(false);
  useEffect(() => {
    if (interactive) setWanted(true);
  }, [interactive]);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    drawBadgeFaces(shareLabel)
      .then((t) => {
        if (!live) {
          t.front.dispose();
          t.back.dispose();
          return;
        }
        const old = facesRef.current;
        facesRef.current = t;
        setFaces(t);
        old?.front.dispose();
        old?.back.dispose();
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [wanted, shareLabel]);
  useEffect(
    () => () => {
      facesRef.current?.front.dispose();
      facesRef.current?.back.dispose();
      facesRef.current = null;
    },
    [],
  );

  const restMap = useMemo(() => printedMap(badge.nodes), [badge.nodes]);
  const restFace = useMemo(() => {
    if (!restMap) return null;
    // The GLB map is loaded with flipY = false (glTF UV origin), so flip the plane's V to match.
    const geometry = new PlaneGeometry(rig.w, rig.h);
    const uv = geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    uv.needsUpdate = true;
    return geometry;
  }, [restMap, rig.w, rig.h]);
  useEffect(() => () => restFace?.dispose(), [restFace]);

  useLayoutEffect(() => {
    if (frontMat.current) applyPrintShading(frontMat.current, false);
    if (backMat.current) applyPrintShading(backMat.current, false);
    // The baked map keeps glTF's v = 0 at the top of the card.
    if (restMat.current) applyPrintShading(restMat.current, true);
  }, [faces, restMap]);

  const strap = useMemo(() => {
    const positions = new Float32Array((STRAP_SEGMENTS + 1) * 2 * 3);
    const uvs = new Float32Array((STRAP_SEGMENTS + 1) * 2 * 2);
    const indices: number[] = [];
    for (let i = 0; i <= STRAP_SEGMENTS; i++) {
      const u = i / STRAP_SEGMENTS;
      uvs[(i * 2) * 2] = u;
      uvs[(i * 2) * 2 + 1] = 0;
      uvs[(i * 2 + 1) * 2] = u;
      uvs[(i * 2 + 1) * 2 + 1] = 1;
      if (i < STRAP_SEGMENTS) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    }
    // A straight rest ribbon is on screen from the first frame, before Rapier places the bodies.
    const halfWidth = STRAP_WIDTH / 2;
    for (let i = 0; i <= STRAP_SEGMENTS; i++) {
      const u = i / STRAP_SEGMENTS;
      const y = top * (1 - u);
      const k = i * 6;
      positions[k] = halfWidth;
      positions[k + 1] = y;
      positions[k + 2] = 0;
      positions[k + 3] = -halfWidth;
      positions[k + 4] = y;
      positions[k + 5] = 0;
    }
    const position = new BufferAttribute(positions, 3);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", position);
    geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    const el = liveStrapCanvas();
    const map = new CanvasTexture(el);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    return { geometry, positions, position, map, el };
  }, [top]);
  useEffect(() => {
    let live = true;
    liveStrapReady().then(() => {
      if (live) strap.map.needsUpdate = true;
    });
    return () => {
      live = false;
      strap.geometry.dispose();
      strap.map.dispose();
    };
  }, [strap]);

  const [curve] = useState(() => {
    const c = new CatmullRomCurve3([new Vector3(), new Vector3(), new Vector3(), new Vector3()]);
    c.curveType = "chordal";
    return c;
  });
  const lerped = useRef(new Map<RapierRigidBody, Vector3>());
  const [dragged, setDragged] = useState(false);
  const [hasDragged, setHasDragged] = useState(badgeDraggedOnce);
  const drag = useRef<DragState | null>(null);
  const flip = useRef(spring(0));
  const tmp = useMemo(
    () => ({ hit: new Vector3(), q: new Quaternion(), rigQ: new Quaternion(), dir: new Vector3(), p: new Vector3(), wall: new Vector3() }),
    [],
  );

  useEffect(() => {
    if (!interactive && drag.current) {
      drag.current = null;
      setDragged(false);
    }
  }, [interactive]);

  // When the world stops running, the bodies return to the rest pose of DYN_badge. LanyardStage
  // mounts the badge only in a zone, where it runs, so this is a guard for other callers.
  useEffect(() => {
    if (running) return;
    lerped.current.clear();
    const g = rigGroup.current;
    if (!g) return;
    const bodies: Array<{ body: RapierRigidBody | null; local: readonly [number, number, number] }> = [
      { body: fixed.current, local: [0, 0, 0] },
      { body: j1.current, local: [0, -seg, 0] },
      { body: j2.current, local: [0, -seg * 2, 0] },
      { body: j3.current, local: [0, top, 0] },
      { body: card.current, local: cardRest },
    ];
    if (bodies.some(({ body }) => !body)) return;
    g.updateWorldMatrix(true, false);
    const q = g.getWorldQuaternion(new Quaternion());
    for (const { body, local } of bodies) {
      if (!body) continue;
      const p = new Vector3(local[0], local[1], local[2]).applyMatrix4(g.matrixWorld);
      body.setTranslation({ x: p.x, y: p.y, z: p.z }, false);
      body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, false);
      body.setLinvel({ x: 0, y: 0, z: 0 }, false);
      body.setAngvel({ x: 0, y: 0, z: 0 }, false);
      body.wakeUp();
    }
    lerped.current.clear();
  }, [running, seg, top, anchorX, cardY, anchorZ]);

  useFrame((state, delta) => {
    if (flipGroup.current) {
      flipGroup.current.rotation.y = Math.PI * stepSpring(flip.current, flipped ? 1 : 0, delta, 120, 16, reduced);
    }
    const c = card.current;
    const f = fixed.current;
    if (!c || !f || !j1.current || !j2.current || !j3.current || !rigGroup.current) return;

    const d = drag.current;
    if (dragged && d) {
      state.raycaster.setFromCamera(state.pointer, state.camera);
      if (state.raycaster.ray.intersectPlane(d.plane, tmp.hit)) {
        tmp.hit.sub(d.offset);
        // Keep the card in front of the wall it hangs on.
        tmp.wall.set(0, 0, rig.wallZ + rig.d);
        rigGroup.current.localToWorld(tmp.wall);
        tmp.hit.x = Math.max(tmp.hit.x, tmp.wall.x);
        for (const body of [c, j1.current, j2.current, j3.current, f]) body.wakeUp();
        c.setNextKinematicTranslation(tmp.hit);
      }
    }

    if (running) {
      for (const body of [j1.current, j2.current]) {
        const t = body.translation();
        let l = lerped.current.get(body);
        if (!l) {
          l = new Vector3(t.x, t.y, t.z);
          lerped.current.set(body, l);
        }
        tmp.p.set(t.x, t.y, t.z);
        const gap = Math.max(0.1, Math.min(1, l.distanceTo(tmp.p) * 10));
        l.lerp(tmp.p, Math.min(1, delta * (10 + gap * 40)));
      }
    }
    const toLocal = (v: { x: number; y: number; z: number }, out: Vector3) =>
      rigGroup.current ? rigGroup.current.worldToLocal(out.set(v.x, v.y, v.z)) : out;
    const j2t = running ? (lerped.current.get(j2.current) ?? j2.current.translation()) : j2.current.translation();
    const j1t = running ? (lerped.current.get(j1.current) ?? j1.current.translation()) : j1.current.translation();
    toLocal(j3.current.translation(), curve.points[0]);
    toLocal(j2t, curve.points[1]);
    toLocal(j1t, curve.points[2]);
    toLocal(f.translation(), curve.points[3]);
    const samples = curve.getPoints(STRAP_SEGMENTS);
    const half = STRAP_WIDTH / 2;
    for (let i = 0; i <= STRAP_SEGMENTS; i++) {
      const p = samples[i];
      const prev = samples[Math.max(0, i - 1)];
      const next = samples[Math.min(STRAP_SEGMENTS, i + 1)];
      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      const len = Math.hypot(tx, ty);
      if (len < 1e-6) {
        tx = 0;
        ty = 1;
      } else {
        tx /= len;
        ty /= len;
      }
      const lx = ty * half;
      const ly = -tx * half;
      const k = i * 6;
      strap.positions[k] = p.x + lx;
      strap.positions[k + 1] = p.y + ly;
      strap.positions[k + 2] = p.z;
      strap.positions[k + 3] = p.x - lx;
      strap.positions[k + 4] = p.y - ly;
      strap.positions[k + 5] = p.z;
    }
    strap.position.needsUpdate = true;

    if (!running) return;
    if (!dragged) {
      // Turn the card back toward the room, as Vercel's badge does toward the camera.
      rigGroup.current.getWorldQuaternion(tmp.rigQ).invert();
      const r = c.rotation();
      tmp.q.set(r.x, r.y, r.z, r.w).premultiply(tmp.rigQ);
      const av = c.angvel();
      c.setAngvel({ x: av.x, y: av.y - tmp.q.y * 0.25, z: av.z }, false);
    }
  });

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (!interactive || !card.current) return;
    e.stopPropagation();
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    const t = card.current.translation();
    drag.current = {
      offset: e.point.clone().sub(tmp.dir.set(t.x, t.y, t.z)),
      plane: new Plane().setFromNormalAndCoplanarPoint(e.camera.getWorldDirection(new Vector3()), e.point),
      x: e.clientX,
      y: e.clientY,
      moved: false,
    };
    setDragged(true);
    setCursor(gl.domElement, "grabbing");
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) d.moved = true;
  };
  const onUp = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d) return;
    (e.target as unknown as Element).releasePointerCapture(e.pointerId);
    drag.current = null;
    setDragged(false);
    setCursor(gl.domElement, interactive ? "grab" : "");
    // A tap without a drag turns the badge over.
    if (!d.moved) onFlip();
    else {
      badgeDraggedOnce = true;
      setHasDragged(true);
    }
  };

  const front = interactive && !flipped;
  const back = interactive && flipped;

  return createPortal(
    <group ref={rigGroup} position={rig.hook} quaternion={rig.quaternion}>
      <RigidBody ref={fixed} {...SEGMENT} type="fixed" />
      <RigidBody ref={j1} {...SEGMENT} position={[0, -seg, 0]}>
        <BallCollider args={[0.005]} density={SEGMENT_DENSITY} />
      </RigidBody>
      <RigidBody ref={j2} {...SEGMENT} position={[0, -seg * 2, 0]}>
        <BallCollider args={[0.005]} density={SEGMENT_DENSITY} />
      </RigidBody>
      <RigidBody ref={j3} {...SEGMENT} position={[0, top, 0]}>
        <BallCollider args={[0.005]} density={SEGMENT_DENSITY} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false} position={[0, -0.3, rig.wallZ - 0.02]}>
        <CuboidCollider args={[0.4, 0.5, 0.02]} />
      </RigidBody>
      <RigidBody ref={card} {...SEGMENT} position={cardRest} type={dragged ? "kinematicPosition" : "dynamic"}>
        <CuboidCollider args={[rig.w / 2, rig.h / 2, rig.d / 2]} />
        <group ref={badgeTarget}>
          {rig.clip ? <primitive object={rig.clip} /> : null}
          <group ref={flipGroup}>
          <RoundedBox
            args={[rig.w, rig.h, rig.d]}
            radius={Math.min(0.003, rig.d / 2.01)}
            smoothness={3}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerOver={(e: ThreeEvent<PointerEvent>) => {
              if (!interactive) return;
              e.stopPropagation();
              if (!drag.current) setCursor(gl.domElement, "grab");
            }}
            onPointerOut={() => {
              if (!drag.current) setCursor(gl.domElement, "");
            }}
          >
            <meshBasicMaterial color={litPrint(CARD_EDGE, nightMix)} toneMapped={false} />
          </RoundedBox>
          {faces ? (
            <>
              <mesh position={[0, 0, rig.d / 2 + FACE_GAP]} raycast={() => null}>
                <planeGeometry args={[rig.w, rig.h]} />
                <meshBasicMaterial ref={frontMat} map={faces.front} color={litPrint("#ffffff", nightMix)} toneMapped={false} alphaTest={0.5} transparent />
              </mesh>
              <mesh position={[0, 0, -rig.d / 2 - FACE_GAP]} rotation={[0, Math.PI, 0]} raycast={() => null}>
                <planeGeometry args={[rig.w, rig.h]} />
                <meshBasicMaterial ref={backMat} map={faces.back} color={litPrint("#ffffff", nightMix)} toneMapped={false} alphaTest={0.5} transparent />
              </mesh>
            </>
          ) : restFace && restMap ? (
            <mesh geometry={restFace} position={[0, 0, rig.d / 2 + FACE_GAP]} raycast={() => null}>
              <meshBasicMaterial ref={restMat} map={restMap} color={litPrint("#ffffff", nightMix)} toneMapped={false} alphaTest={0.5} transparent />
            </mesh>
          ) : null}
          {front ? (
            <group position={[0, 0, rig.d / 2 + FACE_GAP]}>
              <HitArea position={faceCenter(FRONT.phone)} width={0.072} height={0.01} enabled={front} onPress={() => actions.run("phone")} />
              <HitArea position={faceCenter(FRONT.email)} width={0.072} height={0.01} enabled={front} onPress={() => actions.run("email")} />
              <HitArea position={faceCenter(FRONT.save)} width={0.072} height={0.007} enabled={front} onPress={() => actions.run("save")} />
              <HitArea position={faceCenter(FRONT.book)} width={0.072} height={0.007} enabled={front} onPress={() => actions.run("book")} />
              <HitArea position={faceCenter(FRONT.share)} width={0.0352} height={0.0066} enabled={front} onPress={() => actions.run("share")} />
              <HitArea position={faceCenter(FRONT.qr)} width={0.0352} height={0.0066} enabled={front} onPress={onFlip} />
              {WORK_LINKS.map((link, i) => {
                const r = FRONT.work[i];
                return r ? (
                  <HitArea key={link.key} position={faceCenter(r)} width={r.w / 1000} height={r.h / 1000} enabled={front} onPress={() => actions.run(link.key)} />
                ) : null;
              })}
              {PERSONAL_LINKS.map((link, i) => {
                const r = FRONT.personal[i];
                return r ? (
                  <HitArea key={link.key} position={faceCenter(r)} width={r.w / 1000} height={r.h / 1000} enabled={front} onPress={() => actions.run(link.key)} />
                ) : null;
              })}
            </group>
          ) : null}
          {back ? (
            <group position={[0, 0, -rig.d / 2 - FACE_GAP]} rotation={[0, Math.PI, 0]}>
              <HitArea position={faceCenter(BACK.back)} width={0.06} height={0.007} enabled={back} onPress={onFlip} />
            </group>
          ) : null}
          </group>
        </group>
        <DragHint
          position={[rig.w / 2 + 0.032, -rig.h / 2 + 0.05, rig.d / 2 + FACE_GAP]}
          size={0.026}
          active={interactive && !dragged && !hasDragged}
          reduced={reduced}
          nightMix={nightMix}
        />
      </RigidBody>
      <mesh ref={strapTarget} geometry={strap.geometry} frustumCulled={false} raycast={() => null}>
        <meshBasicMaterial map={strap.map} color={litPrint("#ffffff", nightMix)} side={DoubleSide} toneMapped={false} />
      </mesh>
    </group>,
    badge.parent,
  );
}
