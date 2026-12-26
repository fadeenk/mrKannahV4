import { Vector3, type BufferGeometry, type Material, type Texture } from "three";
import { Group, Mesh, type WebGPURenderer } from "three/webgpu";
import { SUN_DIRECTION } from "@site/src/data/office-world";
import type { Levels } from "../render/levels";
import { blockMaterial } from "./block-material";
import { CITY_SUN, HeightMap } from "./city-map.ts";
import { MASSES as COURT } from "./court-plan.ts";
import { MASSES as OUR_MASSES } from "./house-plan.ts";
import { LightView } from "./light-view";
import { MASSES as MOTEL } from "./motel-layout.ts";
import { plantsMaterial } from "./plants-material";
import type { QuarterShade } from "./quarter-light";
import { quarterMaterials } from "./quarter-material";
import { buildQuarter, quarterPieces } from "./quarter-plan.ts";
import { inOpeningView } from "./opening-view.ts";
import { goOn, type Pieces } from "./pieces.ts";
import { MOON } from "./sky-moon";
import { streetPictures } from "./street-lamps.ts";

export type CityPictures = { clouds: Texture; rooms: Texture };

export type City = {
  group: Group;
  /** The walls of the row behind the quarter wear this. */
  walls: Material;
  /** The traffic and the motel need it. */
  shade: QuarterShade;
  /** What throws shadows now: the quarter, and the larger buildings that stand in it. */
  readonly throws: readonly BufferGeometry[];
  /** Call it in every frame after the first picture, until the whole quarter stands. */
  grow: () => void;
  /**
   * Resolves when the whole quarter stands and `throws` holds all of it: who draws shadows with it draws them again.
   * Rejects when the quarter cannot grow.
   */
  whole: Promise<void>;
  /** A larger building, in one shape or more, throws its shadow from then on. */
  stand: (...building: BufferGeometry[]) => void;
  free: () => void;
};

/** Edge of the picture that holds the sun's shadows, for each pixel of the headlight's. */
const FINER = 2;
/** Milliseconds of a frame that the quarter may take while it grows. */
const SHARE = 8;

/** The map of heights before a house stands: the larger buildings are on it. */
function groundOfOthers(): HeightMap {
  const heights = new HeightMap();
  for (const { x0, x1, z0, z1, high } of MOTEL) heights.raise(x0, x1, z0, z1, high);
  for (const { x, z, high } of COURT) heights.raise(...x, ...z, high);
  heights.addOurs(OUR_MASSES, [SUN_DIRECTION.map((v) => -v) as [number, number, number], MOON.toArray()]);
  return heights;
}

/**
 * The quarter: what is solid, and what grows. It starts with the lots that the first picture shows
 * through the window, and `grow` draws the whole of it. `shadows` is the edge of a shadow map on this device.
 */
export function buildCity(levels: Levels, renderer: WebGPURenderer, { clouds, rooms }: CityPictures, shadows: number): City {
  const seen = groundOfOthers();
  const { solid, plants, homes } = buildQuarter(seen, { shows: inOpeningView });
  const map = seen.texture();
  const sun = new LightView("quarter from the sun", new Vector3(...CITY_SUN), shadows * FINER);
  const moon = new LightView("quarter from the moon", new Vector3().copy(MOON), shadows);
  const throws: BufferGeometry[] = [solid, plants];
  const drawShadows = (): void => {
    for (const view of [sun, moon]) view.draw(renderer, throws);
  };
  drawShadows();
  const shade: QuarterShade = { map, clouds, homes, sun, moon };

  const group = new Group();
  const [city, garden] = (
    [
      ["City", solid, quarterMaterials(levels, shade, renderer)],
      ["Plants", plants, plantsMaterial(levels, shade)],
    ] as const
  ).map(([name, geometry, material]) => {
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  });

  let stands!: () => void;
  let stops!: (reason: unknown) => void;
  const whole = new Promise<void>((resolve, reject) => ([stands, stops] = [resolve, reject]));
  whole.catch(() => undefined);
  function* build(): Pieces<void> {
    const heights = groundOfOthers();
    const built = yield* quarterPieces(heights);
    yield;
    const all = yield* heights.pieces();
    yield;
    // The graphics card gets the new buffers one after the other.
    throws[0] = built.solid;
    sun.draw(renderer, throws);
    yield;
    throws[1] = built.plants;
    drawShadows();
    for (const [mesh, geometry] of [[city, built.solid], [garden, built.plants]] as const) {
      mesh.geometry.dispose();
      mesh.geometry = geometry;
    }
    for (const [old, next] of [[map, all], [homes, built.homes]] as const) {
      old.image = next.image;
      old.needsUpdate = true;
    }
    stands();
  }
  let work: Pieces<void> | null = build();

  return {
    group,
    walls: blockMaterial(levels, shade, rooms),
    shade,
    throws,
    grow: () => {
      try {
        if (work && goOn(work, SHARE)) work = null;
      } catch (error) {
        console.warn("[office-next] the quarter stays small.", error);
        work = null;
        stops(error);
      }
    },
    whole,
    stand: (...building) => {
      throws.push(...building);
      drawShadows();
    },
    free: () => {
      work = null;
      for (const thing of [map, homes, sun, moon, ...Object.values(streetPictures())]) thing.dispose();
    },
  };
}
