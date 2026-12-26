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

export type WorldContext = {
  readonly renderer: WebGPURenderer;
  readonly scene: Scene;
  readonly camera: LensCamera;
  readonly levels: Levels;
  readonly surfaces: Surfaces;
  readonly quality: WorldQuality;
  readonly signals: Signals;
  readonly solids: Solids;
  readonly drone: Drone;
  readonly wardrobe: Wardrobe;
  readonly ball: Ball;
  readonly cut: () => void;
  readonly room: Object3D;
  readonly whole: Promise<void>;
  readonly part: (name: WorldPart) => Promise<Object3D>;
  readonly shown: (name: WorldPart) => Promise<void>;
  readonly compile: (root: Object3D, where?: "outdoors") => Promise<void>;
  readonly downloads: Downloads;
  readonly loadModel: (url: string) => Promise<GLTF>;
  readonly audio: Promise<AudioContext>;
};

export type Frame = {
  dt: number;
  time: number;
  night: number;
  calm: boolean;
};

export type Look = { yaw: number; pitch: number };

export type Feature = {
  update?: (frame: Frame) => void;
  steer?: (dt: number, pilot: Pilot, look: Look) => boolean;
  click?: (ray: Ray) => boolean;
  dispose: () => void;
};

export type MakeFeature = (world: WorldContext) => Feature | Promise<Feature>;
