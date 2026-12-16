import type { OfficeZoneId } from "@site/src/data/office";

/**
 * Camera poses for /office-next, copied from the Blender scene:
 * design/office/v2/camera_zones.json and camera_overview.json (Z-up, metres).
 * The GLB exporter converts Blender (x, y, z) to three.js (x, z, -y), so these do the same.
 */

export type Vec3 = readonly [number, number, number];
type Mat3 = readonly [Vec3, Vec3, Vec3];

export type CameraPose = {
  position: Vec3;
  target: Vec3;
  /** Horizontal field of view in degrees, framed for a 16:9 viewport. */
  hfovDeg: number;
};

export type OfficeNextMode = "day" | "night";

export const MODEL_URL = "/models/office-next.glb";
export const DRACO_PATH = "/draco/";

/** Room bounds in three.js space: X 0..2.49, Y 0..2.7, Z -2.92..0 (layout.py D, H, W). */
export const ROOM_CENTER: Vec3 = [1.245, 1.35, -1.46];
/** Half-diagonal of the room plus the wall and slab thickness. */
export const ROOM_RADIUS = 2.7;

export function blenderToThree([x, y, z]: Vec3): Vec3 {
  return [x, z, -y];
}

function column(m: Mat3, i: number): Vec3 {
  return [m[0][i], m[1][i], m[2][i]];
}

/** Distance along the view ray, in Blender space, to the first room plane: desk wall, window wall or floor. */
function distanceToRoom(location: Vec3, forward: Vec3): number {
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    if (forward[i] < -1e-6) best = Math.min(best, -location[i] / forward[i]);
  }
  return Number.isFinite(best) ? best : 1;
}

function poseFromBlender(location: Vec3, rotation: Mat3, hfovDeg: number): CameraPose {
  const back = column(rotation, 2);
  const forward: Vec3 = [-back[0], -back[1], -back[2]];
  const t = distanceToRoom(location, forward);
  const target: Vec3 = [
    location[0] + forward[0] * t,
    location[1] + forward[1] * t,
    location[2] + forward[2] * t,
  ];
  return { position: blenderToThree(location), target: blenderToThree(target), hfovDeg };
}

type BlenderZoneCamera = { location: Vec3; rotation: Mat3; hfovDeg: number };

const BLENDER_ZONE_CAMERAS: Record<Exclude<OfficeZoneId, "overview">, BlenderZoneCamera> = {
  apps: {
    location: [2.25, 1.52, 1.12],
    rotation: [
      [0.0, -0.058436553627645535, 0.9982911244722769],
      [1.0, 0.0, 0.0],
      [0.0, 0.9982911244722769, 0.058436553627645535],
    ],
    hfovDeg: 34,
  },
  showcase: {
    location: [2.7, 1.1, 1.78],
    rotation: [
      [0.11043152607484648, 0.02560125844508221, 0.9935539510337669],
      [0.993883734673619, -0.002844584271675799, -0.11039488344819624],
      [0.0, 0.9996681869032094, -0.025758806137912493],
    ],
    hfovDeg: 50,
  },
  contact: {
    location: [0.68, 2.595, 1.4],
    rotation: [
      [0.0, -0.04407477507077451, 0.999028234937562],
      [1.0, 0.0, 0.0],
      [0.0, 0.999028234937562, 0.04407477507077451],
    ],
    hfovDeg: 34,
  },
  clients: {
    location: [1.5, 1.02, 1.45],
    rotation: [
      [-0.3519439279613214, -0.33963301520817796, 0.8722298358527744],
      [0.9360210850035143, -0.12770201371827491, 0.32795841828064315],
      [0.0, 0.9318484912650226, 0.36284761171475405],
    ],
    hfovDeg: 50,
  },
  playground: {
    location: [2.75, 1.75, 1.15],
    rotation: [
      [-0.6, -0.34952317018953044, 0.7196065268607981],
      [0.7999999999999999, -0.2621423776421478, 0.5397048951455986],
      [0.0, 0.8995081585759976, 0.43690396273691307],
    ],
    hfovDeg: 58,
  },
};

/**
 * The solved overview camera is a near-orthographic 2.3° lens about 190 m away.
 * Like build_cameras() in build_office.py, slide it along its view axis to 25 m from the room
 * centre and keep the framed width, so a perspective camera can stand in for the ortho one.
 */
function overviewPose(): CameraPose {
  const location: Vec3 = [155.21915990820233, 106.21005381298517, 48.182709387843815];
  const back: Vec3 = [0.8017967995303312, 0.5454866541426671, 0.2440618823478099];
  const focalPx = 32780.43820551473;
  const imageWidthPx = 1344;
  const centre: Vec3 = [1.2, 1.4, 1.0];
  const distance = 25;
  const depth =
    (location[0] - centre[0]) * back[0] +
    (location[1] - centre[1]) * back[1] +
    (location[2] - centre[2]) * back[2];
  const orthoWidth = (imageWidthPx * depth) / focalPx;
  const slide = depth - distance;
  const position: Vec3 = [
    location[0] - back[0] * slide,
    location[1] - back[1] * slide,
    location[2] - back[2] * slide,
  ];
  const target: Vec3 = [
    position[0] - back[0] * distance,
    position[1] - back[1] * distance,
    position[2] - back[2] * distance,
  ];
  const hfovDeg = (2 * Math.atan(orthoWidth / 2 / distance) * 180) / Math.PI;
  return { position: blenderToThree(position), target: blenderToThree(target), hfovDeg };
}

export const CAMERA_POSES: Record<OfficeZoneId, CameraPose> = {
  overview: overviewPose(),
  ...(Object.fromEntries(
    Object.entries(BLENDER_ZONE_CAMERAS).map(([id, cam]) => [
      id,
      poseFromBlender(cam.location, cam.rotation, cam.hfovDeg),
    ]),
  ) as Record<Exclude<OfficeZoneId, "overview">, CameraPose>),
};

/** Name of the GLB empty that holds a zone's pickable objects (see design/office/v2/export_glb.py). */
export const ZONE_NODE_PREFIX = "ZONE_";

export function modeFromHour(hour: number): OfficeNextMode {
  return hour >= 6 && hour < 20 ? "day" : "night";
}
