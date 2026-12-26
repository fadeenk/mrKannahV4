import { ClampToEdgeWrapping, Color, CustomBlending, DoubleSide, HalfFloatType, LinearFilter, MaxEquation, OneFactor, OrthographicCamera, RedFormat, RenderTarget, Scene, Vector3, Vector4, type BufferGeometry } from "three";
import { Mesh, NodeMaterial, type Node, type WebGPURenderer } from "three/webgpu";
import { abs, attribute, dot, float, floor, Fn, instanceIndex, mix, positionGeometry, smoothstep, step, texture, uniformArray, varying, vec2, vec3, vec4 } from "three/tsl";
import { PART, cross, unit, type P3 } from "./court-writer.ts";
import { hash2 } from "./rooms";

type F = Node<"float">;
type V3 = Node<"vec3">;

/**
 * How much of the sky each place of the court sees. The building is drawn once from six sides of the sky into one
 * picture of heights, and a surface compares its own height with what stands around it there.
 */

const dot3 = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Directions to six patches of the sky, about even over the half sphere, and how much each counts. None runs along a
 * wall, whose edge would become a long stair in the picture.
 */
const PATCHES: readonly { to: P3; share: number }[] = [
  ...[9, 81, 153, 225, 297].map((turn) => {
    const [a, up] = [(turn / 180) * Math.PI, 0.72];
    const flat = Math.sqrt(1 - up * up);
    return { to: [Math.cos(a) * flat, up, Math.sin(a) * flat] as P3, share: 0.165 };
  }),
  { to: unit([0.03, 1, 0.04]), share: 0.175 },
];
const [ACROSS, DOWN] = [3, 2];
/** Edge of one drawing, pixels. */
const SIZE = 640;

export type Box = { min: P3; max: P3 };

export class CourtSky {
  private readonly target = new RenderTarget(SIZE * ACROSS, SIZE * DOWN, { format: RedFormat, type: HalfFloatType, depthBuffer: false });
  private readonly ways;
  private readonly mesh: Mesh;

