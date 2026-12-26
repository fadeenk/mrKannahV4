import { Scene } from "three";
import type { WebGPURenderer } from "three/webgpu";
import type { WorldPart } from "@site/src/data/office-world";
import { Governor } from "../render/governor";
import { LensCamera } from "../render/lens.ts";
import { backendOf, createRenderer, disposeRenderer, type Backend } from "../render/renderer";
import { costOf, pictureOf, type Step, type View } from "../render/steps.ts";
import { pickTier, type Tier } from "../render/tiers";
import type { WorldLink } from "../ui/types";
import { deferred } from "./deferred";
import { disposeAll } from "./dispose-all.ts";
import { PilotInput } from "./pilot-input";
import { World, type WorldUrls } from "./world";

/** Why there is no world: no 3D graphics, a file that did not come, or a world that ran and broke. */
export type StopReason = "unsupported" | "load" | "stopped";

export type StageEvents = {
  onBackend: (backend: Backend) => void;
  onProgress: (share: number) => void;
  onReady: () => void;
  onDayReady: () => void;
  onLock: (locked: boolean) => void;
  onError: (error: unknown, reason: StopReason) => void;
  /** Even the lightest graphics are too slow here. */
  onTooSlow: () => void;
  /** The visitor asked for less motion. Read every frame. */
  calm: () => boolean;
};

export type StageOptions = {
  urls: WorldUrls;
  link: WorldLink;
  forceWebGL: boolean;
  /** Keeps the world for checks as window.officeWorld. */
  debug: boolean;
  preview: readonly WorldPart[];
  only: readonly string[] | null;
};

const planOf = ({ canvas, quality }: Tier) => ({ canvas, fine: quality.fine > 0 });

/** Owns the canvas, the renderer and the frame loop, and puts the world in them. */
export class Stage {
  private readonly canvas = document.createElement("canvas");
  private readonly camera = new LensCamera(60, 1, 0.012, 720);
  private readonly audio = deferred<AudioContext>();
  private readonly pilot: PilotInput;
  private readonly resize = new ResizeObserver(() => this.fit());
  private renderer: WebGPURenderer | null = null;
  private world: World | null = null;
  private speakers: AudioContext | null = null;
  private tier: Tier | null = null;
  private step: Step | null = null;
  private canvasNow = "";
  private night = true;
  private readonly leaving = new AbortController();

  constructor(
    private readonly host: HTMLElement,
    private readonly options: StageOptions,
    private readonly events: StageEvents,
  ) {
    host.append(this.canvas);
    this.pilot = new PilotInput(this.canvas, options.link.stick, {
      onClick: (at) => {
        const taken = this.world?.click(at) ?? false;
        if (!taken && at) this.pilot.lock();
      },
      onUse: () => options.link.signals.emit("askUse", null),
      onLamp: () => options.link.signals.emit("askLamp"),
      onReset: () => this.world?.reset(),
      onLock: events.onLock,
    });
    this.start().catch((error: unknown) => this.fail(error, this.renderer ? "load" : "unsupported"));
  }

  private get gone(): boolean {
    return this.leaving.signal.aborted;
  }

  private fail(error: unknown, reason: StopReason): void {
    if (this.gone) return;
    this.renderer?.setAnimationLoop(null);
    this.events.onError(error, reason);
  }

