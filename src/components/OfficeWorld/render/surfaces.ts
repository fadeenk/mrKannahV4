import {
  AdditiveBlending,
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  RGBAFormat,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
} from "three";
import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, type Node } from "three/webgpu";
import {
  cameraViewMatrix,
  clamp,
  dot,
  float,
  Fn,
  materialColor,
  materialReference,
  materialRoughness,
  max,
  mix,
  normalViewGeometry,
  normalWorld,
  normalWorldGeometry,
  positionView,
  positionWorld,
  smoothstep,
  step,
  texture,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { EMITTER_STRENGTH } from "@site/src/data/office-scene";
import { BALL_RADIUS, type LightmapKind } from "@site/src/data/office-world";
import { orbLightAt } from "../hunt/orb-light";
import { DETAIL_TILE, detailFor, detailTexture } from "./detail";
import type { Levels } from "./levels";
import { DiffuseLightNode, ReflectedLightNode } from "./light-nodes";
import { decodeLight, lightAnywhere, type Outdoors, type ProbeGrid, type RoomReflections } from "./room-light";

type V3 = Node<"vec3">;
type F = Node<"float">;

/** "lamp" burns in the source material's own emission by night. */
export type EmitterKind = "led" | "monitor" | "inlay" | "gallery" | "lamp";

/** Outer face of the window's frame; the balcony begins past it. */
const ROOM_ENDS = 0.17;
const LUMA = vec3(0.2126, 0.7152, 0.0722);
/** Lightmap units in which a normal bright wall sits; darker places mirror less of the bright room. */
const FULL_REFLECTION = 0.3;
/** Warm level of the gallery bar's diffuser at night. */
const GALLERY = [1, 0.76, 0.48] as const;
const GALLERY_STRENGTH = 7;

/** 1x1 black stand-in on UV1: it holds a lightmap slot until its atlas loads. */
function blankLightmap(): Texture {
  const t = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, RGBAFormat);
  t.colorSpace = NoColorSpace;
  t.channel = 1;
  // The filters of a real lightmap: on WebGPU the sampler made for this texture stays when the lightmap arrives.
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * One stand-in for each slot: three joins two slots of a shader that hold the same texture while it is built, and
 * the night would then show the light of the day for good.
 */
const blankLightmaps = (): Record<LightmapKind, Texture> => ({
  day: blankLightmap(),
  night: blankLightmap(),
  glow: blankLightmap(),
});

/** Share of the sky that a sphere hides from a surface; exact for a sphere above the horizon. */
const hiddenBySphere = Fn(([centre, radius]: [V3, F]) => {
  const to = centre.sub(positionWorld).toVar();
  const d2 = max(dot(to, to), radius.mul(radius)).toVar();
  const facing = clamp(dot(normalWorld, to).div(d2.sqrt()), 0, 1);
  return facing.mul(radius.mul(radius)).div(d2);
});

/** Fine structure of a surface, laid over it along the room's axes. */
type Structure = { normal: V3; color: Node<"vec4">; roughness: F };

type SurfaceLight = { diffuse: DiffuseLightNode; mirror: ReflectedLightNode };

/** A surface of the static room: light from its lightmap, reflections from the room capture. */
export class BakedSurface extends MeshStandardNodeMaterial {
  nightMap: Texture;
  glowMap: Texture;
  detailLayer = 1;
  detailScale = 1;
  detailBump = 1;
  detailTone = 1;
  detailTurn = 1;
  private readonly _light: SurfaceLight;

  constructor(light: SurfaceLight, structure: Structure, blank: Record<LightmapKind, Texture>) {
    super();
    this._light = light;
    this.normalNode = structure.normal;
    this.colorNode = structure.color;
    this.roughnessNode = structure.roughness;
    this.lightMap = blank.day;
    this.nightMap = blank.night;
    this.glowMap = blank.glow;
  }

  setupLightMap(): never {
    return this._light.diffuse as never;
  }

  setupEnvironment(): never {
    return this._light.mirror as never;
  }
}

/**
 * A thing that rests somewhere until it is used: a card, a book. At rest it wears its lightmap; away from its
 * place it takes the probe light. `Surfaces.loosen` moves it between the two.
 */
export class RestingSurface extends MeshStandardNodeMaterial {
  nightMap: Texture;
  glowMap: Texture;
  /** 0 at rest, 1 away. */
  loose = 0;
  private readonly _light: SurfaceLight;

  constructor(light: SurfaceLight, blank: Record<LightmapKind, Texture>) {
    super();
    this._light = light;
    this.lightMap = blank.day;
    this.nightMap = blank.night;
    this.glowMap = blank.glow;
  }

  setupLightMap(): never {
    return this._light.diffuse as never;
  }

  setupEnvironment(): never {
    return this._light.mirror as never;
  }
}

/** A thing that moves, or a metal: light from the probe grid, reflections from the room capture. */
export class ProbeLitSurface extends MeshPhysicalNodeMaterial {
  private readonly _light: SurfaceLight;

  constructor(light: SurfaceLight) {
    super();
    this._light = light;
  }

  setupLightMap(): never {
    return this._light.diffuse as never;
  }

  setupEnvironment(): never {
    return this._light.mirror as never;
  }
}

/** Every material of the world, built on shared nodes so that they compile to a handful of programs. */
export class Surfaces {
  private readonly blank = blankLightmaps();
  private readonly detail = detailTexture();
  private readonly structure = this.fineStructure();
  private readonly baked: SurfaceLight;
  private readonly probed: SurfaceLight;
  private readonly resting: SurfaceLight;
  private readonly glass: SurfaceLight;
  private readonly emitters: Record<EmitterKind, V3>;
  private readonly byKey = new Map<string, BakedSurface | RestingSurface | ProbeLitSurface>();
  private readonly atlases = new Map<string, (BakedSurface | RestingSurface)[]>();

  constructor(
    private readonly levels: Levels,
    grid: ProbeGrid,
    reflections: RoomReflections,
    outdoors: Outdoors,
  ) {
    const slot = (name: string): V3 => (materialReference(name, "texture") as unknown as Node<"vec4">).rgb;
    const extra = this.liveLight();
    const seen = mix(1, levels.roomSeen.mul(levels.house), step(positionWorld.z, ROOM_ENDS));
    const lightmap = decodeLight(levels, slot("lightMap"), slot("nightMap"), slot("glowMap")).mul(seen);
    const shade = float(1)
      .sub(hiddenBySphere(levels.ball, float(BALL_RADIUS)))
      .mul(float(1).sub(hiddenBySphere(levels.drone, float(0.05)).mul(0.7)));
    this.baked = this.light(lightmap.mul(shade), extra, reflections);

    const probe = lightAnywhere(grid, levels, outdoors)(positionWorld.add(normalWorld.mul(0.03)), normalWorld);
    this.probed = this.light(probe, extra, reflections);
    const away = materialReference("loose", "float") as unknown as F;
    this.resting = this.light(mix(lightmap.mul(shade), probe, away), extra, reflections);
    this.glass = {
      diffuse: new DiffuseLightNode(vec3(0)),
      mirror: new ReflectedLightNode(reflections.sample),
    };

    this.emitters = {
      led: levels.strips.mul(EMITTER_STRENGTH.led).mul(levels.led),
      inlay: levels.strips.mul(EMITTER_STRENGTH.inlay).mul(levels.led),
      monitor: levels.strips.mul(EMITTER_STRENGTH.monitor).mul(levels.monitor),
      gallery: vec3(...GALLERY).mul(GALLERY_STRENGTH).mul(levels.night),
      lamp: vec3(materialReference("emissive", "color") as unknown as V3)
        .mul(materialReference("emissiveIntensity", "float") as unknown as F)
        .mul(levels.night),
    };
  }

  private light(room: V3, extra: V3, reflections: RoomReflections): SurfaceLight {
    const occlusion = smoothstep(0, FULL_REFLECTION, dot(room, LUMA)).mul(0.92).add(0.08);
    return {
      diffuse: new DiffuseLightNode(room.add(extra).mul(Math.PI)),
      mirror: new ReflectedLightNode(reflections.sample, occlusion),
    };
  }

  /** Bumps, tone and roughness from the detail texture, projected along the axis the surface faces. */
  private fineStructure(): Structure {
    const number = (name: string): F => materialReference(name, "float") as unknown as F;
    const facing = normalWorldGeometry.abs();
    const alongX = step(facing.y, facing.x).mul(step(facing.z, facing.x));
    const alongY = float(1).sub(alongX).mul(step(facing.z, facing.y));
    // The two room axes that lie in the surface.
    const across = mix(vec3(1, 0, 0), vec3(0, 0, 1), alongX);
    const up = mix(vec3(0, 1, 0), vec3(0, 0, 1), alongY);
    const p = vec2(dot(positionWorld, across), dot(positionWorld, up)).mul(number("detailScale")).div(DETAIL_TILE);
    const turned = step(1.5, number("detailTurn"));
    const at = mix(p.yx, p, turned);
    const texel = texture(this.detail, at).depth(number("detailLayer").sub(1).add(0.5).toInt());
    const slope = texel.xy.mul(2).sub(1).mul(number("detailBump"));
    const flat = mix(slope.yx, slope, turned);
    const bumped = across.mul(flat.x).add(up.mul(flat.y));
    // The structure fades where the screen can no longer show it, so it does not shimmer.
    const near = smoothstep(4.5, 1.2, positionView.length());
    // Not transformDirection: it divides by the length, which is zero where the structure is flat.
    const normal = normalViewGeometry.add(cameraViewMatrix.mul(vec4(bumped, 0)).xyz.mul(near));
    const tone = texel.z.sub(0.5).mul(number("detailTone")).mul(near);
    const base = vec4(materialColor as unknown as Node<"vec4">);
    return {
      normal: vec3(normal.normalize()),
      color: vec4(base.rgb.mul(tone.add(1)), base.a),
      roughness: clamp(float(materialRoughness).sub(tone.mul(0.6)), 0.04, 1),
    };
  }

  /** Light that no bake can hold: the lamp's first bounce, and the flash of a goal. */
  private liveLight(): V3 {
    const { bounce, bounceNormal, bounceLight, goal, party, goalAt, strips } = this.levels;
    return Fn(() => {
      const to = bounce.sub(positionWorld).toVar();
      const d2 = dot(to, to).toVar();
      const dir = to.div(max(d2, 1e-6).sqrt()).toVar();
      // Wrapped at the receiver: the lit patch is wide, so surfaces beside it are not cut off hard.
      const received = clamp(dot(normalWorld, dir).add(0.25).div(1.25), 0, 1);
      const sent = clamp(dot(dir.negate(), bounceNormal), 0, 1);
      const warm = bounceLight.mul(received.mul(sent)).div(d2.add(0.09));

      const flash = goalAt.sub(positionWorld).toVar();
      const g2 = dot(flash, flash).toVar();
      const flashed = strips
        .mul(goal.max(party))
        .mul(clamp(dot(normalWorld, flash).div(max(g2, 1e-6).sqrt()).add(0.3), 0, 1))
        .div(g2.add(0.12))
        .mul(0.35);
      return warm.add(flashed).add(orbLightAt(positionWorld, normalWorld));
    })();
  }

  /**
   * The material for one static mesh; meshes that share a source material and an atlas share it. Only an emitter
   * may come without an atlas.
   */
  forStatic(source: MeshStandardMaterial, atlas: string | null, emitter: EmitterKind | null): BakedSurface {
    const key = `${source.uuid}|${atlas ?? ""}|${emitter ?? ""}`;
    const known = this.byKey.get(key);
    if (known instanceof BakedSurface) return known;
    const m = new BakedSurface(this.baked, this.structure, this.blank);
    m.outputNode = this.levels.hint.shown;
    copyLook(source, m);
    const { layer, scale, bump, tone, turn } = detailFor(source.name);
    Object.assign(m, {
      detailLayer: layer,
      detailScale: scale,
      detailBump: bump,
      detailTone: tone,
      detailTurn: turn,
    });
    if (emitter) {
      m.emissiveNode = this.emitters[emitter];
      // The frame behind the display is milky by day; the other lamps are dark until they shine.
      m.color = emitter === "monitor" ? new Color(0.42, 0.44, 0.43) : new Color(0.02, 0.02, 0.02);
    }
    this.byKey.set(key, m);
    if (atlas) this.wearLightmap(atlas, m);
    return m;
  }

  private wearLightmap(atlas: string, m: BakedSurface | RestingSurface): void {
    this.atlases.set(atlas, [...(this.atlases.get(atlas) ?? []), m]);
  }

  /** The material for a mesh of a movable node that rests on its lightmap. Each node has its own. */
  forResting(source: MeshStandardMaterial, atlas: string, node: Object3D): RestingSurface {
    const key = `${source.uuid}|${node.uuid}`;
    const known = this.byKey.get(key);
    if (known instanceof RestingSurface) return known;
    const m = new RestingSurface(this.resting, this.blank);
    m.outputNode = this.levels.hint.shown;
    copyLook(source, m);
    this.byKey.set(key, m);
    this.wearLightmap(atlas, m);
    return m;
  }

  /** Tells a movable node how far it is from its resting place: 0 there, 1 away. Call it while the node moves. */
  loosen(node: Object3D, amount: number): void {
    node.traverse((o) => {
      if (o instanceof Mesh && o.material instanceof RestingSurface) o.material.loose = amount;
    });
  }

  /** The material for a mesh that moves, or for a metal, whose diffuse bake is black. */
  forLive(source: MeshStandardMaterial): ProbeLitSurface {
    const key = `${source.uuid}|live`;
    const known = this.byKey.get(key);
    if (known instanceof ProbeLitSurface) return known;
    const m = this.live();
    copyLook(source, m);
    this.byKey.set(key, m);
    return m;
  }

  /** A bare probe-lit material for things made in code. */
  live(): ProbeLitSurface {
    const m = new ProbeLitSurface(this.probed);
    m.outputNode = this.levels.hint.shown;
    return m;
  }

  /** Clear glass: only its reflections, added over what is behind it. */
  forGlass(source: MeshStandardMaterial): ProbeLitSurface {
    const key = `${source.uuid}|glass`;
    const known = this.byKey.get(key);
    if (known instanceof ProbeLitSurface) return known;
    const m = new ProbeLitSurface(this.glass);
    m.outputNode = this.levels.hint.shownOnGlass;
    m.name = `glass:${source.name}`;
    m.color = new Color(0, 0, 0);
    m.roughness = Math.max(source.roughness, 0.05);
    m.metalness = 0;
    m.transparent = true;
    m.blending = AdditiveBlending;
    m.depthWrite = false;
    m.side = source.side;
    this.byKey.set(key, m);
    return m;
  }

  setLightmap(atlas: string, kind: LightmapKind, texture: Texture): void {
    texture.channel = 1;
    texture.colorSpace = NoColorSpace;
    texture.flipY = false;
    for (const m of this.atlases.get(atlas) ?? []) {
      if (kind === "day") m.lightMap = texture;
      else if (kind === "night") m.nightMap = texture;
      else m.glowMap = texture;
    }
  }

  atlasNames(): string[] {
    return [...this.atlases.keys()].sort();
  }

  dispose(): void {
    for (const m of this.byKey.values()) m.dispose();
    this.byKey.clear();
    for (const t of Object.values(this.blank)) t.dispose();
    this.detail.dispose();
  }
}

function copyLook(from: MeshStandardMaterial, to: MeshStandardNodeMaterial): void {
  to.name = from.name;
  to.color = from.color.clone();
  to.map = from.map;
  to.alphaMap = from.alphaMap;
  to.roughness = from.roughness;
  to.metalness = from.metalness;
  to.emissive = from.emissive.clone();
  to.emissiveIntensity = from.emissiveIntensity;
  to.emissiveMap = from.emissiveMap;
  to.transparent = from.transparent;
  to.opacity = from.opacity;
  to.alphaTest = from.alphaTest;
  to.side = from.side;
  to.depthWrite = from.depthWrite;
  to.vertexColors = from.vertexColors;
}
