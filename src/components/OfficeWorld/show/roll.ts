import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, NoColorSpace, RGBAFormat } from "three";
import { speedFor, type Jet } from "./jets.ts";
import { launchAt } from "./launch.ts";
import { PIECES, type PieceName } from "./programme.ts";
import { BEAT, type Piece } from "./show-score.ts";

/** Seconds of a column, and of what stands before the start of a piece: water that is still in the air then. */
export const COLUMN = 1 / 12;
const BEFORE = 11;

/**
 * All pieces written down once, like the paper roll of a mechanical piano: a row for each jet, a column for each
 * twelfth of a second. A pixel holds what leaves the nozzle: speed, lean along x and z, and how much water. The
 * graphics card looks up when a drop left and knows from that where it is.
 */
export class Roll {
  readonly texture: DataTexture;
  readonly width: number;
  /** Seconds on the roll at which each piece starts. */
  readonly starts: Readonly<Record<PieceName, number>>;
  private readonly data: Uint16Array;
  private readonly steps: { piece: Piece; beat: number }[] = [];
  private done = 0;

  constructor(private readonly jets: readonly Jet[]) {
    const starts: Partial<Record<PieceName, number>> = {};
    for (const [name, piece] of Object.entries(PIECES) as [PieceName, Piece][]) {
      const columns = Math.ceil((BEFORE + piece.beats * BEAT) / COLUMN) + 4;
      starts[name] = this.steps.length * COLUMN + BEFORE;
      for (let i = 0; i < columns; i++) this.steps.push({ piece, beat: (i * COLUMN - BEFORE) / BEAT });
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

  /** Writes for at most `ms`, and hands the roll to the graphics card when all of it stands there. */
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
