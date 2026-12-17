import type { Object3D } from "three";
import type { OfficeZoneId } from "@site/src/data/office";
import type { OfficeNextMode } from "@site/src/data/office-next";

/** What every self-contained diegetic feature (playground, showcase, wall clock and calendar) receives. */
export type DiegeticFeatureProps = {
  /** Root of the loaded office.glb; nodes are found under it by name. */
  scene: Object3D;
  zone: OfficeZoneId;
  /** True once the camera has finished moving into `zone`. */
  atRest: boolean;
  /** 0 = day, 1 = night; animated continuously. */
  nightMix: number;
  reduced: boolean;
  mode: OfficeNextMode;
  onSetMode: (mode: OfficeNextMode) => void;
  onRequestZone: (zone: OfficeZoneId) => void;
};
