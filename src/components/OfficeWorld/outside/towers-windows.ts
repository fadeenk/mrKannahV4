import { DataTexture, NearestFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from "three";
import { random } from "./random.ts";

/** Windows and floors that the picture holds before it repeats. No tower has as many floors. */
export const WINDOWS = 128;
export const FLOORS = 64;

/** Mean of what the picture holds, for walls whose windows are smaller than a pixel. */
export type WindowMeans = { rooms: number; halls: number; tint: number; shut: number };

/**
 * One texel for each window: R how bright a guest's room is, G the same for halls that burn all night, B the colour of
 * its lamp from warm to cool, A how far its curtains are shut. People are out or asleep in most rooms, a whole floor
 * is dark here and there, and two windows side by side often belong to one room.
 */
export function windowPicture(): { map: DataTexture; means: WindowMeans } {
  const rnd = random(2207);
  const data = new Uint8Array(WINDOWS * FLOORS * 4);
  const sums = [0, 0, 0, 0];
  for (let y = 0; y < FLOORS; y++) {
    const mood = rnd();
    const share = mood < 0.1 ? 0.02 : mood < 0.26 ? 0.12 : 0.27;
    let [room, tint, shut] = [0, 0, 0];
    for (let x = 0; x < WINDOWS; x++) {
      if (x === 0 || rnd() > 0.34) {
        const lit = rnd() < share;
        const dice = rnd();
        room = !lit ? 0.01 + rnd() * 0.03 : dice < 0.16 ? 0.72 + rnd() * 0.28 : 0.1 + dice * dice * 0.42;
        const hue = rnd();
        tint = hue < 0.76 ? rnd() * 0.5 : hue < 0.92 ? 0.5 + rnd() * 0.2 : 0.9 + rnd() * 0.1;
        shut = rnd() < 0.34 ? 0.8 + rnd() * 0.2 : rnd() * 0.75;
      } else {
        room *= 0.78 + rnd() * 0.3;
      }
      const at = (y * WINDOWS + x) * 4;
      data[at] = Math.min(1, room) * 255;
      data[at + 1] = (0.5 + rnd() * 0.5) * 255;
      data[at + 2] = tint * 255;
      data[at + 3] = shut * 255;
      for (let c = 0; c < 4; c++) sums[c] += data[at + c];
    }
  }
  const map = new DataTexture(data, WINDOWS, FLOORS, RGBAFormat, UnsignedByteType);
  map.name = "windows of the row";
  map.colorSpace = NoColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = map.minFilter = NearestFilter;
  map.needsUpdate = true;
  const [rooms, halls, tint, shut] = sums.map((sum) => sum / 255 / (WINDOWS * FLOORS));
  return { map, means: { rooms, halls, tint, shut } };
}
