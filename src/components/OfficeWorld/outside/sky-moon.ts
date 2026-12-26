import { DataTexture, LinearMipmapLinearFilter, NoColorSpace, Vector4, type Texture } from "three";
import type { Mesh, Node } from "three/webgpu";
import { cameraViewMatrix, clamp, dot, exp, inverseSqrt, max, mix, renderGroup, smoothstep, sqrt, texture, uniform, vec2, vec3, vec4 } from "three/tsl";
import { LensCamera } from "../render/lens.ts";
import { MOON, MOON_RADIUS, moonIn } from "./moon-size.ts";
import { buildStars } from "./sky-stars";
import type { Weather } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

export { MOON };
export const TO_MOON = vec3(MOON.x, MOON.y, MOON.z);
const DISC = 0.985;
const RING = 1 - Math.cos(Math.atan(MOON_RADIUS));

const inPicture = uniform(new Vector4()).setGroup(renderGroup).onRenderUpdate(({ camera }, self) => {
  if (camera) moonIn(camera, self.value);
});
const bend = uniform(0).setGroup(renderGroup).onRenderUpdate(({ camera }, self) => {
  self.value = camera instanceof LensCamera ? camera.lens.bend : 0;
});

export const fromMoon = (d: V3): V2 => {
  const v = cameraViewMatrix.mul(vec4(d, 0)).xyz.toVar();
  const flat = v.xy.div(max(v.z.negate(), 0.05)).toVar();
  const bent = flat.mul(bend.add(1).div(sqrt(flat.x.mul(flat.x).add(1)).mul(bend).add(1)));
  return bent.sub(inPicture.xy).div(inPicture.z);
};

export const nearMoon = (d: V3, from: V2 = fromMoon(d)): F =>
  mix(dot(d, TO_MOON), inverseSqrt(dot(from, from).mul(MOON_RADIUS ** 2).add(1)), inPicture.w);

export const moonAir = (near: F): V3 => vec3(0.12, 0.15, 0.21).mul(exp(near.sub(1).mul(5)));

function moonPicture(load: SkyParts["load"]) {
  const standIn = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  standIn.name = "moon.webp";
  standIn.needsUpdate = true;
  const node = texture(standIn);
  const there = uniform(0);
  let asked = false;
  let gone = false;
  let picture: Texture | null = null;
  return {
    node,
    there,
    want: (): void => {
      if (picture) there.value = Math.min(1, there.value + 0.02);
      if (asked) return;
      asked = true;
      load("/models/world/sky/moon.webp").then(
        (loaded) => {
          if (gone) return loaded.dispose();
          loaded.colorSpace = NoColorSpace;
          loaded.generateMipmaps = true;
          loaded.minFilter = LinearMipmapLinearFilter;
          loaded.anisotropy = 4;
          node.value = picture = loaded;
        },
        () => {
          if (!gone) console.warn("[office-next] the moon did not load.");
        },
      );
    },
    dispose: (): void => {
      gone = true;
      standIn.dispose();
      picture?.dispose();
    },
  };
}

type SkyParts = {
  weather: Weather;
  clouds: Texture;
  hidden: (d: V3) => F;
  open: F;
  load: (url: string) => Promise<Texture>;
};

export type MoonlitSky = {
  behind: (d: V3, from: V2, near: F) => V3;
  stars: Mesh;
  update: (open: number) => void;
  dispose: () => void;
};

export function buildMoon({ weather, clouds, hidden, open, load }: SkyParts): MoonlitSky {
  const picture = moonPicture(load);
  const stars = buildStars((d) => clamp(hidden(d).add(smoothstep(0.92, 0.98, nearMoon(d))), 0, 1), open);
  return {
    stars,
    behind: (d, from, near) => {
      const r = from.length().toVar();
      const disc = smoothstep(1.006, 0.99, r).toVar();
      const c = picture.node.sample(clamp(from.mul(DISC * 0.5).add(0.5), 0, 1)).rgb;
      const face = c.mul(c).mul(vec3(1.02, 1, 0.94)).mul(1.5);
      const ring = r.mul(r).mul(RING);
      const high = d.xz.div(max(d.y, 0).add(0.12)).mul(vec2(0.055, 0.16)).add(vec2(0.0034, -0.0016).mul(weather.clock));
      const veil = smoothstep(0.3, 0.85, texture(clouds, high).r).toVar();
      const halo = vec3(0.34, 0.43, 0.62).mul(exp(ring.mul(-48)).mul(veil.mul(0.08).add(0.2)).add(exp(near.sub(1).mul(10)).mul(veil.mul(0.025).add(0.072))));
      return face.mul(disc).mul(veil.mul(-0.3).add(1)).add(halo.mul(disc.oneMinus().mul(0.8).add(0.2))).mul(picture.there);
    },
    update: (open) => {
      if (open > 0) picture.want();
      stars.visible = open > 0;
    },
    dispose: picture.dispose,
  };
}
