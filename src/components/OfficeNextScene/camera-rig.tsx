import React, { useEffect, useRef, type JSX, type RefObject } from "react";
import { CameraControls, CameraControlsImpl } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import type { OfficeZoneId } from "@site/src/data/office";
import { CAMERA_POSES, OVERVIEW_DRAG, ROOM_CENTER, ROOM_RADIUS } from "@site/src/data/office-next";

type CameraRigProps = {
  zone: OfficeZoneId;
  reducedMotion: boolean;
  /** Set while the camera glides between poses; the parallax reads it. */
  transitioning: RefObject<boolean>;
  /** Set while the visitor drags the overview; the parallax reads it. */
  dragging: RefObject<boolean>;
  /** False while the camera moves to a new zone, true once it arrives. */
  onRest: (atRest: boolean) => void;
};

const { ACTION } = CameraControlsImpl;
const CENTER = new Vector3(...ROOM_CENTER);
const NEAR_MIN = 0.03;

/** Vertical FOV that keeps a 16:9 framing of the given horizontal FOV inside any viewport. */
function verticalFov(hfovDeg: number, aspect: number): number {
  const half = Math.tan(MathUtils.degToRad(hfovDeg) / 2);
  const fromFrame = Math.atan((half * 9) / 16);
  const fromAspect = Math.atan(half / aspect);
  return MathUtils.radToDeg(2 * Math.max(fromFrame, fromAspect));
}

/** Zones are fixed poses: no input, no limits, so the glide between poses is never clamped. */
function lock(c: CameraControlsImpl): void {
  c.mouseButtons.left = ACTION.NONE;
  c.touches.one = ACTION.NONE;
  c.minAzimuthAngle = -Infinity;
  c.maxAzimuthAngle = Infinity;
  c.minPolarAngle = 0;
  c.maxPolarAngle = Math.PI;
}

/** The overview at rest: left-drag or one-finger drag orbits within OVERVIEW_DRAG of the pose. */
function unlockOverview(c: CameraControlsImpl): void {
  const az = c.azimuthAngle;
  const polar = c.polarAngle;
  c.minAzimuthAngle = az - MathUtils.degToRad(OVERVIEW_DRAG.azimuthDeg);
  c.maxAzimuthAngle = az + MathUtils.degToRad(OVERVIEW_DRAG.azimuthDeg);
  c.minPolarAngle = polar - MathUtils.degToRad(OVERVIEW_DRAG.polarUpDeg);
  c.maxPolarAngle = polar + MathUtils.degToRad(OVERVIEW_DRAG.polarDownDeg);
  c.mouseButtons.left = ACTION.ROTATE;
  c.touches.one = ACTION.TOUCH_ROTATE;
}

export default function CameraRig({
  zone,
  reducedMotion,
  transitioning,
  dragging,
  onRest,
}: CameraRigProps): JSX.Element {
  const controls = useRef<CameraControlsImpl>(null);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const hfov = useRef(CAMERA_POSES.overview.hfovDeg);
  const placed = useRef(false);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    c.mouseButtons.middle = ACTION.NONE;
    c.mouseButtons.right = ACTION.NONE;
    c.mouseButtons.wheel = ACTION.NONE;
    c.touches.two = ACTION.NONE;
    c.touches.three = ACTION.NONE;
    c.smoothTime = 0.55;
    c.draggingSmoothTime = 0.12;
    // Pixels of drag per full turn are 2π / speed / height; slow it to suit the narrow overview lens.
    c.azimuthRotateSpeed = 0.35;
    c.polarRotateSpeed = 0.35;
    lock(c);
    const start = () => {
      dragging.current = true;
    };
    const end = () => {
      dragging.current = false;
    };
    c.addEventListener("controlstart", start);
    c.addEventListener("controlend", end);
    return () => {
      c.removeEventListener("controlstart", start);
      c.removeEventListener("controlend", end);
    };
  }, [dragging]);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const pose = CAMERA_POSES[zone];
    const animate = placed.current && !reducedMotion;
    placed.current = true;
    let current = true;
    lock(c);
    dragging.current = false;
    transitioning.current = animate;
    onRest(false);
    if (!animate) hfov.current = pose.hfovDeg;
    void c.setLookAt(...pose.position, ...pose.target, animate).then(() => {
      if (!current) return;
      transitioning.current = false;
      if (zone === "overview") unlockOverview(c);
      onRest(true);
    });
    return () => {
      current = false;
    };
  }, [zone, reducedMotion, transitioning, dragging, onRest]);

  useFrame((state, delta) => {
    const goal = CAMERA_POSES[zone].hfovDeg;
    const damped = MathUtils.damp(hfov.current, goal, 5, delta);
    hfov.current = reducedMotion || Math.abs(damped - goal) < 1e-3 ? goal : damped;
    const fov = verticalFov(hfov.current, state.size.width / state.size.height);
    // Tight clip planes around the room keep depth precision high at both distances.
    const dist = camera.position.distanceTo(CENTER);
    const near = Math.max(NEAR_MIN, dist - ROOM_RADIUS);
    const far = dist + ROOM_RADIUS;
    if (
      Math.abs(camera.fov - fov) > 1e-3 ||
      Math.abs(camera.near - near) > 1e-3 ||
      Math.abs(camera.far - far) > 1e-3
    ) {
      camera.fov = fov;
      camera.near = near;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
  });

  return <CameraControls ref={controls} makeDefault regress />;
}
