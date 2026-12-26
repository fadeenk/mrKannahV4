import type { Vec3 } from "@site/src/data/office-scene";

/**
 * The flyable office at /office-next. Three.js metres: X runs from the desk wall into the room, Y is up,
 * and the window wall is Z = 0 with the room on its -Z side. design/office/next/world.py builds the files.
 */

const WORLD_DIR = "/models/world/";
export const WORLD_MODEL_DIR = WORLD_DIR;
export const DRONE_MODEL_URL = `${WORLD_DIR}drone.glb`;
export const PROBES_URL = `${WORLD_DIR}probes.bin`;
export const WORLD_LIGHTMAP_DIR = `${WORLD_DIR}lm/`;

export type LightmapKind = "day" | "night" | "glow";

export function worldLightmapFile(atlas: string, kind: LightmapKind, small: boolean): string {
  return `${atlas}_${kind}${small ? "_lo" : ""}.ktx2`;
}

/** Bytes of all files that load before the visitor can enter, for the loading bar. A test adds them up. */
export const START_BYTES = 6_863_000;

/** Parts that stream in after Enter, each from <name>.glb with its own light maps. */
export type WorldPart = "back" | "balcony";
export const WORLD_PARTS: readonly WorldPart[] = ["back", "balcony"];

/** Inside faces of the closed room (world.py DEPTH, layout.py W and H). */
export const ROOM = { min: [0, 0, -2.92], max: [4.49, 2.7, 0] } as const satisfies { min: Vec3; max: Vec3 };

/** Clear opening of the window (layout.py WINDOW) and the plane of its glass, outside the wall. */
export const WINDOW = { x0: 1.13, x1: 1.9, y0: 0.7, y1: 2.38, z: 0.105 } as const;

/** Clear way through the raised lower sash. */
export const WINDOW_GAP = { min: [1.19, 0.76, -0.02], max: [1.84, 1.5, 0.2] } as const satisfies { min: Vec3; max: Vec3 };

/** Air over the balcony: its floor, the face of the house, the railing and the slab above. */
export const BALCONY = { min: [0.35, -0.02, 0.19], max: [2.95, 2.62, 1.55] } as const satisfies { min: Vec3; max: Vec3 };

/** Where the drone may be near the house. The last box is the air over the balcony; OPEN_AIR in outside/sites.ts goes on from it over the city. */
export const AIRSPACE: readonly { min: Vec3; max: Vec3 }[] = [
  { min: [0.06, 0.03, -2.86], max: [4.43, 2.67, 0.04] },
  { min: [1.2, 0.77, -0.1], max: [1.83, 1.49, 0.26] },
  { min: [-2.2, -1.6, 0.24], max: [5.6, 4.6, 5.5] },
];

/** Direction the sunlight travels (lighting.py sun_dir). */
export const SUN_DIRECTION: Vec3 = [-0.2906, -0.5618, -0.7749];

/** Tops that keep the window's light from the air below them: the desk and the low shelf (layout.py DESK, CREDENZA). */
export const TABLE_TOPS = [
  { y: 0.73, x0: 0.012, x1: 0.78, z0: -2.66, z1: -0.18 },
  { y: 0.5, x0: 0.9, x1: 2.08, z0: -0.4, z1: -0.012 },
] as const;

/** The drone hovers over the rug and looks at the desk, the monitor light and the goal below it. */
export const SPAWN = { position: [1.78, 0.98, -1.62] as Vec3, yaw: 1.5 };

/** What the camera shows until the visitor enters: the drone, the desk and the window, from the far corner. */
export const OPENING_VIEW = { position: [3.3, 1.72, -2.35] as Vec3, target: [1.0, 0.88, -1.15] as Vec3 };

export const BALL_RADIUS = 0.11;

/** What the desk display shows, rendered from the live page of /office. */
export const DISPLAY_SNAPSHOT = { day: "/office/screen-day.webp", night: "/office/screen-night.webp" } as const;
