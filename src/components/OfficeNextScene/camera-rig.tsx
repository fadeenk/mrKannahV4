import React, { useEffect, useRef, type JSX, type RefObject } from "react";
import { CameraControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import type { OfficeZoneId } from "@site/src/data/office";
import { CAMERA_POSES, ROOM_CENTER, ROOM_RADIUS } from "@site/src/data/office-next";

type CameraRigProps = {
  zone: OfficeZoneId;
  reducedMotion: boolean;
  /** Set while the camera glides between poses; the parallax reads it. */
  transitioning: RefObject<boolean>;
};

const CENTER = new Vector3(...ROOM_CENTER);
const NEAR_MIN = 0.03;

/** Vertical FOV that keeps a 16:9 framing of the given horizontal FOV inside any viewport. */
function verticalFov(hfovDeg: number, aspect: number): number {
  const half = Math.tan(MathUtils.degToRad(hfovDeg) / 2);
  const fromFrame = Math.atan((half * 9) / 16);
  const fromAspect = Math.atan(half / aspect);
  return MathUtils.radToDeg(2 * Math.max(fromFrame, fromAspect));
}

export default function CameraRig({
  zone,
  reducedMotion,
  transitioning,
}: CameraRigProps): JSX.Element {
  const controls = useRef<CameraControls>(null);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const hfov = useRef(CAMERA_POSES.overview.hfovDeg);
  const placed = useRef(false);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    // The camera moves only between authored poses: no drag, wheel or touch orbit.
    const none = 0;
    c.mouseButtons.left = none;
    c.mouseButtons.middle = none;
    c.mouseButtons.right = none;
    c.mouseButtons.wheel = none;
    c.touches.one = none;
    c.touches.two = none;
    c.touches.three = none;
    c.smoothTime = 0.55;
  }, []);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const pose = CAMERA_POSES[zone];
    const animate = placed.current && !reducedMotion;
    placed.current = true;
    let current = true;
    transitioning.current = animate;
    if (!animate) hfov.current = pose.hfovDeg;
    void c
      .setLookAt(...pose.position, ...pose.target, animate)
      .then(() => {
        if (current) transitioning.current = false;
      });
    return () => {
      current = false;
    };
  }, [zone, reducedMotion, transitioning]);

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

  return <CameraControls ref={controls} makeDefault />;
}
