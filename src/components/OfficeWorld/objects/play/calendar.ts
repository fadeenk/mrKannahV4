import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, SRGBColorSpace, Vector3, type BufferAttribute } from "three";
import { dayKey, drawCalendar } from "@site/src/components/OfficeScene/diegetic/wall-time-calendar";
import type { RestingSurface } from "../../render/surfaces";
import type { Frame, WorldContext } from "../../scene/feature";
import { meshesNamed, type Thing } from "./nodes";

/** Rows of the sheet between its top and its foot. */
const ROWS = 16;
/** The push that lifts the sheet, rad/s, its weight, and what the air takes, 1/s. */
const PUSH = 5.4;
const WEIGHT = 17;
const AIR = 1.5;
/** The sheet meets the wall again this softly. */
const TAP = 0.22;

/** The wall calendar: this month with today marked, on a sheet that lifts and falls back. */
export class Calendar implements Thing {
  private readonly page: Mesh;
  private readonly sheet: Mesh;
  private readonly canvas = document.createElement("canvas");
  private readonly print: CanvasTexture;
  private readonly top = new Vector3();
  private readonly height: number;
  private readonly half: number;
  private day: string;
  private sinceLook = 0;
  /** How far the foot of the sheet has turned off the wall, radians. */
  private bend = 0;
  private speed = 0;
  private ripple = 0;

  constructor(private readonly world: WorldContext) {
    const { room } = world;
    const [page] = meshesNamed(room, "DYN_calendar_page");
    this.page = page;
    const now = new Date();
    this.day = dayKey(now);
    drawCalendar(this.canvas, now);
    this.print = new CanvasTexture(this.canvas);
    this.print.colorSpace = SRGBColorSpace;
    this.print.anisotropy = 16;

    page.updateWorldMatrix(true, false);
    const at = page.geometry.getAttribute("position");
    const corners = Array.from({ length: at.count }, (_, i) => new Vector3().fromBufferAttribute(at, i).applyMatrix4(page.matrixWorld));
    const ys = corners.map((c) => c.y);
    const zs = corners.map((c) => c.z);
    this.top.set(corners[0].x, Math.max(...ys), (Math.min(...zs) + Math.max(...zs)) / 2);
    this.height = Math.max(...ys) - Math.min(...ys);
    this.half = (Math.max(...zs) - Math.min(...zs)) / 2;

    const material = page.material as RestingSurface;
    material.map = this.print;
    this.sheet = new Mesh(this.weave(corners), material);
    this.sheet.name = "CalendarSheet";
    this.sheet.castShadow = true;
    this.sheet.receiveShadow = true;
    page.visible = false;
    room.add(this.sheet);
    this.shape();
  }

  /** The page's four corners as a strip of rows, with the same print and light map. */
  private weave(corners: readonly Vector3[]): BufferGeometry {
    const { page, top, height } = this;
    const uv = page.geometry.getAttribute("uv");
    const uv1 = page.geometry.getAttribute("uv1");
    const find = (high: boolean, right: boolean): number =>
      corners.findIndex((c) => c.y > top.y - height / 2 === high && c.z < top.z === right);
    const g = new BufferGeometry();
    const strips = { uv: [] as number[], uv1: [] as number[] };
    const index: number[] = [];
    for (let r = 0; r <= ROWS; r++) {
      const down = r / ROWS;
      for (const right of [false, true]) {
        const [a, b] = [find(true, right), find(false, right)];
        strips.uv.push(uv.getX(a) + (uv.getX(b) - uv.getX(a)) * down, uv.getY(a) + (uv.getY(b) - uv.getY(a)) * down);
        strips.uv1.push(uv1.getX(a) + (uv1.getX(b) - uv1.getX(a)) * down, uv1.getY(a) + (uv1.getY(b) - uv1.getY(a)) * down);
      }
      if (r < ROWS) index.push(...[0, 2, 1, 1, 2, 3].map((k) => r * 2 + k));
    }
    g.setAttribute("position", new Float32BufferAttribute((ROWS + 1) * 6, 3));
    g.setAttribute("normal", new Float32BufferAttribute((ROWS + 1) * 6, 3));
    g.setAttribute("uv", new Float32BufferAttribute(strips.uv, 2));
    g.setAttribute("uv1", new Float32BufferAttribute(strips.uv1, 2));
    g.setIndex(index);
    return g;
  }

  /** Lays the rows out: each one hangs from the one above it, further off the wall the lower it is. */
  private shape(): void {
    const { top, height, half, sheet } = this;
    const position = sheet.geometry.getAttribute("position") as BufferAttribute;
    const normal = sheet.geometry.getAttribute("normal") as BufferAttribute;
    let { x, y } = top;
    const step = height / ROWS;
    for (let r = 0; r <= ROWS; r++) {
      const down = r / ROWS;
      const wave = this.ripple * Math.sin(down * 9 - this.ripple * 3) * down;
      const angle = Math.max(0, this.bend) * down ** 1.3 + wave;
      if (r > 0) {
        x += Math.sin(angle) * step;
        y -= Math.cos(angle) * step;
      }
      const out = Math.max(x, top.x);
      for (const [k, z] of [top.z + half, top.z - half].entries()) {
        position.setXYZ(r * 2 + k, out, y, z);
        normal.setXYZ(r * 2 + k, Math.cos(angle), Math.sin(angle), 0);
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
    sheet.geometry.computeBoundingSphere();
  }

  use(): void {
    this.speed = Math.max(this.speed, PUSH);
  }

  update({ dt, calm }: Frame): void {
    this.sinceLook += dt;
    if (this.sinceLook > 5) {
      this.sinceLook = 0;
      const now = new Date();
      if (dayKey(now) !== this.day) {
        this.day = dayKey(now);
        drawCalendar(this.canvas, now);
        this.print.needsUpdate = true;
      }
    }
    if (this.bend === 0 && this.speed === 0) return;
    if (calm) this.bend = this.speed = 0;
    this.speed = (this.speed - WEIGHT * Math.sin(Math.min(this.bend + 0.25, 1.5)) * dt) * Math.exp(-AIR * dt);
    this.bend += this.speed * dt;
    if (this.bend <= 0) {
      this.bend = 0;
      this.speed = this.speed < -0.5 ? -this.speed * TAP : 0;
    }
    this.ripple = this.bend * 0.16 + Math.min(0.12, Math.abs(this.speed) * 0.012);
    if (this.bend === 0 && this.speed === 0) this.ripple = 0;
    this.shape();
    this.world.surfaces.loosen(this.sheet, Math.min(1, this.bend * 1.6));
  }

  dispose(): void {
    this.print.dispose();
    this.sheet.geometry.dispose();
    this.sheet.removeFromParent();
  }
}
