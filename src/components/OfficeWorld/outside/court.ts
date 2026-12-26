import type { Material } from "three";
import { Mesh } from "three/webgpu";
import { Collider } from "../sim/collider.ts";
import { COURT_BOX, CourtLight } from "./court-light";
import { courtMaterial } from "./court-material";
import { drawnGeometry, nothingDrawn, solidGeometry } from "./court-geometry.ts";
import { CourtPlan, type BuiltCourt } from "./court-plan.ts";
import { CourtSky } from "./court-sky";
import { closeSite, nextTask, raise, SLICE, type Site } from "./raise";
import { reachable } from "./reach.ts";

/** The building, written beside the page. `stop` holds what ends that early. */
const besideThePage = (stop: (() => void)[]): Promise<BuiltCourt> =>
  new Promise((done, fail) => {
    const worker = new Worker(new URL("./court-worker.ts", import.meta.url));
    stop.push(() => worker.terminate());
    worker.onmessage = ({ data }: MessageEvent<BuiltCourt>) => {
      worker.terminate();
      done(data);
    };
    worker.onerror = fail;
  });

/** The same in small pieces between the frames, for a browser that starts no worker. */
async function betweenFrames(isGone: () => boolean): Promise<BuiltCourt> {
  const plan = new CourtPlan();
  let since = performance.now();
  for (const piece of plan.pieces) {
    piece();
    if (performance.now() - since < SLICE) continue;
    await nextTask();
    if (isGone()) break;
    since = performance.now();
  }
  return plan.built();
}

/** Builds the Spanish court and shows it when it is whole. Returns what takes it away again. */
export function raiseCourt({ levels, renderer, city, solids, shadows, compile, show }: Site): () => void {
  return raise("the Spanish court", async (undo, isGone) => {
    const sky = new CourtSky(COURT_BOX);
    const open = closeSite(solids, "court");
    undo.push(open, () => sky.dispose());
    const nothing = nothingDrawn();
    sky.draw(renderer, nothing);
    nothing.dispose();

    const { drawn, solid, lamps } = await besideThePage(undo).catch(() => betweenFrames(isGone));
    if (isGone()) return;
    const geometry = drawnGeometry(drawn);
    undo.push(() => geometry.dispose());
    undo.push(solids.add(new Collider(reachable(solidGeometry(solid)), 0.52)));
    open();
    await nextTask();
    if (isGone()) return;
    const light = new CourtLight(lamps, shadows, sky, city.shade);
    undo.push(() => light.dispose());
    // Its shader reads these pictures, so they have to be there; the rest of the quarter follows.
    light.draw(renderer, geometry, city.throws);
    await nextTask();
    if (isGone()) return;
    const mesh = new Mesh(geometry, courtMaterial(levels, city.shade, light));
    undo.push(() => (mesh.material as Material).dispose());
    mesh.name = "Court";
    // It is drawn with what is half clear, because of its wires, but before all of that.
    mesh.renderOrder = -1;
    await Promise.all([compile(mesh, "outdoors"), city.whole]);
    if (isGone()) return;
    light.shade(renderer, geometry, city.throws);
    city.stand(geometry);
    show(mesh);
  });
}
