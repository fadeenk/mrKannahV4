import { AdditiveBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, type Texture } from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, dFdx, dFdy, dot, exp, float, Fn, max, min, mix, mod, smoothstep, step, uniform, varying, vec2, vec3, vec4 } from "three/tsl";
import type { Levels } from "../render/levels";
import { airTo } from "./city-light";
import { asphaltAt, beforeRoad, filmOf, filmOn, glossOf, mirrorOf, RIPPLED } from "./road-light";
import { AHEAD, LIGHT, SIGNAL, signalPosts, STREET_Y } from "./traffic-roads.ts";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

const RED = vec3(1, 0.05, 0.025);
const AMBER = vec3(1, 0.42, 0.03);
const GREEN = vec3(0.07, 1, 0.48);
/** Metres that a lamp hangs before the arm, toward the cars. */
const BEFORE = 0.2;
/** Metres that an image runs on toward the eye. A longer one would come out on the other side of the island. */
const IMAGE_RUN = 26;
/** Metres from the middle of a lamp to its edge. */
const LENS = 0.16;

/** The burning lamps of the traffic lights, and their reflections on the wet road. The city draws poles and housings. */
export class SignalLights {
  readonly mesh: Mesh;
  /** Seconds in the cycle of the lights: the same clock that the cars obey. */
  private readonly now = uniform(0);

  constructor(levels: Levels, clouds: Texture) {
    const lamps: number[] = [];
    const plans: number[] = [];
    for (const { heading, green, offset, heads } of signalPosts())
      for (const { x, z } of heads)
        for (const isReflection of [0, 1]) {
          const [ax, az] = AHEAD[heading];
          lamps.push(x - ax * BEFORE, z - az * BEFORE, -ax, -az);
          plans.push(heading % 2, green, offset, isReflection);
        }
    const g = new InstancedBufferGeometry();
    const corners = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
    g.setAttribute("position", new BufferAttribute(new Float32Array(18), 3));
    g.setAttribute("own", new BufferAttribute(new Float32Array(corners), 2));
    g.setAttribute("lamp", new InstancedBufferAttribute(new Float32Array(lamps), 4));
    g.setAttribute("plan", new InstancedBufferAttribute(new Float32Array(plans), 4));
    g.instanceCount = lamps.length / 4;
    this.mesh = new Mesh(g, this.material(levels, clouds));
    this.mesh.name = "Traffic lights";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  /** `time` is the traffic's own. */
  show(time: number): void {
    this.now.value = time % LIGHT.cycle;
  }

  private material(levels: Levels, clouds: Texture): MeshBasicNodeMaterial {
    const { night } = levels;
    const film = filmOf(weatherOf(levels));
    const m = new MeshBasicNodeMaterial();
    m.name = "Traffic lights";
    m.blending = AdditiveBlending;
    m.depthWrite = false;
    m.side = DoubleSide;
    const q = varying(vec2(0));
    const light = varying(vec3(0));
    const flat = varying(float(0));
    const ground = varying(vec3(0));
    const burning = varying(vec3(0));
    m.vertexNode = Fn(() => {
      const own: V2 = attribute<"vec2">("own", "vec2");
      const lamp: V4 = attribute<"vec4">("lamp", "vec4");
      const plan: V4 = attribute<"vec4">("plan", "vec4");
      const [alongX, green, isFlat] = [float(1).sub(plan.x), plan.y, plan.w];
      // The same sum as signalAt() does for the cars.
      const { cycle, amber, clear } = LIGHT;
      const at = mod(this.now.add(plan.z), cycle);
      const into = at.sub(alongX.mul(green.add(amber + clear))).toVar();
      const long = mix(green, float(cycle - 2 * (amber + clear)).sub(green), alongX).toVar();
      const started = step(0, into);
      const isGreen = started.mul(step(into, long)).toVar();
      const isAmber = started.mul(step(long, into)).mul(step(into, long.add(amber))).toVar();
      const isRed = float(1).sub(isGreen).sub(isAmber).max(0).toVar();
      const high = isRed.mul(SIGNAL.lamps[0]).add(isAmber.mul(SIGNAL.lamps[1])).add(isGreen.mul(SIGNAL.lamps[2]));
      const color: V3 = RED.mul(isRed).add(AMBER.mul(isAmber)).add(GREEN.mul(isGreen).mul(0.8));

      const world = vec3(lamp.x, high.add(STREET_Y), lamp.y).toVar();
      const toEye = cameraPosition.sub(world).toVar();
      const distance = toEye.length().max(0.01).toVar();
      toEye.divAssign(distance);
      const seen = smoothstep(0, 0.75, dot(vec3(lamp.z, 0, lamp.w), toEye)).toVar();
      const { fog, glare } = airTo(levels, toEye.negate(), distance, float(5), float(0.5));
      const clearAir = float(1).sub(fog).mul(glare);

      const usual = mix(0.21, 0.5, night);
      const drawn = max(usual, distance.mul(0.0019)).toVar();
      const strength = usual.div(drawn).pow(1.5).mul(mix(1.5, 3, night)).mul(seen);
      const view = cameraViewMatrix.mul(vec4(world.add(toEye.mul(0.12)), 1)).toVar();
      const sprite = cameraProjectionMatrix.mul(vec4(view.xy.add(own.mul(drawn)), view.z, 1));

      // On the wet road the picture covers every place from which water can send the lamp to the eye.
      const level = cameraPosition.xz.sub(lamp.xy).toVar();
      const far = level.length().max(0.5).toVar();
      const toward = level.div(far).toVar();
      const steep = cameraPosition.y.sub(STREET_Y).add(high).max(0.5).div(far).atan().toVar();
      const reach = (lean: number): F => high.div(max(steep.add(lean), 0.05).tan());
      const start = reach(RIPPLED).toVar();
      const end = min(min(reach(-RIPPLED), reach(0).add(IMAGE_RUN)), far.mul(0.9)).toVar();
      const side = vec2(toward.y, toward.x.negate());
      const place = lamp.xy.add(toward.mul(mix(start, end, own.y.mul(0.5).add(0.5)))).add(side.mul(own.x).mul(distance.mul(0.004).add(2.4)));
      const road = vec3(place.x, STREET_Y, place.y).toVar();
      ground.assign(road);
      burning.assign(world);
      const reflected = glossOf(steep.sin()).mul(film).mul(night).mul(seen).mul(1.5);

      light.assign(color.mul(mix(strength, reflected, isFlat)).mul(clearAir));
      q.assign(own);
      flat.assign(isFlat);
      return mix(sprite, beforeRoad(road), isFlat);
    })();
    m.fragmentNode = Fn(() => {
      const pixel = max(max(abs(dFdx(ground.x)), abs(dFdx(ground.z))), max(abs(dFdy(ground.x)), abs(dFdy(ground.z))));
      const image = mirrorOf(ground, burning, float(LENS)).mul(asphaltAt(ground.xz, pixel.mul(0.5).add(0.06))).mul(filmOn(clouds, ground.xz)).mul(smoothstep(1, 0.4, q.y));
      const r2 = dot(q, q).toVar();
      // By day a lens with an edge, at night a glow around it.
      const lens = smoothstep(0.75, 0.45, r2).mul(0.75);
      const halo = float(1).sub(r2).max(0);
      const glow = exp(r2.mul(-10)).add(halo.mul(halo).mul(0.12));
      return vec4(light.mul(mix(mix(lens, glow, night), image, flat)), 1);
    })();
    return m;
  }
}