  constructor({ min, max }: Box) {
    const t = this.target.texture;
    t.name = "court from the sky";
    t.generateMipmaps = false;
    t.minFilter = t.magFilter = LinearFilter;
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    this.ways = PATCHES.map(({ to }) => {
      const across = unit(cross([0, 1, 0], to));
      const up = cross(to, across);
      const ends = (axis: P3): [number, number] => {
        const all = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => dot3(axis, [k & 1 ? max[0] : min[0], k & 2 ? max[1] : min[1], k & 4 ? max[2] : min[2]]));
        return [Math.min(...all), Math.max(...all)];
      };
      const [a, b] = [ends(across), ends(up)];
      const [ka, kb] = [1 / (a[1] - a[0]), 1 / (b[1] - b[0])];
      return {
        across: new Vector4(across[0] * ka, across[1] * ka, across[2] * ka, -a[0] * ka),
        up: new Vector4(up[0] * kb, up[1] * kb, up[2] * kb, -b[0] * kb),
        // How far over the ground, along the way to the sky. Small numbers keep it exact, and the ground is one flat
        // tone. It counts from 1 on, so that 0 is a place where nothing stands.
        height: new Vector4(0, 1 / to[1], 0, 1 - min[1] / to[1]),
        to: new Vector3(...to),
        metre: [ka, kb] as const,
      };
    });
    this.mesh = new Mesh(undefined, this.material());
    this.mesh.frustumCulled = false;
    (this.mesh as unknown as { count: number }).count = PATCHES.length;
  }

  private material(): NodeMaterial {
    const table = uniformArray<"vec4">(this.ways.flatMap(({ across, up, height }) => [across, up, height]), "vec4");
    const row = (k: number): Node<"vec4"> => table.element(instanceIndex.mul(3).add(k)) as unknown as Node<"vec4">;
    const m = new NodeMaterial();
    m.name = "court from the sky";
    m.side = DoubleSide;
    m.depthTest = m.depthWrite = false;
    // The highest of all that lies on a pixel stays, without a depth buffer.
    m.transparent = true;
    m.blending = CustomBlending;
    m.blendEquation = MaxEquation;
    m.blendSrc = m.blendDst = OneFactor;
    const p = vec4(positionGeometry, 1);
    const height = varying(dot(p, row(2)));
    // The round tiles of a roof would cut the edge of its shade into scallops; the bed under them is enough.
    const isRound = varying(step(attribute<"vec4">("info", "vec4").x.mul(255).sub(PART.clay).abs(), 0.5).mul(step(0.9, attribute<"vec4">("tone", "vec4").w)).mul(step(attribute<"vec4">("normal", "vec4").y, 0.985)));
    m.vertexNode = Fn(() => {
      const uv = vec2(dot(p, row(0)), dot(p, row(1)));
      const tile = vec2(float(instanceIndex.mod(ACROSS)), floor(float(instanceIndex).div(ACROSS)));
      const at = uv.add(tile).div(vec2(ACROSS, DOWN)).toVar();
      return vec4(at.x.mul(2).sub(1), at.y.mul(-2).add(1), 0.5, 1);
    })();
    const part = varying(attribute<"vec4">("info", "vec4").x.mul(255));
    const cell = varying(attribute<"vec2">("cell", "vec2"));
    m.fragmentNode = Fn(() => {
      // Half of a sheet of leaves is air.
      const leaf = step(part.sub(PART.leaves).abs(), 0.5);
      const gap = step(hash2(floor(cell.mul(5))), 0.5).mul(leaf);
      return vec4(height.mul(gap.oneMinus()).mul(step(isRound, 0.5)), 0, 0, 1);
    })();
    return m;
  }

  /**
   * Draws the building from all six sides in one draw. Once the page runs, it leaves out what wears a shader that it
   * does not know yet: so this first draws anything of the same make while the page still starts.
   */
  draw(renderer: WebGPURenderer, geometry: BufferGeometry): void {
    this.mesh.geometry = geometry;
    const [camera, scene] = [new OrthographicCamera(), new Scene()];
    scene.add(this.mesh);
    const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new Color() as never).clone(), alpha: renderer.getClearAlpha() };
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before.target);
    renderer.setClearColor(before.color as never, before.alpha);
  }

  /** Share of the sky that a place sees, 0 to 1. `n` is the way its surface looks. */
  open(at: V3, n: V3): F {
    return Fn(() => {
      const [sum, all] = [float(0).toVar(), float(0).toVar()];
      const steps = [[0.5, 0.16], [-0.12, 0.52], [-0.52, -0.1], [0.14, -0.5]] as const;
      this.ways.forEach(({ across, up, height, to, metre }, k) => {
        const toward = dot(n, vec3(to.x, to.y, to.z)).toVar();
        // A wall that looks past this patch is one line in its picture: read well before that line, or it comes out in stripes.
        const from = vec4(at.add(n.mul(smoothstep(0.32, 0.08, abs(toward)).mul(0.5).add(0.14))), 1).toVar();
        const uv = vec2(dot(from, vec4(across.x, across.y, across.z, across.w)), dot(from, vec4(up.x, up.y, up.z, up.w)));
        const mine = dot(from, vec4(height.x, height.y, height.z, height.w)).toVar();
        const tile = vec2(k % ACROSS, Math.floor(k / ACROSS));
        // A patch of the sky behind the surface gives it no light.
        const faces = toward.mul(0.6).add(0.4).max(0.02).mul(PATCHES[k].share);
        const seen = float(0).toVar();
        for (const [a, b] of steps) {
          const there = uv.add(vec2(a * metre[0], b * metre[1])).clamp(0.002, 0.998).add(tile).div(vec2(ACROSS, DOWN));
          const gap = texture(this.target.texture, there).level(float(0)).r.sub(mine);
          // Something far before a wall takes less of the sky than the edge of a hole does.
          seen.addAssign(smoothstep(0.06, 0.34, gap).mul(mix(1, 0.72, smoothstep(2, 9, gap))).oneMinus());
        }
        sum.addAssign(seen.mul(faces));
        all.addAssign(faces);
      });
      return sum.div(all.mul(steps.length));
    })();
  }

  dispose(): void {
    this.target.dispose();
    (this.mesh.material as NodeMaterial).dispose();
  }
}
