import type { Vec3 } from "@site/src/data/office-scene";

type View = { at: Vec3; yaw: number; pitch: number };
type Piece = { at: Vec3; half: Vec3 };

/** Places that design/office/next/parts/back_stage.py builds (LIGHT, AIM, hanging(), SIGN): change both together. */
export const LAMP_AT: Vec3 = [3.455, 2.3, -1.1];
export const LAMP_AIM: Vec3 = [4.446, 1.64, -0.712];
/** Middle of the lamp to its lens, and the radius of the lens, metres. */
export const LENS = { ahead: 0.092, radius: 0.066 } as const;

/** The three pieces under the sign, the screen over the two frames: the middle of each, and half its depth, height and width. */
export const SCREEN: Piece = { at: [4.4315, 1.6243, -0.712], half: [0.0165, 0.2257, 0.39] };
export const TALK: Piece = { at: [4.4305, 1.1999, -0.8578], half: [0.0165, 0.1436, 0.2442] };
export const COVER: Piece = { at: [4.4305, 1.1999, -0.4403], half: [0.0165, 0.1436, 0.1183] };
/** The middle of the sign's face, and its size. */
export const SIGN = { at: [4.374, 2.096, -0.712], width: 0.42, height: 0.148 } as const;

/** Where the drone hovers in front of each thing of the On Air corner. */
export const STAGE_VIEWS = {
  /** Tilted up until the drone nearly covers the screen, so that a phone shows the sign under its top buttons. */
  video: { at: [3.27, 1.5, -0.74], yaw: -1.571, pitch: 0.19 },
  /** Over the film camera and the radio, looking down. The frame comes 0.2 m off the wall toward this place. */
  talk: { at: [3.52, 1.5, -0.84], yaw: -1.571, pitch: -0.39 },
  cover: { at: [3.6, 1.48, -0.46], yaw: -1.571, pitch: -0.39 },
  radio: { at: [3.46, 0.9, -0.78], yaw: -3.05, pitch: -0.3 },
  /** Behind the lamp and to its side, with the wall that it shines on. */
  lamp: { at: [2.92, 1.98, -0.78], yaw: -1.02, pitch: 0.12 },
} as const satisfies Record<string, View>;
