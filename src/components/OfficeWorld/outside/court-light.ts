import { DataTexture, NearestFilter, NoColorSpace, RGBAFormat, UnsignedByteType, Vector3, Vector4, type BufferGeometry } from "three";
import type { Node, WebGPURenderer } from "three/webgpu";
import { dot, float, floor, Fn, If, int, ivec2, Loop, max, min, smoothstep, textureLoad, uniformArray, vec2, vec3 } from "three/tsl";
import { CITY_SUN } from "./city-map.ts";
import { CELL, sortLamps } from "./court-lamps.ts";
import type { Lamp } from "./court-parts.ts";
import { CourtSky, type Box } from "./court-sky";
import { PATIO_AREA as PATIO } from "./court-plan.ts";
import { STREET_Y } from "./layout.ts";
import { LightView } from "./light-view";
import { SITES } from "./sites.ts";
import { MOON } from "./sky-moon";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** The colour of all lamps of the court. */
export const LAMPLIGHT = vec3(1, 0.56, 0.24);

const { x0, x1, z0, z1, high } = SITES.court;
export const COURT_BOX: Box = { min: [x0 - 0.5, STREET_Y - 0.1, z0 - 0.5], max: [x1 + 0.5, STREET_Y + high + 0.2, z1 + 0.5] };

/** What the sun, the moon, the sky and the lamps of the Spanish court give to a place on it. */
export class CourtLight {
  readonly sun: LightView;
  readonly moon: LightView;
  private readonly sky: CourtSky;
  private readonly cells: DataTexture;
  /** Two rows for each lamp: where it hangs and how strong it is, then how far it reaches. */
  private readonly table;
  /** The lamps around the patio, whose floor mirrors them when it is wet. */
  private readonly patio;
  private readonly patioLamps: number;
  private readonly min: V3;
  private readonly count: V3;

  /** `size` is the edge of the pictures for sun and moon, which see the court as those of the quarter do. */
  constructor(lamps: readonly Lamp[], size: number, sky: CourtSky, quarter: { sun: LightView; moon: LightView }) {
    this.sky = sky;
    const area = { x0, x1, z0, z1, top: high, before: 90 };
    this.sun = new LightView("court from the sun", new Vector3(...CITY_SUN), size, area, quarter.sun);
    this.moon = new LightView("court from the moon", new Vector3().copy(MOON), size, area, quarter.moon);
    const { min: low, count, data, wide, high: rows } = sortLamps(lamps);
    this.cells = new DataTexture(data, wide, rows, RGBAFormat, UnsignedByteType);
    this.cells.name = "court lamps";
    this.cells.colorSpace = NoColorSpace;
    this.cells.magFilter = this.cells.minFilter = NearestFilter;
    this.cells.needsUpdate = true;
    this.table = uniformArray<"vec4">(lamps.flatMap(({ at, power, reach }) => [new Vector4(...at, power / (4 * Math.PI ** 2)), new Vector4(1 / reach, 0, 0, 0)]), "vec4");
    const near = lamps.filter(({ at: [x, y, z] }) => x > PATIO.x0 && x < PATIO.x1 && z > PATIO.z0 && z < PATIO.z1 + 3 && y < STREET_Y + 6);
    this.patio = uniformArray<"vec4">(near.map(({ at, power }) => new Vector4(...at, power)), "vec4");
    this.patioLamps = near.length;
    this.min = vec3(...low);
    this.count = vec3(...count);
  }

  /** Draws all that sun, moon and sky see. `around` stands about the court and may shade it. */
  draw(renderer: WebGPURenderer, court: BufferGeometry, around: readonly BufferGeometry[]): void {
    this.shade(renderer, court, around);
    this.sky.draw(renderer, court);
  }

  /** The same for sun and moon alone, when other things stand around. */
  shade(renderer: WebGPURenderer, court: BufferGeometry, around: readonly BufferGeometry[]): void {
    for (const view of [this.sun, this.moon]) view.draw(renderer, [court, ...around]);
  }

  open(at: V3, n: V3): F {
    return this.sky.open(at, n);
  }

