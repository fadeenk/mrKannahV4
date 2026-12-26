import { LoadingManager, type CompressedTexture } from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import type { WebGPURenderer } from "three/webgpu";
import { DECODER_FILES } from "./decoder-files.ts";
import type { Downloads } from "./downloads.ts";

/** Decodes the light maps and the pictures in the models. Its own files get as many tries as every other file. */
export class Decoder {
  readonly loader: KTX2Loader;
  /** Its files are here. Nothing may parse before: that would start workers which nobody can stop. */
  readonly ready: Promise<void>;
  private gone = false;

  constructor(renderer: WebGPURenderer, downloads: Downloads, folder: string) {
    const here = new Map<string, string>();
    const manager = new LoadingManager().setURLModifier((url) => here.get(url) ?? url);
    this.loader = new KTX2Loader(manager).setTranscoderPath(folder).detectSupport(renderer as never);
    const fetchFile = async (name: string): Promise<void> => {
      here.set(folder + name, URL.createObjectURL(new Blob([await downloads.get(folder + name)])));
    };
    this.ready = Promise.all(DECODER_FILES.map(fetchFile))
      .then(() => {
        this.stay();
        return this.loader.init();
      })
      .finally(() => here.forEach((url) => URL.revokeObjectURL(url)));
    this.ready.catch(() => undefined);
  }

  private stay(): void {
    if (this.gone) throw new Error("The decoder is gone.");
  }

  async parse(file: ArrayBuffer): Promise<CompressedTexture> {
    await this.ready;
    this.stay();
    return new Promise((resolve, reject) => void this.loader.parse(file, resolve, reject));
  }

  dispose(): void {
    this.gone = true;
    // The loader holds nothing before its files are here.
    this.ready.then(() => this.loader.dispose(), () => undefined);
  }
}
