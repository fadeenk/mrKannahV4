import { TextureLoader, type Texture } from "three";
import type { Downloads } from "./downloads.ts";

export async function loadPicture(downloads: Downloads, url: string): Promise<Texture> {
  const file = URL.createObjectURL(new Blob([await downloads.get(url)], { type: "image/webp" }));
  return new TextureLoader().loadAsync(file).finally(() => URL.revokeObjectURL(file));
}