  /**
   * Light of the lamps: x on the surface, y in its mirror. `sharp` runs from 0, dull, to 1, wet glaze, and `thin` is the
   * share of the light that comes through from behind.
   */
  lamps(at: V3, n: V3, ray: V3, sharp: F, thin: F): V2 {
    return Fn(() => {
      const sum = vec2(0).toVar();
      const cell = floor(at.sub(this.min).div(CELL)).toVar();
      const inside = min(min(cell.x, cell.y), cell.z).greaterThanEqual(0).and(max(max(cell.x.sub(this.count.x), cell.y.sub(this.count.y)), cell.z.sub(this.count.z)).lessThan(0));
      If(inside, () => {
        const place = ivec2(int(cell.z.mul(this.count.x).add(cell.x).add(0.5)), int(cell.y.add(0.5))).toVar();
        const rough = float(0.34).sub(sharp.mul(0.25)).toVar();
        const square = rough.mul(rough).toVar();
        const one = (code: F): void => {
          const row = int(floor(code.mul(255).add(0.5))).sub(1).mul(2).toVar();
          const lamp = this.table.element(row) as unknown as Node<"vec4">;
          const to = lamp.xyz.sub(at).toVar();
          const d2 = dot(to, to).toVar();
          const l = to.div(d2.sqrt().max(1e-3)).toVar();
          const ends = float(1).sub(d2.sqrt().mul((this.table.element(row.add(1)) as unknown as Node<"vec4">).x)).max(0).toVar();
          const power = lamp.w.mul(ends).mul(ends.mul(2).min(1)).toVar();
          const facing = dot(n, l).toVar();
          const strength = power.div(d2.add(0.04)).toVar();
          // The walls around send part of the light back, so nothing near a lamp is quite dark.
          sum.x.addAssign(strength.mul(max(facing.mul(0.86).add(0.14), facing.negate().mul(thin)).max(0)).add(power.mul(0.16).div(d2.add(1.4))));
          const h = l.sub(ray).normalize();
          const nh = dot(n, h).max(0);
          const k = nh.mul(nh).mul(square.sub(1)).add(1);
          const lobe = square.div(k.mul(k));
          sum.y.addAssign(strength.mul(facing.max(0)).mul(lobe).mul(0.25).min(14));
        };
        const four = (deeper: () => void, layer: Node<"int"> | null): void => {
          const found = textureLoad(this.cells, layer ? ivec2(place.x, place.y.add(layer)) : place).toVar();
          If(found.x.greaterThan(0), () => {
            one(found.x);
            If(found.y.greaterThan(0), () => {
              one(found.y);
              If(found.z.greaterThan(0), () => {
                one(found.z);
                If(found.w.greaterThan(0), () => {
                  one(found.w);
                  deeper();
                });
              });
            });
          });
        };
        four(() => four(() => undefined, int(this.count.y)), null);
      });
      return sum;
    })();
  }

  /** How the wet floor of the patio mirrors its lamps: long streaks toward the viewer. Nothing elsewhere. */
  streaks(at: V3, n: V3, ray: V3): F {
    return Fn(() => {
      const sum = float(0).toVar();
      const isPatio = at.x.greaterThan(PATIO.x0).and(at.x.lessThan(PATIO.x1)).and(at.z.greaterThan(PATIO.z0)).and(at.z.lessThan(PATIO.z1)).and(at.y.lessThan(STREET_Y + 0.6));
      If(isPatio, () => {
        const back = ray.reflect(n).toVar();
        const side = vec3(back.z, 0, back.x.negate()).normalize().toVar();
        Loop(this.patioLamps, ({ i }) => {
          const lamp = this.patio.element(i) as unknown as Node<"vec4">;
          const to = lamp.xyz.sub(at).toVar();
          const far = to.length().toVar();
          const off = to.div(far).sub(back).toVar();
          const across = dot(off, side).toVar();
          const along = dot(off, off).sub(across.mul(across));
          const wide = float(0.16).div(far).add(0.012).toVar();
          sum.addAssign(across.mul(across).div(wide.mul(wide)).add(along.mul(16)).negate().exp().mul(lamp.w).mul(smoothstep(13, 7, far)));
        });
      });
      return sum;
    })();
  }

  dispose(): void {
    for (const thing of [this.sun, this.moon, this.cells]) thing.dispose();
  }
}
