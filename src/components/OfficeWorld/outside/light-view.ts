import {
  DepthTexture,
  DoubleSide,
  FloatType,
  GreaterEqualCompare,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  Mesh,
  OrthographicCamera,
  RedFormat,
  RenderTarget,
  Scene,
  UnsignedByteType,
  Vector3,
  WebGPUCoordinateSystem,
  type BufferGeometry,
} from "three";
import { MeshBasicNodeMaterial, type Node, type WebGPURenderer } from "three/webgpu";
import { max, smoothstep, step, texture, uniform, vec2, vec4 } from "three/tsl";
import { beyondFar, nearer } from "../render/depth";
import { STREET_Y } from "./layout.ts";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/**
 * The part of the quarter that gets exact shadows, metres, and the height of what throws them. `before` is how far
 * toward the light things outside the area still throw their shadow into it.
 */
export type LitArea = { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly top: number; readonly before?: number };
const AREA: LitArea = { x0: -112, x1: 112, z0: -30, z1: 206, top: 26 };
/** Metres over which the exact shadows fade out at the border of the area. */
const RIM = 10;

/** 1 inside the area with exact shadows, 0 outside. */
export const inArea = (at: V2): F =>
  smoothstep(AREA.x0, AREA.x0 + RIM, at.x)
    .mul(smoothstep(AREA.x1, AREA.x1 - RIM, at.x))
    .mul(smoothstep(AREA.z0, AREA.z0 + RIM, at.y))
    .mul(smoothstep(AREA.z1, AREA.z1 - RIM, at.y));

/**
 * The quarter as the sun or the moon sees it. Neither moves and the houses stand still, so it is drawn only when
 * houses are added. A smaller `area` gives finer shadows.
 */
export class LightView {
  private readonly target: RenderTarget;
  private readonly depth: DepthTexture;
  private readonly camera: OrthographicCamera;
  private readonly scene = new Scene();
  /** Kept for the next drawing: after the start a new material shows only once it is compiled, too late for this. */
  private readonly material: MeshBasicNodeMaterial;
  private readonly borrows: boolean;
  private readonly meshes: Mesh[] = [];
  private readonly matrix = uniform(new Matrix4());
  /** Metres that the whole depth of the picture stands for. */
  private readonly range: number;
  private readonly size: number;
  /** Metres that a pixel covers. */
  private readonly pixel: number;

  /** `like` has drawn before, so that this view can draw at any time. */
  constructor(name: string, to: Vector3, size: number, area: LitArea = AREA, like?: LightView) {
    this.size = size;
    this.material = like?.material ?? new MeshBasicNodeMaterial({ side: DoubleSide });
    this.borrows = like !== undefined;
    if (!like) this.material.colorNode = vec4(1);
    const depth = new DepthTexture(size, size, FloatType);
    depth.name = `${name}, depth`;
    depth.minFilter = depth.magFilter = LinearFilter;
    this.depth = depth;
    this.target = new RenderTarget(size, size, { format: RedFormat, type: UnsignedByteType, depthTexture: depth });
    this.target.texture.name = name;
    this.target.texture.generateMipmaps = false;

    const middle = new Vector3((area.x0 + area.x1) / 2, STREET_Y, (area.z0 + area.z1) / 2);
    const camera = new OrthographicCamera();
    camera.position.copy(middle).addScaledVector(to, 400);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    const reach = { x: 0, y: 0, near: Infinity, far: 0 };
    const corner = new Vector3();
    for (const x of [area.x0, area.x1])
      for (const z of [area.z0, area.z1])
        for (const y of [STREET_Y, STREET_Y + area.top]) {
          corner.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
          reach.x = Math.max(reach.x, Math.abs(corner.x));
          reach.y = Math.max(reach.y, Math.abs(corner.y));
          reach.near = Math.min(reach.near, -corner.z);
          reach.far = Math.max(reach.far, -corner.z);
        }
    camera.left = -reach.x;
    camera.right = reach.x;
    camera.top = reach.y;
    camera.bottom = -reach.y;
    camera.near = reach.near - (area.before ?? 2);
    camera.far = reach.far + 2;
    camera.updateProjectionMatrix();
    this.range = camera.far - camera.near;
    this.pixel = (2 * Math.max(reach.x, reach.y)) / size;
    this.camera = camera;
  }

  draw(renderer: WebGPURenderer, geometries: readonly BufferGeometry[]): void {
    const { camera, target, scene, meshes, material } = this;
    for (const [i, geometry] of geometries.entries()) {
      if (!meshes[i]) {
        meshes[i] = new Mesh(geometry, material);
        meshes[i].frustumCulled = false;
        scene.add(meshes[i]);
      }
      meshes[i].geometry = geometry;
    }
    const { reversedDepthBuffer } = renderer;
    this.depth.compareFunction = reversedDepthBuffer ? GreaterEqualCompare : LessEqualCompare;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    // Clip space runs from 0 to 1 there, and from -1 to 1 elsewhere.
    const isHalf = camera.coordinateSystem === WebGPUCoordinateSystem || reversedDepthBuffer;
    this.matrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, isHalf ? 1 : 0.5, isHalf ? 0 : 0.5, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse);
  }

  /**
   * Share of the light that reaches a place, soft over two pixels. `loose` keeps a rough surface out of its own shadow.
   * Call it outside every branch of the shader.
   */
  reaches(at: V3, n: V3, loose = 1): F {
    const off = this.pixel * 1.1 * loose;
    const p = this.matrix.mul(vec4(at.add(n.mul(off)), 1)).xyz.toVar();
    const uv = vec2(p.x, p.y.oneMinus()).toVar();
    const z = nearer(p.z, off / this.range).toVar();
    const read = (x: number, y: number): F => texture(this.depth, uv.add(vec2(x, y).div(this.size))).compare(z) as unknown as F;
    const sum = read(0, 0).add(read(-1.1, -0.5)).add(read(0.5, -1.1)).add(read(1.1, 0.5)).add(read(-0.5, 1.1)).mul(0.2);
    const beyond = max(max(step(p.x, 0), step(1, p.x)), max(step(p.y, 0), step(1, p.y)));
    return max(sum, max(beyond, beyondFar(p.z)));
  }

  dispose(): void {
    this.target.dispose();
    this.depth.dispose();
    if (!this.borrows) this.material.dispose();
  }
}
