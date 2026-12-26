import { readFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry, Mesh, Vector3, type Object3D } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Collider } from "../sim/collider.ts";

/** For tests: what the visitor can bump into in a model file, read without a browser. */

const ROOT = new URL("../../../../", import.meta.url);
/** The same parts that scene/room-model.ts leaves out. */
const NO_COLLISION = /DisplayGlass|CapsLock|LEDDiffuser|Backlight|_Keys|RedLight|GreenLight/;

type Json = Record<string, unknown> & { materials?: Record<string, unknown>[] };

/** The file without its pictures, which only a browser can decode. */
function withoutPictures(file: Uint8Array): ArrayBuffer {
  const length = new DataView(file.buffer, file.byteOffset).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + length))) as Json;
  for (const key of ["textures", "images", "samplers"]) delete json[key];
  json.materials = json.materials?.map(({ name }) => ({ name }));
  const used = (json.extensionsUsed as string[] | undefined)?.filter((e) => /meshopt|quantization/.test(e));
  json.extensionsUsed = json.extensionsRequired = used ?? [];
  const text = new TextEncoder().encode(JSON.stringify(json));
  // A chunk is a whole number of words, filled up with spaces.
  const size = Math.ceil(text.length / 4) * 4;
  const rest = file.subarray(20 + length);
  const whole = new Uint8Array(20 + size + rest.length).fill(0x20);
  whole.set(file.subarray(0, 20));
  whole.set(text, 20);
  whole.set(rest, 20 + size);
  const head = new DataView(whole.buffer);
  head.setUint32(8, whole.length, true);
  head.setUint32(12, size, true);
  return whole.buffer;
}

function triangles(mesh: Mesh): BufferGeometry {
  const from = mesh.geometry.getAttribute("position");
  const out = new Float32Array(from.count * 3);
  const p = new Vector3();
  for (let i = 0; i < from.count; i++) p.fromBufferAttribute(from, i).applyMatrix4(mesh.matrixWorld).toArray(out, i * 3);
  const made = new BufferGeometry().setAttribute("position", new BufferAttribute(out, 3));
  const { index } = mesh.geometry;
  return made.setIndex(index ? Array.from(index.array) : Array.from({ length: from.count }, (_, i) => i));
}

function moves(node: Object3D | null): boolean {
  return node !== null && (/^DYN_(ball|clock)/.test(node.name) || moves(node.parent));
}

/** Everything in a model file. `path` starts at the folder of the Repo. */
export async function loadScene(path: string): Promise<Object3D> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(withoutPictures(new Uint8Array(readFileSync(new URL(path, ROOT)))), "");
  scene.updateMatrixWorld(true);
  return scene;
}

export async function loadSolid(path: string): Promise<Collider> {
  const scene = await loadScene(path);
  const parts: BufferGeometry[] = [];
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const material = node.material as { name: string };
    if (!moves(node) && !NO_COLLISION.test(material.name) && !NO_COLLISION.test(node.name)) parts.push(triangles(node));
  });
  return new Collider(mergeGeometries(parts));
}
