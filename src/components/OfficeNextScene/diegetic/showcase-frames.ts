import { Matrix4, Quaternion, Vector3, type Object3D } from "three";
import { WALL_RECOGNITION } from "@site/src/data/office";

/**
 * The five framed recognitions on the Showcase wall. Layout values come from
 * design/office/v2/layout.py FRAMES (Blender y/z -> three.js z = -y, y = z), and the
 * matted art textures copy design/office/v2/textures/frame_<id>.png into static/.
 */
export type ShowcaseFrame = {
  /** Node suffix: HIT_showcase_<id> in office.glb. */
  id: string;
  title: string;
  year: string;
  detail: string;
  source?: { label: string; href: string };
  texture: string;
  layout: {
    position: readonly [number, number, number];
    width: number;
    height: number;
    depth: number;
  };
};

type FrameLayout = {
  id: string;
  art: string;
  y: number;
  z: number;
  w: number;
  h: number;
};

const PROFILE = 0.025;
const DEPTH = 0.028;
const LAYOUTS: readonly FrameLayout[] = [
  { id: "patent_sound", art: "recognition-patent-2020.jpg", y: 0.49, z: 2.067, w: 0.465, h: 0.555 },
  { id: "patent_meeting", art: "recognition-patent-2019.jpg", y: 1.006, z: 2.067, w: 0.465, h: 0.555 },
  { id: "techalley", art: "recognition-techalley-2022.jpg", y: 0.405, z: 1.533, w: 0.294, h: 0.324 },
  { id: "techcrunch", art: "recognition-techcrunch-2021.jpg", y: 0.79, z: 1.563, w: 0.407, h: 0.27 },
  { id: "coolcompanies", art: "recognition-cool-companies-2019.png", y: 1.172, z: 1.565, w: 0.271, h: 0.272 },
];

export const FRAME_PROFILE = PROFILE;

export const SHOWCASE_FRAMES: readonly ShowcaseFrame[] = LAYOUTS.flatMap((layout) => {
  const item = WALL_RECOGNITION.find((entry) => entry.image?.src.endsWith(`/${layout.art}`));
  if (!item?.image) return [];
  return [
    {
      id: layout.id,
      title: item.title,
      year: item.year,
      detail: item.detail,
      source: item.source,
      texture: `/office-next/showcase/frame-${layout.id}.png`,
      // The wall sits at X = 0; the placeholder frame assembly is centred at X = 0.015.
      layout: {
        position: [0.015, layout.z, -layout.y] as const,
        width: layout.w,
        height: layout.h,
        depth: DEPTH,
      },
    },
  ];
});

/** Wall plane orientation: local +Z points into the room (+X), local +X runs along -Z. */
export const WALL_QUATERNION = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);

export type FrameAnchor = {
  parent: Object3D;
  /** Pose in `parent`'s frame; the panel is centred on the anchor and +Z is out of the wall. */
  position: Vector3;
  quaternion: Quaternion;
  /** Outer frame size in metres (x width, y height, z depth). */
  size: Vector3;
};

function readSize(node: Object3D, fallback: ShowcaseFrame["layout"]): Vector3 {
  const raw = node.userData.size as unknown;
  if (Array.isArray(raw) && raw.length === 3 && raw.every((v) => typeof v === "number")) {
    return new Vector3(raw[0], raw[1], raw[2]);
  }
  return new Vector3(fallback.width, fallback.height, fallback.depth);
}

/** Converts a pose expressed in the scene's parent frame (the diegetic layer's frame) to parent-local. */
export function poseInParent(
  scene: Object3D,
  parent: Object3D,
  position: Vector3,
  quaternion: Quaternion,
): { position: Vector3; quaternion: Quaternion } {
  scene.updateWorldMatrix(true, true);
  parent.updateWorldMatrix(true, false);
  const container = scene.parent?.matrixWorld ?? scene.matrixWorld;
  const world = new Matrix4().compose(position, quaternion, new Vector3(1, 1, 1));
  const local = new Matrix4().copy(parent.matrixWorld).invert().multiply(container).multiply(world);
  const outPosition = new Vector3();
  const outQuaternion = new Quaternion();
  const scale = new Vector3();
  local.decompose(outPosition, outQuaternion, scale);
  return { position: outPosition, quaternion: outQuaternion };
}

/** Finds HIT_showcase_<id>, or builds the same frame from layout.py until the bake writes it. */
export function resolveFrameAnchor(scene: Object3D, frame: ShowcaseFrame): FrameAnchor {
  scene.updateWorldMatrix(true, true);
  const node = scene.getObjectByName(`HIT_showcase_${frame.id}`);
  if (node?.parent) {
    return {
      parent: node.parent,
      position: node.position.clone(),
      quaternion: node.quaternion.clone(),
      size: readSize(node, frame.layout),
    };
  }
  const parent = scene.getObjectByName("ZONE_showcase") ?? scene;
  const start = poseInParent(scene, parent, new Vector3(...frame.layout.position), WALL_QUATERNION);
  return {
    parent,
    position: start.position,
    quaternion: start.quaternion,
    size: new Vector3(frame.layout.width, frame.layout.height, frame.layout.depth),
  };
}
