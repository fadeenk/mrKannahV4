import { CanvasTexture, Color, LinearFilter, Mesh, SRGBColorSpace, Vector2 } from "three";
import type { Node } from "three/webgpu";
import { float, luminance, max, mix, step, texture, uniform, uv, vec2, vec3 } from "three/tsl";
import type { ProbeLitSurface } from "../../render/surfaces";
import type { WorldContext } from "../../scene/feature";
import type { PlaceId, Reaction } from "../types";
import { mover } from "./held";
import { printTexture } from "./print";
import { recording } from "./recording";
import { MEDIA_ASPECT, MEDIA_SHARE, WINDOW_SHARE, appOf, drawScreen } from "./screen-art";

/** Seconds in which an app's window opens. */
const OPENING = 0.42;
const MEDIA_HEIGHT = 480;
/** So dark a mirror, while it is in use, that the headlight of the drone does not wash the page out. */
const GLASS = new Color(0.012, 0.013, 0.014);

/** The page counts from the top left, like the UVs of world.glb. */
function pageTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const t = printTexture(canvas);
  t.flipY = false;
  return t;
}

/** 1 inside the box, 0 outside. */
function inside(at: Node<"vec2">, [x, y, w, h]: readonly number[]): Node<"float"> {
  const from = at.sub(vec2(x + w / 2, y + h / 2)).abs().div(vec2(w / 2, h / 2));
  return step(max(from.x, from.y), 1);
}

/** The desk display: it shows the app that the panel has open, and the recording that plays there. */
export async function makeScreen(world: WorldContext): Promise<Reaction> {
  const { room, surfaces, levels, signals } = world;
  const node = mover(room, "DYN_screen");
  const mesh = node instanceof Mesh ? node : node.children.find((o): o is Mesh => o instanceof Mesh);
  if (!mesh) throw new Error("DYN_screen has no mesh");
  const stock = mesh.material as ProbeLitSurface;
  const asleep = stock.emissiveNode as Node<"vec3"> | null;
  if (!asleep) throw new Error("DYN_screen shows nothing yet");

  let shown = { id: "about", night: levels.night.value >= 0.5 };
  const first = await drawScreen(appOf(shown.id), shown.night);
  let page = pageTexture(first);
  // A texture of its own: three gives two nodes that start with the same texture one place on the graphics card.
  let before = pageTexture(first);
  /** Canvas of the recording, cut to the window's media frame. */
  const film = document.createElement("canvas");
  film.height = MEDIA_HEIGHT;
  film.width = Math.round(MEDIA_HEIGHT * MEDIA_ASPECT);
  const filmContext = film.getContext("2d");
  const filmTexture = new CanvasTexture(film);
  filmTexture.colorSpace = SRGBColorSpace;
  filmTexture.flipY = false;
  filmTexture.generateMipmaps = false;
  filmTexture.minFilter = LinearFilter;

  const swap = uniform(1);
  /** 0 while the display shows what it showed before anybody used it. */
  const awake = uniform(0);
  const playing = uniform(0);
  const at = uv();
  const [wx, wy, ww, wh] = WINDOW_SHARE;
  const middle = vec2(wx + ww / 2, wy + wh / 2);
  const opened = at.sub(middle).div(mix(0.9, 1, swap)).add(middle);
  const from = texture(before, at);
  const to = texture(page, at);
  const app = to.sample(opened);
  const [mx, my, mw, mh] = MEDIA_SHARE;
  const film01 = opened.sub(vec2(mx, my)).div(vec2(mw, mh));
  const frame = texture(filmTexture, film01).rgb;
  // A recording of a white page would glare in the dark room.
  const eased = frame.mul(float(1).sub(luminance(frame).mul(mix(0.2, 0.55, levels.night))));
  const window3 = mix(app.rgb, eased, inside(opened, MEDIA_SHARE).mul(playing));
  const desktop = mix(from.rgb, to.rgb, swap);
  const live = mix(desktop, window3, inside(opened, WINDOW_SHARE).mul(swap)).mul(mix(0.8, 1.05, levels.night));

  const m = surfaces.live();
  m.name = "DisplayScreen in use";
  m.color.copy(stock.color);
  m.roughness = stock.roughness;
  m.emissiveNode = vec3(mix(asleep, live, awake));
  const twin = mesh.clone();
  twin.material = m;
  await world.compile(twin);
  mesh.material = m;

  let open = false;
  let asked = 0;
  let filmAt = -1;
  const source = new Vector2();

  const show = async (id: string, night: boolean): Promise<void> => {
    const turn = ++asked;
    shown = { id, night };
    const canvas = await drawScreen(appOf(id), night);
    if (turn !== asked) return;
    before.dispose();
    before = page;
    page = pageTexture(canvas);
    from.value = before;
    to.value = page;
    swap.value = 0;
  };
  const report = (error: unknown): void => console.warn("[office-next] the display could not draw its page.", error);

  /** Copies the frame that the panel's player shows, cut like CSS `object-fit: cover`. */
  const roll = (player: HTMLVideoElement | null): void => {
    const ready = player !== null && player.readyState >= 2 && player.currentTime > 0;
    playing.value = ready && player.dataset.app === shown.id ? 1 : 0;
    if (!ready || player.currentTime === filmAt) return;
    filmAt = player.currentTime;
    source.set(player.videoWidth, player.videoHeight);
    const scale = Math.max(film.width / source.x, film.height / source.y);
    const [w, h] = [source.x * scale, source.y * scale];
    filmContext?.drawImage(player, (film.width - w) / 2, (film.height - h) / 2, w, h);
    filmTexture.needsUpdate = true;
  };

  return {
    use: () => {
      open = true;
    },
    act: (action) => {
      const [what, which] = action.split(":");
      if (what === "app" && which !== shown.id) show(which, shown.night).catch(report);
      if (what === "place") {
        signals.emit("askClose");
        signals.emit("askPlace", which as PlaceId);
      }
    },
    close: () => {
      open = false;
      if (shown.id !== "about") show("about", shown.night).catch(report);
    },
    update: ({ dt, night, calm }) => {
      if (shown.night !== night >= 0.5) show(shown.id, night >= 0.5).catch(report);
      swap.value = calm ? 1 : Math.min(1, swap.value + dt / OPENING);
      if (open) awake.value = calm ? 1 : Math.min(1, awake.value + dt / 0.3);
      // It goes back to its own picture of the same page once that page is open again.
      else if (shown.id === "about" && swap.value === 1) awake.value = calm ? 0 : Math.max(0, awake.value - dt / 0.5);
      m.color.lerpColors(stock.color, GLASS, awake.value);
      m.metalness = awake.value;
      roll(recording.player);
    },
    dispose: () => {
      asked += 1;
      mesh.material = stock;
      m.dispose();
      before.dispose();
      page.dispose();
      filmTexture.dispose();
    },
  };
}
