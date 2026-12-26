import { Group, type Vector4 } from "three";
import type { Mesh, MeshBasicNodeMaterial } from "three/webgpu";
import { fountainsOf } from "../outside/fountains";
import type { Levels } from "../render/levels";
import { createHands } from "./flight";
import { GROUPS, jetsFor, type Jet, type JetGroup } from "./jets.ts";
import { LAMP_LIGHT, secondsOf, speakers, type LampLight, type Playing, type Programme } from "./programme.ts";
import { Roll } from "./roll.ts";
import { buildSpray } from "./spray";
import { BODY, buildStreams } from "./streams";

/** What each group adds to the sound of the water. Together they make 1. */
export const RUSHES: Record<JetGroup, number> = { line: 0.17, outer: 0.1, inner: 0.13, crown: 0.2, centre: 0.2, left: 0.1, right: 0.1 };

/** The water over the lake. It shows what the programme plays. */
export class Water {
  readonly root = new Group();
  readonly jets: Jet[];
  /** How much water is in the air, 0 to 1 of the most of a show. */
  rush = 0;
  private readonly roll: Roll;
  private readonly hands = createHands();
  private readonly speakers: ReturnType<typeof speakers>;
  private readonly lamps: readonly Vector4[];
  private readonly streams: Mesh;
  private readonly spray: Mesh;

  constructor(levels: Levels, count: number) {
    this.jets = jetsFor(count);
    this.speakers = speakers(this.jets);
    this.lamps = fountainsOf(levels).lamps;
    this.roll = new Roll(this.jets);
    this.streams = buildStreams(levels, this.jets, this.roll, this.hands);
    this.spray = buildSpray(levels, this.jets, this.roll, this.hands);
    this.root.name = "FountainWater";
    this.root.add(this.streams, this.spray);
  }

  /** Writes the roll a little at a time. True as soon as all pieces stand on it. */
  prepare(ms: number): boolean {
    this.roll.write(ms);
    return this.roll.ready;
  }

  update(programme: Programme): void {
    const { hands, roll } = this;
    const { now, playing, before } = programme;
    // On the roll the rest comes round again and again.
    const place = ({ name, start }: Playing): number => {
      const since = now - start;
      return roll.starts[name] + (name === "rest" ? since % secondsOf("rest") : since) - now;
    };
    hands.now.value = now;
    hands.turn.value = playing.start;
    hands.place.value = place(playing);
    hands.placeBefore.value = place(before);
    // A number far below the clock would cost the shader its precision.
    hands.stopBefore.value = Math.max(before.stop, now - 100);
    let loose = 0;
    let rush = 0;
    GROUPS.forEach((group, i) => {
      const { was, is, over } = programme.lamp(group);
      const water = programme.water(this.speakers[group], BODY[group].most);
      const part = (light: LampLight, k: number): number => {
        const [a, b] = [LAMP_LIGHT[light.from][k], LAMP_LIGHT[light.to][k]];
        return (a + (b - a) * light.over) * light.level;
      };
      const [r, g, b] = [0, 1, 2].map((k) => part(was, k) + (part(is, k) - part(was, k)) * over);
      this.lamps[i].set(r, g, b, water);
      loose += water;
      rush += water * RUSHES[group];
    });
    this.rush = rush;
    // The low ring throws so little loose water that nobody misses it from the rail.
    this.spray.visible = playing.name !== "rest" || programme.falls || loose > 0.5;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const lamp of this.lamps) lamp.set(0, 0, 0, 0);
    for (const mesh of [this.streams, this.spray]) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicNodeMaterial).dispose();
    }
    this.roll.dispose();
  }
}