  private async start(): Promise<void> {
    const { options, events } = this;
    const renderer = await createRenderer(this.canvas, options.forceWebGL);
    if (this.gone) return disposeRenderer(renderer);
    this.renderer = renderer;
    const report = renderer.onDeviceLost;
    renderer.onDeviceLost = (info) => {
      report.call(renderer, info);
      this.fail(new Error(`${info.api}: ${info.message}`), "stopped");
    };
    const backend = backendOf(renderer);
    events.onBackend(backend);
    const tier = (this.tier = pickTier(backend));
    this.step = tier.steps[0];
    this.resize.observe(this.host);
    this.watchScreen();
    this.fit();

    const world = await World.load(renderer, new Scene(), this.camera, {
      urls: options.urls,
      quality: tier.quality,
      signals: options.link.signals,
      audio: this.audio.promise,
      preview: options.preview,
      only: options.only,
      onProgress: events.onProgress,
      leaving: this.leaving.signal,
    });
    this.world = world;
    this.fit();
    world.setNight(this.night, true);
    if (options.debug) (window as unknown as { officeWorld: World }).officeWorld = world;
    this.run(renderer, world, tier);
    events.onReady();
    // The visitor flies already: what goes wrong from here on must not take the world away.
    await world.streamRest(events.onDayReady).catch((error: unknown) => console.warn("[office-next]", error));
  }

  private run(renderer: WebGPURenderer, world: World, tier: Tier): void {
    const governor = new Governor(tier, {
      draw: (step) => {
        this.step = step;
        this.fit();
      },
      cost: (step) => costOf(planOf(tier), step, this.view),
      tooSlow: this.events.onTooSlow,
    });
    const busy = new Set<string>();
    for (const what of ["show", "party"] as const) {
      const off = this.options.link.signals.on(what, (on) => (on ? busy.add(what) : busy.delete(what)));
      this.leaving.signal.addEventListener("abort", off);
    }
    let last = performance.now();
    renderer.setAnimationLoop((now: number) => {
      const delta = Math.max(0, now - last) / 1000;
      last = now;
      try {
        // New buffers in the middle of the show or the party would be a hitch. A new size empties the canvas, so it comes
        // before the picture.
        if (busy.size === 0) governor.frame(delta);
        world.frame(delta, this.pilot.read(), this.pilot.takeLook(delta), this.events.calm());
      } catch (error) {
        this.fail(error, "stopped");
      }
    });
  }

  /** A window on another screen can keep its size, and then nothing else tells of the new pixels. */
  private watchScreen(): void {
    if (this.gone) return;
    const same = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    const onChange = (): void => {
      this.fit();
      this.watchScreen();
    };
    same.addEventListener("change", onChange, { once: true, signal: this.leaving.signal });
  }

  private get view(): View {
    const { clientWidth: width, clientHeight: height } = this.host;
    return { width, height, pixelRatio: window.devicePixelRatio };
  }

  private fit(): void {
    const { renderer, tier, step, view } = this;
    if (!renderer || !tier || !step || view.width === 0 || view.height === 0) return;
    const { pixelRatio, share } = pictureOf(planOf(tier), step, view);
    const canvas = [view.width, view.height, pixelRatio].join();
    if (this.canvasNow !== canvas) {
      this.canvasNow = canvas;
      this.camera.aspect = view.width / view.height;
      this.camera.updateProjectionMatrix();
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(view.width, view.height);
    }
    this.world?.setPicture(share, step.ease);
  }

  /** The visitor pressed Enter: takes the mouse, gives the keys to the drone and starts the sound. Call it in the click. */
  enter(): void {
    this.pilot.enabled = true;
    this.pilot.lock();
    this.world?.enter();
    try {
      this.audio.resolve((this.speakers = new AudioContext()));
    } catch (error) {
      console.warn("[office-next] this browser gives no sound.", error);
    }
    this.options.link.signals.emit("enter");
  }

  setNight(night: boolean): void {
    this.night = night;
    this.world?.setNight(night);
  }

  dispose(): void {
    this.leaving.abort(new Error("The visitor left the page."));
    this.resize.disconnect();
    this.renderer?.setAnimationLoop(null);
    disposeAll([this.pilot, this.world]);
    if (this.renderer) disposeRenderer(this.renderer).catch((error: unknown) => console.warn("[office-next]", error));
    this.canvas.remove();
    // The sound fades out and closes it. Without that feature nobody would.
    const { speakers } = this;
    if (speakers) window.setTimeout(() => speakers.state !== "closed" && void speakers.close(), 1000);
  }
}
