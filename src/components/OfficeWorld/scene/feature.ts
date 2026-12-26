import type { Object3D, Ray, Scene } from "three";
import type { LensCamera } from "../render/lens.ts";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { WebGPURenderer } from "three/webgpu";
import type { WorldPart } from "@site/src/data/office-world";
import type { Levels } from "../render/levels";
import type { Surfaces } from "../render/surfaces";
import type { WorldQuality } from "../render/tiers";
import type { Ball } from "../sim/ball.ts";
import type { Drone, Pilot } from "../sim/drone.ts";
import type { Signals } from "../sim/signals.ts";
import type { Solids } from "../sim/solids.ts";
import type { Downloads } from "./downloads";
import type { Wardrobe } from "./skins/wardrobe";

/** What a feature of the world may use. Positions are three.js metres in world space. */
export type WorldContext = {
  readonly renderer: WebGPURenderer;
  readonly scene: Scene;
  readonly camera: LensCamera;
  /** The uniforms every material reads. Read them; write only the ones your feature owns. */
  readonly levels: Levels;
  /** Makes the materials. `surfaces.live()` gives a probe-lit one for things made in code. */
  readonly surfaces: Surfaces;
  readonly quality: WorldQuality;
  readonly signals: Signals;
  readonly solids: Solids;
  readonly drone: Drone;
  /** The skins that the drone can wear. */
  readonly wardrobe: Wardrobe;
  readonly ball: Ball;
  /** Tells the camera that the drone jumped: it goes behind it at once. */
  readonly cut: () => void;
  /** The tree of world.glb: find DYN_* nodes in it by name. The bonsai joins it a moment after the start. */
  readonly room: Object3D;
  /** Resolves when the bonsai is in the room, or has failed to load. */
  readonly whole: Promise<void>;
  /**
   * Waits for a part that streams in after Enter, and gives its tree: solid already, and about to show. Change its
   * materials at once and they are compiled with it. It rejects when the part has no file.
   */
  readonly part: (name: WorldPart) => Promise<Object3D>;
  /** Waits until that part shows, some seconds later on a slow computer. It rejects as `part` does. */
  readonly shown: (name: WorldPart) => Promise<void>;
  /**
   * Compiles the materials of a tree that is not in the scene. A new thing needs no wait: it shows a moment later.
   * Wait for this before you change the material of a thing that shows, because it would go out for that moment.
   * One tree compiles at a time: say `outdoors` for what stands out there, and it comes sooner when the visitor does.
   */
  readonly compile: (root: Object3D, where?: "outdoors") => Promise<void>;
  readonly downloads: Downloads;
  readonly loadModel: (url: string) => Promise<GLTF>;
  /** Resolves at Enter, inside the click, so sound may start. */
  readonly audio: Promise<AudioContext>;
};

export type Frame = {
  /** Seconds since the last frame, at most 0.05. */
  dt: number;
  /** Seconds since the world started. */
  time: number;
  /** 0 day to 1 night, animated. */
  night: number;
  /** The visitor asked for less motion. */
  calm: boolean;
};

/** The turn asked for this frame, radians. */
export type Look = { yaw: number; pitch: number };

/** One part of the world with its own life: the city, the sounds, the treasure hunt, the use of objects. */
export type Feature = {
  /** Once per frame, after the drone and the ball moved and before the picture is drawn. */
  update?: (frame: Frame) => void;
  /** Before the drone moves: may change what the pilot asks. Returns true when it flies the drone itself. */
  steer?: (dt: number, pilot: Pilot, look: Look) => boolean;
  /** A click or tap that did not hit the ball. Returns true when it took the click. */
  click?: (ray: Ray) => boolean;
  /** Takes everything it made out of the scene and frees it. */
  dispose: () => void;
};

export type MakeFeature = (world: WorldContext) => Feature | Promise<Feature>;
