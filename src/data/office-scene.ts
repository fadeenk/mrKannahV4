import type { OfficeZoneId } from "@site/src/data/office";

/**
 * Camera poses for /office, from the Blender scene:
 * design/office/v2/camera_zones.json and camera_overview.json (Z-up, metres); apps is re-aimed
 * at the live display. The GLB exporter converts Blender (x, y, z) to three.js (x, z, -y).
 */

export type Vec3 = readonly [number, number, number];
type Mat3 = readonly [Vec3, Vec3, Vec3];

export type CameraPose = {
  position: Vec3;
  target: Vec3;
  /** Horizontal field of view in degrees, framed for a 16:9 viewport. */
  hfovDeg: number;
};

export type OfficeMode = "day" | "night";

/** Render tiers from design/office/v2/RUNTIME_CONTRACT.md "Quality tiers". */
export type OfficeTier = "high" | "low" | "poster";

/** Bake output; the contract in design/office/v2/RUNTIME_CONTRACT.md defines every file. */
export const MODEL_URL = "/models/office/office.glb";
export const LIGHTMAP_DIR = "/models/office/lm/";
export const BASIS_PATH = "/basis/";

export function posterUrl(mode: OfficeMode): string {
  return `/models/office/poster-${mode}.webp`;
}

export function lightmapUrl(
  atlas: string,
  kind: "day" | "night" | "glow",
  tier: Exclude<OfficeTier, "poster">,
): string {
  return `${LIGHTMAP_DIR}${atlas}_${kind}${tier === "low" ? "_lo" : ""}.ktx2`;
}

export const CREDITS_HREF = "/office/credits";

/** Day (0) and night (1) values; the runtime interpolates them by uNightMix. */
export const NIGHT_MIX = {
  /** Tone mapping exposure, 2^EV from render_lookdev.py. */
  exposure: [2 ** 0.45, 2 ** 0.55],
  /** Scale on the glow lightmap's LED (R) channel; render_lookdev.py has the LED off by day. */
  led: [0, 1],
  /** Scale on the glow lightmap's monitor channels (G backlight, B spill); both are in the night rig only. */
  monitor: [0, 1],
  /** scene.environmentIntensity for the movers. */
  env: [1, 1],
} as const satisfies Record<string, readonly [number, number]>;

/** Emission strength of the `emitter` meshes at level 1 (night strength in render_lookdev.py). */
export const EMITTER_STRENGTH = { led: 6, monitor: 2, inlay: 1.6 } as const;
export const MINT_HEX = "#25c2a0";
/** Monitor_Spill light colour in linear RGB (lighting.py); Monitor_Backlight uses MINT. */
export const MONITOR_SPILL_LINEAR = [0.75, 0.95, 0.9] as const;

/** Movers that rest on the floor, desk or credenza and get a contact shadow; wall-hung ones do not. The ball draws its own blob shadow, which follows it when kicked. */
export const CONTACT_SHADOW_MOVER = /^DYN_(die|dragonball|binder_|engcard_)/;

/**
 * Share of the environment map that reaches each white mover by day; at night they take all of it. The
 * day panels are as bright as the metals need, which gives a white diffuse surface two to five times
 * the light that the baked room around it gets. Each share brings its prop to the brightness it has in
 * the Cycles day render.
 */
const MOVER_DAY_LIGHT = [
  [/^DYN_binder_/, 0.36],
  [/^DYN_engcard_/, 0.33],
  [/^DYN_pincard_/, 0.37],
  [/^DYN_ball$/, 0.44],
  [/^DYN_die$/, 0.19],
] as const;

/** The mover's day share, or null when the whole environment lights it in both modes. */
export function moverDayLight(name: string): number | null {
  return MOVER_DAY_LIGHT.find(([mover]) => mover.test(name))?.[1] ?? null;
}

/** Drag-to-rotate limits around the overview pose, in degrees. */
export const OVERVIEW_DRAG = { azimuthDeg: 16, polarUpDeg: 8, polarDownDeg: 5 } as const;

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
  // Aimed at the display centre and closer than camera_zones.json so the live screen sits
  // centred and clear of the top chrome and zone bar.
  apps: {
    location: [1.52, 1.46, 1.104],
    rotation: [
      [0.0, -0.06477480015659555, 0.997899907437952],
      [1.0, 0.0, 0.0],
      [0.0, 0.997899907437952, 0.06477480015659555],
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
    location: [0.46, 2.56, 1.055],
    rotation: [
      [-0.2124296443310439, -0.06214829244902959, 0.9751980496058511],
      [0.9771763639228009, -0.013510498358484706, 0.21199957600127217],
      [0.0, 0.9979754787467352, 0.06359987280038165],
    ],
    hfovDeg: 41.5,
  },
  clients: {
    location: [1.62, 1.04, 1.5],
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
 * OVERVIEW_ZOOM and OVERVIEW_LIFT frame the whole cutaway room clearly above the bottom zone dock
 * with breathing room below the top chrome, matching the approved concept framing.
 */
const OVERVIEW_ZOOM = 1.04;
const OVERVIEW_LIFT = -0.055;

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
  const orthoWidth = (imageWidthPx * depth) / focalPx / OVERVIEW_ZOOM;
  const slide = depth - distance;
  // Camera up in Blender space (Z-up world): up = back × right, with right = (0, 0, 1) × back, normalised.
  const rightLen = Math.hypot(back[0], back[1]);
  const right: Vec3 = [-back[1] / rightLen, back[0] / rightLen, 0];
  const up: Vec3 = [
    back[1] * right[2] - back[2] * right[1],
    back[2] * right[0] - back[0] * right[2],
    back[0] * right[1] - back[1] * right[0],
  ];
  const lift = ((orthoWidth * 9) / 16) * OVERVIEW_LIFT;
  const position: Vec3 = [
    location[0] - back[0] * slide + up[0] * lift,
    location[1] - back[1] * slide + up[1] * lift,
    location[2] - back[2] * slide + up[2] * lift,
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

export function modeFromHour(hour: number): OfficeMode {
  return hour >= 6 && hour < 20 ? "day" : "night";
}
