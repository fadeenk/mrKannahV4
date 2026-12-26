import { TextureLoader, type Texture } from "three";
import type { Downloads } from "./downloads.ts";

/** A picture as a texture, with the same tries as every other file. */
export async function loadPicture(downloads: Downloads, url: string): Promise<Texture> {
  const file = URL.createObjectURL(new Blob([await downloads.get(url)], { type: "image/webp" }));
  return new TextureLoader().loadAsync(file).finally(() => URL.revokeObjectURL(file));
}
