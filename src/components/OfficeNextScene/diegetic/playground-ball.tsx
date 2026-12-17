import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type JSX,
  type RefObject,
} from "react";
import { createPortal, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  CanvasTexture,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type MeshBasicMaterial,
  type Object3D,
} from "three";
import { setCursor } from "./primitives";
import { BALL_OBSTACLES, BALL_ROOM, CLICK_SLOP_PX, RAYCAST_NONE, type PlaygroundActions } from "./playground-shared";

const GRAVITY = 9.81;
const SUBSTEP = 1 / 240;
const MAX_FRAME = 0.05;
const FLOOR_RESTITUTION = 0.56;
const WALL_RESTITUTION = 0.62;
const BOX_RESTITUTION = 0.55;
/** Exponential rolling drag on the floor, s^-1. */
const ROLL_DRAG = 0.42;
/** Constant rolling resistance on the floor, m/s^2. */
const ROLL_DECEL = 0.22;
const AIR_DRAG = 0.06;
/** A floor bounce slower than this settles the ball onto the floor. */
const REST_VY = 0.45;
/** Horizontal speed under which a grounded ball comes to rest, m/s. */
const REST_SPEED = 0.04;
const KICK_SPEED = 2.5;
const KICK_UP = 1.35;
const HIT_RADIUS = 0.14;
const SHADOW_Y = 0.0025;
const SHADOW_SIZE = 0.4;

type BallSim = {
  node: Object3D;
  radius: number;
  origin: Vector3;
  originQuaternion: Quaternion;
  pos: Vector3;
  vel: Vector3;
  accumulated: number;
  grounded: boolean;
  resting: boolean;
  kicked: boolean;
};

const spinAxis = new Vector3();
const spinQuat = new Quaternion();
const scratch = new Vector3();
const camLocal = new Vector3();
const invParent = new Matrix4();

function stepBall(s: BallSim, h: number): void {
  const r = s.radius;
  const { pos, vel } = s;

  if (s.grounded) {
    const drag = Math.exp(-ROLL_DRAG * h);
    vel.x *= drag;
    vel.z *= drag;
    const planar = Math.hypot(vel.x, vel.z);
    if (planar > 0) {
      const next = Math.max(0, planar - ROLL_DECEL * h);
      const k = next / planar;
      vel.x *= k;
      vel.z *= k;
    }
  } else {
    const drag = Math.exp(-AIR_DRAG * h);
    vel.x *= drag;
    vel.z *= drag;
  }
  vel.y -= GRAVITY * h;

  const prevX = pos.x;
  const prevZ = pos.z;
  pos.x += vel.x * h;
  pos.y += vel.y * h;
  pos.z += vel.z * h;

  // Floor.
  if (pos.y <= r) {
    pos.y = r;
    if (vel.y < 0) {
      if (-vel.y > REST_VY) {
        vel.y = -vel.y * FLOOR_RESTITUTION;
        s.grounded = false;
      } else {
        vel.y = 0;
        s.grounded = true;
      }
    } else if (vel.y === 0) {
      s.grounded = true;
    }
  } else if (pos.y > r + 1e-4) {
    s.grounded = false;
  }

  // Room walls.
  if (pos.x < BALL_ROOM.minX + r) {
    pos.x = BALL_ROOM.minX + r;
    if (vel.x < 0) vel.x = -vel.x * WALL_RESTITUTION;
  } else if (pos.x > BALL_ROOM.maxX - r) {
    pos.x = BALL_ROOM.maxX - r;
    if (vel.x > 0) vel.x = -vel.x * WALL_RESTITUTION;
  }
  if (pos.z < BALL_ROOM.minZ + r) {
    pos.z = BALL_ROOM.minZ + r;
    if (vel.z < 0) vel.z = -vel.z * WALL_RESTITUTION;
  } else if (pos.z > BALL_ROOM.maxZ - r) {
    pos.z = BALL_ROOM.maxZ - r;
    if (vel.z > 0) vel.z = -vel.z * WALL_RESTITUTION;
  }

  // Desk and credenza boxes: sphere against AABB.
  for (const box of BALL_OBSTACLES) {
    const minX = box.min[0];
    const minY = box.min[1];
    const minZ = box.min[2];
    const maxX = box.max[0];
    const maxY = box.max[1];
    const maxZ = box.max[2];
    const cx = Math.max(minX, Math.min(pos.x, maxX));
    const cy = Math.max(minY, Math.min(pos.y, maxY));
    const cz = Math.max(minZ, Math.min(pos.z, maxZ));
    let dx = pos.x - cx;
    let dy = pos.y - cy;
    let dz = pos.z - cz;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq >= r * r) continue;
    if (distSq > 1e-12) {
      const dist = Math.sqrt(distSq);
      dx /= dist;
      dy /= dist;
      dz /= dist;
      const push = r - dist;
      pos.x += dx * push;
      pos.y += dy * push;
      pos.z += dz * push;
      const vn = vel.x * dx + vel.y * dy + vel.z * dz;
      if (vn < 0) {
        const impulse = vn * (1 + BOX_RESTITUTION);
        vel.x -= dx * impulse;
        vel.y -= dy * impulse;
        vel.z -= dz * impulse;
        vel.multiplyScalar(0.98);
      }
    } else {
      // Centre ended up inside the box; leave through the nearest face.
      const exits: Array<[number, number, number, number]> = [
        [pos.x - minX, -1, 0, 0],
        [maxX - pos.x, 1, 0, 0],
        [pos.y - minY, 0, -1, 0],
        [maxY - pos.y, 0, 1, 0],
        [pos.z - minZ, 0, 0, -1],
        [maxZ - pos.z, 0, 0, 1],
      ];
      let best = exits[0];
      for (const e of exits) if (e[0] < best[0]) best = e;
      const [depth, nx, ny, nz] = best;
      pos.x += nx * (depth + r);
      pos.y += ny * (depth + r);
      pos.z += nz * (depth + r);
      const vn = vel.x * nx + vel.y * ny + vel.z * nz;
      if (vn < 0) {
        const impulse = vn * (1 + BOX_RESTITUTION);
        vel.x -= nx * impulse;
        vel.y -= ny * impulse;
        vel.z -= nz * impulse;
      }
    }
  }

  // Spin to match the horizontal travel actually made this step.
  const dx = pos.x - prevX;
  const dz = pos.z - prevZ;
  const travel = Math.hypot(dx, dz);
  if (travel > 1e-7) {
    spinAxis.set(dz / travel, 0, -dx / travel);
    spinQuat.setFromAxisAngle(spinAxis, travel / r);
    s.node.quaternion.premultiply(spinQuat);
  }

  if (s.grounded && vel.y === 0 && Math.hypot(vel.x, vel.z) < REST_SPEED) {
    vel.set(0, 0, 0);
    s.resting = true;
  }
}

function makeShadowTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, "rgba(0, 0, 0, 0.78)");
    g.addColorStop(0.42, "rgba(0, 0, 0, 0.52)");
    g.addColorStop(0.75, "rgba(0, 0, 0, 0.18)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return new CanvasTexture(canvas);
}

type PlaygroundBallProps = {
  scene: Object3D;
  reduced: boolean;
  actions: RefObject<PlaygroundActions>;
};

/** The soccer ball: a click pushes it away from the click point; it bounces off the room and settles. */
export default function PlaygroundBall({ scene, reduced, actions }: PlaygroundBallProps): JSX.Element {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const node = useMemo(() => scene.getObjectByName("DYN_ball") ?? null, [scene]);
  const parent = node?.parent ?? scene;
  const toScene = useMemo(() => {
    scene.updateWorldMatrix(true, true);
    return scene.matrixWorld.clone().invert().multiply(parent.matrixWorld);
  }, [scene, parent]);

  const sim = useRef<BallSim | null>(null);
  const hitRef = useRef<Mesh>(null);
  const shadowRef = useRef<Mesh>(null);
  const shadowMatRef = useRef<MeshBasicMaterial>(null);
  const shadowTex = useMemo(makeShadowTexture, []);
  useEffect(() => () => shadowTex.dispose(), [shadowTex]);

  useLayoutEffect(() => {
    if (!node) return;
    const origin = node.position.clone();
    const originQuaternion = node.quaternion.clone();
    const radius = origin.y;
    sim.current = {
      node,
      radius,
      origin,
      originQuaternion,
      pos: origin.clone(),
      vel: new Vector3(),
      accumulated: 0,
      grounded: true,
      resting: true,
      kicked: false,
    };
    if (hitRef.current) hitRef.current.position.copy(scratch.copy(origin).applyMatrix4(toScene));
    return () => {
      node.position.copy(origin);
      node.quaternion.copy(originQuaternion);
      if (shadowRef.current) shadowRef.current.visible = false;
      sim.current = null;
    };
  }, [node, toScene]);

  const kick = useCallback(
    (hitLocal?: Vector3) => {
      const s = sim.current;
      if (!s) return;
      const dir = new Vector3();
      if (hitLocal) dir.set(s.pos.x - hitLocal.x, 0, s.pos.z - hitLocal.z);
      if (dir.lengthSq() < 1e-6) {
        // Push away from the viewer, for the DOM button and clicks near the top of the ball.
        camera.getWorldPosition(camLocal);
        const p = s.node.parent;
        if (p) {
          p.updateWorldMatrix(true, false);
          camLocal.applyMatrix4(invParent.copy(p.matrixWorld).invert());
        }
        dir.set(s.pos.x - camLocal.x, 0, s.pos.z - camLocal.z);
      }
      if (dir.lengthSq() < 1e-8) dir.set(0, 0, -1);
      const jitter = (Math.random() - 0.5) * 0.5;
      const c = Math.cos(jitter);
      const sn = Math.sin(jitter);
      const dx = dir.x * c - dir.z * sn;
      const dz = dir.x * sn + dir.z * c;
      dir.set(dx, 0, dz).normalize();
      const speed = reduced ? 1.2 + Math.random() * 0.2 : KICK_SPEED + Math.random() * 0.45;
      const up = reduced ? 0.35 : KICK_UP + Math.random() * 0.25;
      s.vel.set(dir.x * speed, up, dir.z * speed);
      s.grounded = false;
      s.resting = false;
      s.kicked = true;
      s.accumulated = 0;
    },
    [camera, reduced],
  );

  useEffect(() => {
    actions.current.kick = () => kick();
    return () => {
      if (actions.current.kick) actions.current.kick = null;
    };
  }, [actions, kick]);

  useEffect(() => () => setCursor(gl.domElement, ""), [gl]);

  useFrame((_, delta) => {
    const s = sim.current;
    if (!s) return;
    const dt = Math.min(Math.max(delta, 0), MAX_FRAME);
    if (!s.resting) {
      s.accumulated += dt;
      let steps = 0;
      while (s.accumulated >= SUBSTEP && steps < 24) {
        stepBall(s, SUBSTEP);
        s.accumulated -= SUBSTEP;
        steps++;
      }
      if (s.accumulated >= SUBSTEP) s.accumulated = 0;
    }
    s.node.position.copy(s.pos);
    s.node.quaternion.normalize();
    scratch.copy(s.pos).applyMatrix4(toScene);
    if (hitRef.current) hitRef.current.position.copy(scratch);
    const height = Math.max(0, s.pos.y - s.radius);
    if (shadowRef.current) {
      shadowRef.current.visible = s.kicked;
      if (s.kicked) {
        shadowRef.current.position.set(scratch.x, SHADOW_Y, scratch.z);
        shadowRef.current.scale.setScalar(0.92 + height * 1.6);
      }
    }
    if (shadowMatRef.current) {
      shadowMatRef.current.opacity = s.kicked ? Math.max(0.34, 0.92 - height * 2.0) : 0;
    }
  });

  const onClick = (e: ThreeEvent<MouseEvent>): void => {
    e.stopPropagation();
    if (e.delta > CLICK_SLOP_PX) return;
    const s = sim.current;
    if (!s) return;
    const local = e.point.clone();
    const p = s.node.parent;
    if (p) {
      p.updateWorldMatrix(true, false);
      p.worldToLocal(local);
    }
    kick(local);
  };

  return createPortal(
    <>
      <mesh
        ref={hitRef}
        position={node?.position ?? [0, 0, 0]}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          setCursor(gl.domElement, "pointer");
        }}
        onPointerOut={() => setCursor(gl.domElement, "")}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => e.stopPropagation()}
        onPointerDown={(e: ThreeEvent<PointerEvent>) => e.stopPropagation()}
        onClick={onClick}
      >
        <sphereGeometry args={[HIT_RADIUS, 20, 14]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
      <mesh
        ref={shadowRef}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        raycast={RAYCAST_NONE}
      >
        <planeGeometry args={[SHADOW_SIZE, SHADOW_SIZE]} />
        <meshBasicMaterial
          ref={shadowMatRef}
          map={shadowTex}
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </>,
    scene,
  );
}
