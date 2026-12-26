import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, Vector3, type BufferGeometry } from "three";
import { Group, Mesh } from "three/webgpu";
import { Collider } from "../sim/collider.ts";
import { CITY_SUN } from "./city-map.ts";
import { LightView } from "./light-view";
import { gardenPlants } from "./motel-garden.ts";
import { SITE } from "./motel-layout.ts";
import { labelPicture } from "./motel-letters.ts";
import { motelMaterials } from "./motel-material";
import { MotelPlan } from "./motel-plan.ts";
import { plantsMaterial } from "./plants-material";
import { closeSite, nextTask, raise, SLICE, type Site } from "./raise";
import { MOON } from "./sky-moon";

/** The motel of the fifties in the quarter: a building that somebody can fly around, with its garden. */

/** The garden and what throws a shadow into it, metres, and the greatest height of that. */
const AREA = { x0: SITE.x0 - 2, x1: SITE.x1 + 9, z0: SITE.z0 - 4, z1: SITE.z1 + 4, top: 16.5 } as const;
/** Edge of its pictures of shadows, for each pixel of the headlight's. */
const FINER = 2;

function dress({ levels, renderer, city, shadows }: Site, solid: BufferGeometry, plants: BufferGeometry, undo: (() => void)[]): Group {
  const sun = new LightView("motel from the sun", new Vector3(...CITY_SUN), shadows * FINER, AREA, city.shade.sun);
  const moon = new LightView("motel from the moon", new Vector3().copy(MOON), shadows * FINER, AREA, city.shade.moon);
  let gone = false;
  undo.push(() => {
    gone = true;
    for (const view of [sun, moon]) view.dispose();
  });
  const drawShadows = (): void => {
    if (!gone) for (const view of [sun, moon]) view.draw(renderer, [...new Set([...city.throws, solid, plants])]);
  };
  drawShadows();
  city.whole.then(drawShadows, () => undefined);
  const shade = { ...city.shade, sun, moon };
  const labels = new CanvasTexture(labelPicture());
  undo.push(() => labels.dispose());
  labels.name = "motel labels";
  labels.colorSpace = NoColorSpace;
  // The signs are written from the top down, as the picture is.
  labels.flipY = false;
  labels.magFilter = LinearFilter;
  labels.minFilter = LinearMipmapLinearFilter;
  labels.anisotropy = 8;

  const group = new Group();
  group.name = "Motel";
  for (const [name, geometry, material] of [
    ["Motel", solid, motelMaterials(levels, shade, { labels })],
    ["Motel plants", plants, plantsMaterial(levels, shade)],
  ] as const) {
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    group.add(mesh);
  }
  undo.push(() => {
    for (const material of group.children.flatMap((mesh) => (mesh as Mesh).material)) material.dispose();
  });
  return group;
}

/** Builds the motel and shows it when it is whole. Returns what takes it away again. */
export function raiseMotel(site: Site): () => void {
  return raise("the motel", async (undo, isGone) => {
    const open = closeSite(site.solids, "motel");
    undo.push(open);
    const plan = new MotelPlan();
    let since = performance.now();
    for (const _ of plan.build()) {
      if (performance.now() - since < SLICE) continue;
      await nextTask();
      if (isGone()) return;
      since = performance.now();
    }
    const plants = gardenPlants();
    await nextTask();
    const solid = plan.w.geometry();
    await nextTask();
    if (isGone()) return;
    undo.push(site.solids.add(new Collider(plan.w.solids(), 0.52)));
    open();
    undo.push(() => [solid, plants].forEach((geometry) => geometry.dispose()));
    await nextTask();
    if (isGone()) return;
    const group = dress(site, solid, plants, undo);
    await site.compile(group, "outdoors");
    if (isGone()) return;
    site.city.stand(solid, plants);
    site.show(group);
  });
}
