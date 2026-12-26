import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, NoColorSpace, RGBAFormat } from "three";
import { speedFor, type Jet } from "./jets.ts";
import { launchAt } from "./launch.ts";
import { PIECES, type PieceName } from "./programme.ts";
import { BEAT, type Piece } from "./show-score.ts";

export const COLUMN = 1 / 12;
const OLD_WATER = 11;

export class Roll {
  readonly texture: DataTexture;
  readonly width: number;
  readonly starts: Readonly<Record<PieceName, number>>;
  private readonly data: Uint16Array;
  private readonly steps: { piece: Piece; beat: number }[] = [];
  private done = 0;

  constructor(private readonly jets: readonly Jet[]) {
    const starts: Partial<Record<PieceName, number>> = {};
    for (const [name, piece] of Object.entries(PIECES) as [PieceName, Piece][]) {
      const columns = Math.ceil((OLD_WATER + piece.beats * BEAT) / COLUMN) + 4;
      starts[name] = this.steps.length * COLUMN + OLD_WATER;
      for (let i = 0; i < columns; i++) this.steps.push({ piece, beat: (i * COLUMN - OLD_WATER) / BEAT });
    }
    this.starts = starts as Record<PieceName, number>;
    this.width = this.steps.length;
    this.data = new Uint16Array(this.width * jets.length * 4);
    this.texture = new DataTexture(this.data, this.width, jets.length, RGBAFormat, HalfFloatType);
    this.texture.name = "FountainRoll";
    this.texture.colorSpace = NoColorSpace;
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.texture.wrapS = this.texture.wrapT = ClampToEdgeWrapping;
    this.texture.needsUpdate = true;
  }

  get ready(): boolean {
    return this.done >= this.width;
  }

  write(ms: number): void {
    if (this.ready) return;
    const until = performance.now() + ms;
    while (this.done < this.width && performance.now() < until) {
      const { piece, beat } = this.steps[this.done];
      this.jets.forEach((jet, row) => {
        const { high, sway, lean, flow } = launchAt(jet, piece, beat);
        const at = (row * this.width + this.done) * 4;
        this.data[at] = DataUtils.toHalfFloat(speedFor(high));
        this.data[at + 1] = DataUtils.toHalfFloat(jet.out[0] * lean + jet.aside[0] * sway);
        this.data[at + 2] = DataUtils.toHalfFloat(jet.out[1] * lean + jet.aside[1] * sway);
        this.data[at + 3] = DataUtils.toHalfFloat(flow);
      });
      this.done++;
    }
    if (this.ready) this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
