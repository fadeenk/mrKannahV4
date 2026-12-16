import type { JSX } from "react";
import type { Object3D } from "three";

import type { OfficeZoneId } from "@site/src/data/office";

export type OfficeDiegeticLayerProps = {
  /** Root of the loaded office.glb; DYN_* movers are found under it by name. */
  scene: Object3D;
  zone: OfficeZoneId;
  /** True once the camera has finished moving into `zone`. */
  atRest: boolean;
  /** 0 = day, 1 = night; animated continuously. */
  nightMix: number;
  onRequestZone: (zone: OfficeZoneId) => void;
};

/** In-scene content: live display OS, cards, binders, pinned quotes and the lanyard badge. */
export default function OfficeDiegeticLayer(_props: OfficeDiegeticLayerProps): JSX.Element | null {
  return null;
}
