import {
  DepthTexture,
  FloatType,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  MathUtils,
  NearestFilter,
  RenderTarget,
  UnsignedByteType,
  Vector2,
  type Object3D,
  type Scene,
  type TextureDataType,
} from "three";
import { NodeMaterial, QuadMesh, type Node, type TextureNode, type WebGPURenderer } from "three/webgpu";
import {
  abs,
  exp,
  float,
  Fn,
  fract,
  getViewPosition,
  If,
  interleavedGradientNoise,
  max,
  min,
  mix,
  screenCoordinate,
  screenUV,
  select,
  smoothstep,
  sRGBTransferOETF,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { agx } from "./agx";
import { marchAir, type AirLight } from "./air";
import { smoothEdges } from "./edges";
import { enlarged } from "./enlarge";
import type { LensCamera } from "./lens.ts";
import type { Levels } from "./levels";
import { compileInto } from "./renderer";
import type { Ease } from "./steps.ts";

type F = Node<"float">;
type V2 = Node<"vec2">;

export type PipelineOptions = {
  /** Samples along each view ray for the lamp's beam. */
  airSteps: number;
  /** Size of the air pass against the screen. */
  airScale: number;
  samples: number;
  /** 1 smooths the edges of the finished picture, and enlarges it here where it is smaller than the canvas. */
  fine: number;
};

/** Just under the largest number that a half float holds. */
const LARGEST = 65_000;
/** A sharp highlight of a lamp can be far brighter; one pixel of it would shine like a star. */
const BRIGHTEST = 500;
/** Size of the bloom against the picture, as three has it. */
const GLOW_SCALE = 0.5;
/** Pixels around the part that shows, for the steps that look at their neighbours. */
const RIM = 16;
/** Size of the lit air against its usual size where the device needs time, and the frames in which the air comes and goes. */
const EASED_AIR = 0.7;
const AIR_FADE = 40;

function target(name: string, { depth = false, samples = 0, type = HalfFloatType as TextureDataType } = {}): RenderTarget {
  const t = new RenderTarget(1, 1, { type, samples, depthBuffer: depth });
  t.texture.name = name;
  t.texture.generateMipmaps = false;
  t.texture.minFilter = t.texture.magFilter = LinearFilter;
  if (depth) {
    t.depthTexture = new DepthTexture(1, 1, FloatType);
    t.depthTexture.minFilter = t.depthTexture.magFilter = NearestFilter;
  }
  return t;
}

function pass(name: string, output: Node): QuadMesh {
  const m = new NodeMaterial();
  m.name = name;
  m.fragmentNode = output;
  m.depthTest = m.depthWrite = false;
  return new QuadMesh(m);
}

/**
 * One frame: the scene in linear light, the lit air at a lower size, bloom, then exposure, AgX, vignette and
 * grain. Every step is TSL, so WebGPU and WebGL2 run the same code.
 */
export class Pipeline {
  private readonly sceneTarget: RenderTarget;
  private readonly airTarget = target("air");
  private readonly blurTarget = target("air blur");
  private readonly smoothTarget = target("air smooth");
  /** The finished picture, before and after its edges are smooth. */
  private readonly finished = target("finished", { type: UnsignedByteType });
  private readonly smoothed = target("smoothed", { type: UnsignedByteType });
  private readonly texel = uniform(new Vector2());
  private readonly projectionInverse;
  private readonly cameraWorld;
  private readonly cameraAt;
  private readonly pixel = uniform(new Vector2());
  private readonly drawn = uniform(new Vector2());
  /** 1 when every pixel of the canvas has one of the picture and nothing bends it. */
  private readonly whole = uniform(1);
  /** The canvas in such a picture: its size, and where it begins. */
  private readonly part = uniform(new Vector2(1, 1));
  private readonly from = uniform(new Vector2());
  /** The lens: half the picture across as a tangent, its bend, how much farther the flat picture reaches, and its middle. */
  private readonly across = uniform(1);
  private readonly bend = uniform(0);
  private readonly over = uniform(1);
  private readonly middle = uniform(new Vector2(0.5, 0.5));
  private readonly passes: QuadMesh[] = [];
  private readonly glow: ReturnType<typeof bloom>;
  private readonly frame = uniform(0);
  private readonly size = new Vector2();
  private readonly airOn: boolean;
  private readonly airShare = uniform(1);
  private airSize = 0;
  /** Whether the picture gets its size from the canvas in a pass of its own. */
  readonly fine: boolean;
  private ease: Ease = 0;

  constructor(
    private readonly renderer: WebGPURenderer,
    private readonly scene: Scene,
    private readonly camera: LensCamera,
    private readonly levels: Levels,
    air: AirLight,
    private readonly options: PipelineOptions,
  ) {
    this.airOn = options.airSteps > 0;
    this.fine = options.fine > 0;
    this.sceneTarget = target("scene", { depth: true, samples: options.samples > 1 ? options.samples : 0 });
    this.projectionInverse = uniform(camera.projectionMatrixInverse);
    this.cameraWorld = uniform(camera.matrixWorld);
    this.cameraAt = uniform(camera.position);
    const depth = this.sceneTarget.depthTexture;
    if (!depth) throw new Error("Pipeline: the scene target has no depth texture");

    const viewAt = (at: V2) => getViewPosition(at, texture(depth, at).r, this.projectionInverse);

    // Air: colour in rgb, distance to the surface in a, for the blur and the upsampling.
    const jitter = fract(interleavedGradientNoise(screenCoordinate.xy).add(this.frame.mul(0.61803)));
    const airNode = Fn(() => {
      const view = viewAt(uv()).toVar();
      const world = this.cameraWorld.mul(vec4(view, 1)).xyz;
      const lit = marchAir(air, levels, {
        cameraAt: vec3(this.cameraAt),
        pixel: float(jitter),
        steps: options.airSteps,
      })(world);
      return vec4(lit, view.z.negate());
    })();
    const blur = (source: RenderTarget, dir: V2) =>
      Fn(() => {
        const middle = texture(source.texture, uv()).toVar();
        const sum = vec3(middle.rgb).toVar();
        const total = float(1).toVar();
        for (const step of [-3, -2, -1, 1, 2, 3]) {
          const s = texture(source.texture, uv().add(dir.mul(this.texel).mul(step))).toVar();
          const near = exp(abs(s.a.sub(middle.a)).mul(-6).div(middle.a.mul(0.2).add(0.05)));
          const w = near.mul(Math.exp(-(step * step) / 7));
          sum.addAssign(s.rgb.mul(w));
          total.addAssign(w);
        }
        return vec4(sum.div(total), middle.a);
      })();

    this.passes.push(
      pass("air", airNode),
      pass("air blur x", blur(this.airTarget, vec2(1, 0))),
      pass("air blur y", blur(this.blurTarget, vec2(0, 1))),
    );

    /** The low-size air at full size, without light leaking over the edge of what stands in front. */
    const airAt = Fn(([at, distance]: [V2, F]) => {
      const sum = vec3(0).toVar();
      const total = float(1e-5).toVar();
      for (const [x, y] of [
        [-0.5, -0.5],
        [0.5, -0.5],
        [-0.5, 0.5],
        [0.5, 0.5],
      ]) {
        const s = texture(this.smoothTarget.texture, at.add(this.texel.mul(vec2(x, y)))).toVar();
        const w = exp(abs(s.a.sub(distance)).mul(-8).div(distance.mul(0.25).add(0.04))).add(1e-4);
        sum.addAssign(s.rgb.mul(w));
        total.addAssign(w);
      }
      return sum.div(total);
    });

    // A pixel that is infinite or not a number counts as black, or the bloom would spread it over the whole picture.
    const sceneAt = (at: V2) => {
      const drawn = texture(this.sceneTarget.texture, at).rgb.toVar();
      return select(max(drawn.r, max(drawn.g, drawn.b)).lessThan(LARGEST), min(drawn, BRIGHTEST), vec3(0));
    };
    // What is out of sight may be old.
    this.glow = bloom(vec4(Fn(() => sceneAt(uv().clamp(levels.seenFrom, levels.seenTo)))(), 1), 0.42, 0.62, 0.85);
    /** Where the flat picture has what the visitor sees at a place: `flatOf` in lens.ts. */
    const flat = Fn(([seen]: [V2]) => {
      const { bend } = this;
      const off = seen.sub(this.middle).toVar();
      const k = off.x.mul(2).mul(this.across).div(bend.add(1)).pow2().toVar();
      const cos = k.mul(bend.mul(bend).oneMinus()).add(1).sqrt().sub(k.mul(bend)).div(k.add(1)).toVar();
      return off.mul(bend.add(cos)).div(bend.add(1).mul(cos).mul(this.over)).add(this.middle);
    });
    const finish = Fn(() => {
      const at = (this.fine ? uv() : flat(uv())).toVar();
      const distance = viewAt(at).z.negate();
      const light = sceneAt(at).add((this.glow as unknown as { getTextureNode: () => TextureNode }).getTextureNode().sample(at).rgb).toVar();
      if (this.airOn) light.addAssign(airAt(at, distance).mul(this.airShare));
      const fromMiddle = (this.fine ? uv().sub(0.5).mul(this.over) : screenUV.sub(0.5)).length();
      light.mulAssign(float(1).sub(smoothstep(0.38, 0.86, fromMiddle).mul(0.28)));
      const mapped = agx(max(light.mul(levels.exposure), vec3(0)));
      const shown = (sRGBTransferOETF(mapped) as Node<"vec3">).toVar();
      // Film grain, strongest in the middle greys. The dark keeps just enough of it to hide the steps of eight bits: more
      // would make the stars tremble.
      const seed = screenCoordinate.xy.add(vec2(this.frame.mul(37.7), this.frame.mul(17.3)));
      const grain = fract(seed.x.mul(12.9898).add(seed.y.mul(78.233)).sin().mul(43758.5453)).sub(0.5);
      const coarse = mix(0.006, 0.02, smoothstep(0.2, 0.6, max(shown.r, max(shown.g, shown.b))));
      return vec4(shown.add(grain.mul(coarse)), 1);
    })();
    const shown = Fn(() => {
      const picture = this.smoothed.texture;
      const color = vec4(0).toVar();
      If(this.whole.greaterThan(0.5), () => {
        color.assign(texture(picture, uv().mul(this.part).add(this.from)));
      }).Else(() => {
        color.assign(enlarged(picture, flat(uv()), this.drawn));
      });
      return color;
    })();
    this.passes.push(
      pass("finish", finish),
      pass("edges", smoothEdges(this.finished.texture, this.pixel)),
      pass("show", shown),
    );
  }

  /**
   * `share` of the canvas's width and height is drawn. Only a fine picture can be smaller than its canvas. A whole one has room
   * for what the lens shows outdoors, so that its middle keeps the canvas's own pixels there: `lens.spare` says so.
   */
  setSize(width: number, height: number, share = 1, ease: Ease = 0): void {
    const { lens } = this.camera;
    const sized = (side: number): number =>
      lens.spare ? side + 2 * Math.round((side * (lens.overOutdoors - 1)) / 2) : Math.max(1, Math.round(side * share));
    const [w, h] = [sized(width), sized(height)];
    this.part.value.set(width / w, height / h);
    this.ease = ease;
    if (this.size.x !== w || this.size.y !== h) {
      this.size.set(w, h);
      this.sceneTarget.setSize(w, h);
      if (this.fine) {
        this.finished.setSize(w, h);
        this.smoothed.setSize(w, h);
        this.pixel.value.set(1 / w, 1 / h);
        this.drawn.value.set(w, h);
      }
      this.airSize = 0;
    }
    // The bloom measures the canvas and not the picture.
    this.glow.setResolutionScale((GLOW_SCALE * w) / width);
    const airSize = this.options.airScale * (ease > 0 ? EASED_AIR : 1);
    if (this.airSize === airSize) return;
    this.airSize = airSize;
    for (const t of [this.airTarget, this.blurTarget, this.smoothTarget])
      t.setSize(Math.max(1, Math.round(w * airSize)), Math.max(1, Math.round(h * airSize)));
    this.texel.value.set(1 / this.airTarget.width, 1 / this.airTarget.height);
  }

  /** Gets a model ready to be drawn, so that the flight does not stop when it joins the scene. */
  prepare(root: Object3D): Promise<void> {
    return compileInto(this.sceneTarget, this.renderer, root, this.camera, this.scene);
  }

  /** Draws the scene alone, which also draws the lamp's shadow map that the air reads. */
  renderScene(): void {
    this.renderer.setRenderTarget(this.sceneTarget);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
  }

  /** `still` keeps the grain where it is, for a visitor who asked for less motion. */
  render(still = false): void {
    this.frame.value = still ? 0 : (this.frame.value + 1) % 64;
    this.cameraAt.value.setFromMatrixPosition(this.camera.matrixWorld);
    const { lens, aspect } = this.camera;
    this.across.value = lens.tall * aspect;
    this.bend.value = lens.bend;
    this.over.value = lens.over;
    // Places in a texture count from the top.
    const { x, y } = this.camera.middle(this.middle.value);
    this.middle.value.set(0.5 + x / 2, 0.5 - y / 2);
    this.whole.value = lens.spare && lens.bend === 0 ? 1 : 0;
    this.skipUnseen(lens.seen);
    this.renderScene();
    // By day most of the room is bright; the night's bloom would lay a veil over it.
    const night = this.levels.night.value;
    this.glow.strength.value = MathUtils.lerp(0.12, 0.42, night);
    this.glow.threshold.value = MathUtils.lerp(1.7, 0.85, night);
    this.airShare.value = MathUtils.clamp(this.airShare.value + (this.ease > 1 ? -1 : 1) / AIR_FADE, 0, 1);
    const [air, blurX, blurY, finish, edges, show] = this.passes;
    const steps: [QuadMesh, RenderTarget | null][] =
      this.fine ? [[finish, this.finished], [edges, this.smoothed], [show, null]] : [[finish, null]];
    if (this.airOn && this.airShare.value > 0)
      steps.unshift([air, this.airTarget], [blurX, this.blurTarget], [blurY, this.smoothTarget]);
    // The last pass writes finished sRGB values, so the renderer must not encode them again.
    const { outputColorSpace } = this.renderer;
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    for (const [quad, to] of steps) {
      this.renderer.setRenderTarget(to);
      quad.render(this.renderer);
    }
    this.renderer.setRenderTarget(null);
    this.renderer.outputColorSpace = outputColorSpace;
  }

  /** Leaves out the rim of the flat picture that the lens does not show. */
  private skipUnseen(seen: number): void {
    const { value: middle } = this.middle;
    const [from, to] = [this.levels.seenFrom.value, this.levels.seenTo.value];
    from.copy(middle).multiplyScalar(1 - seen);
    to.set(1, 1).sub(middle).multiplyScalar(seen).add(middle);
    const { x: w, y: h } = this.size;
    this.from.value.set(Math.round(from.x * w) / w, Math.round(from.y * h) / h);
    for (const t of [this.sceneTarget, this.airTarget, this.blurTarget, this.smoothTarget, this.finished, this.smoothed]) {
      t.scissorTest = seen < 1;
      const x = Math.max(0, Math.floor(from.x * t.width) - RIM);
      const y = Math.max(0, Math.floor(from.y * t.height) - RIM);
      const right = Math.min(t.width, Math.ceil(to.x * t.width) + RIM);
      const foot = Math.min(t.height, Math.ceil(to.y * t.height) + RIM);
      t.scissor.set(x, y, right - x, foot - y);
    }
  }

  dispose(): void {
    for (const p of this.passes) (p.material as NodeMaterial).dispose();
    for (const t of [this.sceneTarget, this.airTarget, this.blurTarget, this.smoothTarget, this.finished, this.smoothed]) t.dispose();
    this.glow.dispose();
  }
}
