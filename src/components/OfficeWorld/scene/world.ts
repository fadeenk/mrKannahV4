import {
  DataTexture,
  MathUtils,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
  type Object3D,
  type Scene,
  type Texture,
} from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { WebGPURenderer } from "three/webgpu";
import { NIGHT_MIX, type Vec3 } from "@site/src/data/office-scene";
import {
  BALL_RADIUS,
  SPAWN,
  START_BYTES,
  WINDOW,
  WORLD_PARTS,
  worldLightmapFile,
  type LightmapKind,
  type WorldPart,
} from "@site/src/data/office-world";
import makeOutside, { outdoorLight, skyLight } from "../outside";
import { AirLight } from "../render/air";
import { Dust } from "../render/dust";
import { createLevels, type Levels } from "../render/levels";
import { Pipeline } from "../render/pipeline";
import { allDrawn, compileAside } from "../render/renderer";
import { parseProbes, RoomReflections, type Outdoors } from "../render/room-light";
import { Surfaces } from "../render/surfaces";
import type { LensCamera } from "../render/lens.ts";
import type { Ease } from "../render/steps.ts";
import type { WorldQuality } from "../render/tiers";
import { PLACES } from "../objects/places.ts";
import { STREET_Y } from "../outside/layout.ts";
import { ShowWish } from "../show/show-wish.ts";
import { confine, fromHome, nextStretch, outdoors as isOutdoors } from "../sim/airspace.ts";
import { createBall, updateBall, wake, type Ball } from "../sim/ball.ts";
import { Collider } from "../sim/collider.ts";
import { createDrone, hitBall, inSteps, look, updateDrone, type Drone, type Pilot } from "../sim/drone.ts";
import { crossedGoal, GOAL, leftGoal, netSheets, touchesNet, wayOut } from "../sim/goal.ts";
import { nookSheets } from "../sim/nooks.ts";
import { RailPush } from "../sim/rail-push.ts";
import { kickClicked } from "../sim/shot.ts";
import type { Signals } from "../sim/signals.ts";
import { Solids } from "../sim/solids.ts";
import { Arrivals } from "./arrivals.ts";
import { Decoder } from "./decoder";
import { deferred, orLeave, type Deferred } from "./deferred.ts";
import { disposeAll } from "./dispose-all.ts";
import { Downloads, tryAgain } from "./downloads.ts";
import { DroneView } from "./drone-view";
import type { Feature, Frame, Look, WorldContext } from "./feature";
import { FEATURES } from "./features";
import { fetchCoat } from "./first-coat.ts";
import { FollowCamera } from "./follow-camera";
import { IntoWindow } from "./into-window";
import { GoalNet } from "./goal-net";
import { Headlight } from "./headlight";
import { letLeavesMove } from "./leaves";
import { loadPicture } from "./picture.ts";
import { dressPart, dressRoom, lightScreen, setClock, sharpenPrints, type RoomModel } from "./room-model";
import { Wardrobe } from "./skins/wardrobe";
import { Turns } from "./turns.ts";

export type WorldUrls = {
  /** Folder of the model files, with a slash at its end. */
  models: string;
  drone: string;
  probes: string;
  lightmaps: string;
  basis: string;
  screenDay: string;
  screenNight: string;
};

export type WorldOptions = {
  urls: WorldUrls;
  quality: WorldQuality;
  signals: Signals;
  audio: Promise<AudioContext>;
  /** Parts to take from the test server's /preview/ folder, without light maps. */
  preview: readonly WorldPart[];
  /** Names of the only features to load, for tests; null loads all. */
  only: readonly string[] | null;
  onProgress: (share: number) => void;
  /** Aborts when the visitor leaves the page: ends the downloads and a start that still runs. */
  leaving: AbortSignal;
};

/** Room light at night over the bake, so the lamp has something to do. */
const NIGHT_DIM = 0.72;
/** The closed room is brighter by day than the open corner that NIGHT_MIX was set for. */
const DAY_EXPOSURE = 0.8;
/** By day the room looks this bright from outdoors, and how fast an eye gets used to the change, 1/s. */
const ROOM_FROM_OUTDOORS = 0.22;
const EYE = 3;
const FLASH_SECONDS = 1.5;
/** After a goal the ball waits in the net, then rolls back out. */
const RETURN_AFTER = 1.7;
/** A ball this far below the floor fell off the balcony. It is back on the rug after some seconds, or when it meets the street. */
const LOST_BALL = -2;
const LOST_SECONDS = 5;
/** Metres from the balcony from which the page shows the way home. */
const FAR = 10;
const CLICK_RADIUS = 0.15;
/** Contacts softer than this, m/s, are not worth a sound. */
const SOFT_BUMP = 0.25;
const SOFT_BOUNCE = 0.2;

/** Who goes first when several things want to compile. */
const NEED = { later: 0, room: 1, outdoors: 2, now: 3 } as const;

const toBall = new Vector3();

/** A model in its materials. */
type Model = { root: Object3D; collider: Collider };

/** A model on its way: first its files are here, and then it shows. */
type Coming = { files: Promise<Model>; shown: Promise<Object3D> };

type Joins = {
  need: () => number;
  /** Hears of the model once it is solid and before it shows, so that what it does to the materials is compiled too. */
  dress?: (root: Object3D) => void;
};

type Parts = {
  scene: Scene;
  camera: LensCamera;
  room: RoomModel;
  reflections: RoomReflections;
  droneView: DroneView;
  net: GoalNet;
  headlight: Headlight;
  air: AirLight;
  dust: Dust;
  pipeline: Pipeline;
  view: FollowCamera;
  intoWindow: IntoWindow;
  decoder: Decoder;
};

export class World {
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly restBall: { position: Vector3; rotation: Quaternion };
  private readonly features = new Map<string, Feature>();
  private readonly parts = new Map<WorldPart, Deferred<Object3D>>();
  private readonly shown = new Map<WorldPart, Deferred<void>>();
  private readonly coming = new Map<WorldPart, Coming>();
  /** The light maps of the parts. */
  private readonly streamed = new Set<string>();
  private readonly arrivals: Arrivals;
  private readonly showWish: ShowWish;
  /** The features that have not started yet, and have not failed to. */
  private readonly starting = new Set(Object.keys(FEATURES));
  private readonly whole = deferred<void>();
  private nightWanted = 1;
  private picture: { share: number; ease: Ease } = { share: 1, ease: 0 };
  private far = false;
  private goals = 0;
  private inGoal = false;
  private lostFor = 0;
  private sinceGoal = Infinity;
  private started = false;
  /** Mirrors keep the last picture of the room: one with the colours of the party would stay after it. */
  private party = false;
  private gone = false;
  /** Two that compile at once break each other in three r187. */
  private readonly turns = new Turns();
  /** Settles after the first picture, which compiles on its own. */
  private readonly begun = deferred<void>();
  private readonly railPush = new RailPush();
  private readonly stops: (() => void)[];
  readonly context: WorldContext;

  private constructor(
    private readonly has: Parts,
    context: Omit<WorldContext, "part" | "shown" | "whole" | "compile" | "wardrobe">,
    private readonly options: WorldOptions,
  ) {
    for (const name of WORLD_PARTS) {
      const waiting = deferred<Object3D>();
      // Nobody may be waiting for a part that fails.
      waiting.promise.catch(() => undefined);
      this.parts.set(name, waiting);
      const showing = deferred<void>();
      showing.promise.catch(() => undefined);
      this.shown.set(name, showing);
    }
    this.arrivals = new Arrivals(PLACES, context.signals);
    this.showWish = new ShowWish(context.signals);
    const compile: WorldContext["compile"] = (root, where) =>
      this.begun.promise.then(() => this.prepare(root, () => (where && this.goesOut ? NEED.outdoors : NEED.later)));
    this.context = {
      ...context,
      part: (name) => (this.parts.get(name) as Deferred<Object3D>).promise,
      shown: (name) => (this.shown.get(name) as Deferred<void>).promise,
      whole: this.whole.promise,
      compile,
      wardrobe: new Wardrobe({ ...context, compile }, has.droneView.root),
    };
    const { ball } = context;
    this.restBall = { position: ball.position.clone(), rotation: ball.rotation.clone() };
    const { headlight } = has;
    this.stops = [
      context.signals.on("askLamp", () => {
        headlight.on = !headlight.on;
        context.signals.emit("lamp", headlight.on);
      }),
      context.signals.on("panel", (id) => (headlight.reads = id !== null)),
      context.signals.on("party", (on) => (this.party = on)),
    ];
    this.spawnDrone();
  }

  /** Loads what the first view at night needs and draws one frame of it. A start that fails leaves nothing behind. */
  static async load(
    renderer: WebGPURenderer,
    scene: Scene,
    camera: LensCamera,
    options: WorldOptions,
  ): Promise<World> {
    const made: { dispose: () => void }[] = [];
    try {
      return await World.make(renderer, scene, camera, options, made);
    } catch (error) {
      disposeAll(made.reverse());
      throw error;
    }
  }

  private static async make(
    renderer: WebGPURenderer,
    scene: Scene,
    camera: LensCamera,
    options: WorldOptions,
    made: { dispose: () => void }[],
  ): Promise<World> {
    const { urls, quality, signals, audio, leaving } = options;
    const keep = <T extends { dispose: () => void }>(thing: T): T => {
      made.push(thing);
      return thing;
    };
    const stay = (): void => {
      if (leaving.aborted) throw leaving.reason;
    };
    const dressDrone = fetchCoat(leaving);
    const downloads = new Downloads(leaving, options.onProgress);
    downloads.expect(START_BYTES);
    const decoder = keep(new Decoder(renderer, downloads, urls.basis));
    const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(decoder.loader);
    const loadModel = async (url: string): Promise<GLTF> => {
      const [file] = await Promise.all([downloads.get(url), decoder.ready]);
      const model = await gltf.parseAsync(file, "");
      if (quality.fine > 0) sharpenPrints(model.scene);
      return model;
    };
    /** The monitor stays dark without its picture; that must not keep the visitor out. */
    const picture = async (url: string): Promise<Texture> => {
      try {
        return await loadPicture(downloads, url);
      } catch (error) {
        stay();
        console.warn("[office-next] a picture of the monitor did not load.", error);
        return new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
      }
    };
    const [roomFile, droneFile, probes, screenDay, screenNight] = await Promise.all([
      loadModel(`${urls.models}world.glb`),
      loadModel(urls.drone),
      downloads.get(urls.probes),
      picture(urls.screenDay),
      picture(urls.screenNight),
    ]);
    stay();

    const levels = createLevels();
    const outdoors: Outdoors = {
      light: (at, normal) => outdoorLight(levels, at, normal),
      sky: (direction) => skyLight(levels, direction),
    };
    const reflections = keep(new RoomReflections(renderer, scene, quality.reflectionSize, outdoors));
    const surfaces = keep(new Surfaces(levels, parseProbes(probes), reflections, outdoors));
    const room = dressRoom(roomFile.scene, surfaces, levels);
    levels.dayMax.value = room.limits.day;
    levels.nightMax.value = room.limits.night;
    levels.glowMax.value = room.limits.glow;
    levels.dim.value = NIGHT_DIM;
    levels.goalAt.value.set(GOAL.x, GOAL.height * 0.55, GOAL.mouthZ * 0.6);
    lightScreen(room.root, surfaces, levels, screenDay, screenNight);
    if (room.hands) setClock(room.hands, new Date());
    scene.add(room.root);

    const headlight = new Headlight(levels, quality.shadowSize);
    scene.add(headlight.lamp, headlight.lamp.target);
    const droneView = new DroneView(droneFile.scene, surfaces, levels);
    scene.add(droneView.root);
    const net = new GoalNet(surfaces, levels);
    scene.add(net.mesh);

    // The ball leaves its place in the file's tree, so its position is its world position.
    scene.attach(room.ball);
    const intoWindow = new IntoWindow();
    intoWindow.add(room.root);
    const ball = createBall(room.ball.position, BALL_RADIUS, room.ball.quaternion);
    const drone = createDrone(new Vector3(...SPAWN.position), SPAWN.yaw);
    const solids = new Solids();
    solids.add(room.collider);
    solids.add(new Collider(netSheets(), 0.06), "ball");
    solids.add(new Collider(nookSheets(), 0.06), "ball");

    const air = new AirLight(levels, headlight.lamp);
    const view = new FollowCamera(camera);
    const world = new World(
      {
        scene,
        camera,
        room,
        reflections,
        droneView,
        net,
        headlight,
        air,
        dust: new Dust(quality.dust, levels, air),
        pipeline: new Pipeline(renderer, scene, camera, levels, air, quality),
        view,
        intoWindow,
        decoder,
      },
      {
        renderer, scene, camera, levels, surfaces, quality, signals, solids, drone, ball,
        cut: () => view.cut(), room: room.root, downloads, loadModel, audio,
      },
      options,
    );
    // From here on the world throws away its parts itself.
    made.length = 0;
    keep(world);
    // The city shows through the window in the first picture.
    world.features.set("outside", await makeOutside(world.context));
    stay();
    dressDrone(world.context.wardrobe);
    world.has.view.open();
    await orLeave(
      Promise.all([
        ...surfaces.atlasNames().flatMap((a) => [world.light(a, "night", true), world.light(a, "glow", true)]),
        world.prepare(scene),
      ]),
      leaving,
    );
    await orLeave(world.begin(), leaving);
    return world;
  }

  /** Draws a first picture and waits for the graphics card, so that Enter finds a world that already moves. */
  private async begin(): Promise<void> {
    const { reflections, pipeline, dust, scene } = this.has;
    this.step(0, { forward: 0, right: 0, up: 0, boost: false }, { yaw: 0, pitch: 0 }, true);
    reflections.capture(this.context.levels.night.value);
    pipeline.setSize(64, 64);
    // The dust reads the lamp's shadow map, which exists only after the lamp has drawn once.
    pipeline.renderScene();
    await pipeline.prepare(dust.mesh);
    scene.add(dust.mesh);
    pipeline.render();
    await allDrawn(this.context.renderer);
    compileAside(this.context.renderer);
    this.begun.resolve();
    this.options.onProgress(1);
  }

  /** The visitor is outdoors, or on the way there. */
  private get goesOut(): boolean {
    return this.arrivals.wanted === "balcony" || isOutdoors(this.context.drone.position);
  }

  /** Compiles a model for the picture and for the reflections, when its turn comes. */
  private async prepare(root: Object3D, need: () => number = () => NEED.later): Promise<void> {
    await this.turns.take(() => this.has.pipeline.prepare(root), need);
    // What is half done goes before its equals.
    await this.turns.take(() => this.has.reflections.prepare(root), () => need() + 0.5);
  }

  private async light(atlas: string, kind: LightmapKind, small: boolean): Promise<void> {
    const file = await this.context.downloads.get(this.options.urls.lightmaps + worldLightmapFile(atlas, kind, small));
    this.context.surfaces.setLightmap(atlas, kind, await this.has.decoder.parse(file));
  }

  /**
   * Loads everything the first view did not need. Each piece that fails leaves the others alone. The parts of the
   * room come one after another; the one that the visitor flies to starts at once (`step`).
   */
  async streamRest(onDayReady: () => void): Promise<void> {
    const { surfaces } = this.context;
    const all = (atlases: string[], kind: LightmapKind): Promise<unknown> =>
      Promise.all(atlases.map((a) => this.light(a, kind, false)));
    const report = (what: string) => (error: unknown) => {
      if (!this.gone) console.warn(`[office-next] ${what} did not load.`, error);
    };
    const features = this.startFeatures(report);
    // The bonsai has a third of the room's triangles, so it follows the first picture.
    const { levels, room: tree } = this.context;
    const bonsai = this.join(`${this.options.urls.models}bonsai.glb`, tree, {
      need: () => NEED.room,
      dress: (root) => letLeavesMove(root, levels),
    });
    void bonsai.shown.catch(report("the bonsai")).then(() => {
      if (!this.gone) this.whole.resolve();
    });
    await bonsai.files.catch(() => undefined);
    for (const name of WORLD_PARTS) {
      const part = this.addPart(name);
      part.shown.catch(report(`the ${name} part`));
      await part.files.catch(() => undefined);
    }
    const streamed = [...this.streamed];
    const room = surfaces.atlasNames().filter((a) => !this.streamed.has(a));
    await all(room, "night").catch(report("the finer night light"));
    await all(room, "glow").catch(report("the finer lamps"));
    // A part that stays dark by day is better than no day; a dark room is not.
    const dayOfParts = (): Promise<unknown> => all(streamed, "day").catch(report("the daylight of a part"));
    const noDay = (error: unknown): void => {
      report("the daylight")(error);
      if (!this.gone) this.context.signals.emit("dayLost");
    };
    await all(room, "day").then(dayOfParts).then(onDayReady, noDay);
    await all(streamed, "night").catch(report("the finer night light"));
    await all(streamed, "glow").catch(report("the finer lamps"));
    await features;
  }

  private async startFeatures(report: (what: string) => (error: unknown) => void): Promise<void> {
    const { only } = this.options;
    await Promise.all(
      Object.keys(FEATURES).map(async (name) => {
        try {
          if (only && !only.includes(name)) return;
          const code = await tryAgain(FEATURES[name], () => this.gone);
          const made = await code.default(this.context);
          if (this.gone) made.dispose();
          else this.features.set(name, made);
        } catch (error) {
          report(`"${name}"`)(error);
          if (!this.gone) this.context.signals.emit("lost", name);
        } finally {
          this.starting.delete(name);
        }
      }),
    );
  }

  /** Loads a part, once. */
  private addPart(name: WorldPart): Coming {
    const known = this.coming.get(name);
    if (known) return known;
    const [waiting, showing] = [this.parts.get(name), this.shown.get(name)] as [Deferred<Object3D>, Deferred<void>];
    const preview = this.options.preview.includes(name);
    const url = `${preview ? "/preview/" : this.options.urls.models}${name}.glb`;
    const part = this.join(url, this.has.scene, {
      need: () => (this.arrivals.wanted === name ? NEED.now : NEED.room),
      dress: waiting.resolve,
    });
    this.coming.set(name, part);
    part.shown.then(
      (root) => {
        if (this.gone) return;
        if (name === "back") this.has.intoWindow.add(root);
        this.arrivals.shows(name);
        showing.resolve();
      },
      (error: unknown) => {
        this.arrivals.fails(name);
        waiting.reject(error);
        showing.reject(error);
      },
    );
    return part;
  }

  /** Loads a model with the small light maps it needs, and puts it into the running world. */
  private join(url: string, parent: Object3D, joins: Joins): Coming {
    const files = this.fetchModel(url);
    return { files, shown: files.then((model) => this.putIn(model, parent, joins)) };
  }

  private async fetchModel(url: string): Promise<Model> {
    const { surfaces, levels, loadModel } = this.context;
    const { scene: root } = await loadModel(url);
    const known = surfaces.atlasNames();
    const collider = dressPart(root, surfaces, levels);
    const atlases = surfaces.atlasNames().filter((a) => !known.includes(a));
    // At once: the daylight of the room must not wait for a part whose light fails here.
    for (const a of atlases) this.streamed.add(a);
    await Promise.all(atlases.flatMap((a) => [this.light(a, "night", true), this.light(a, "glow", true)]));
    return { root, collider };
  }

  private async putIn({ root, collider }: Model, parent: Object3D, { need, dress }: Joins): Promise<Object3D> {
    if (this.gone) return root;
    const takeBack = this.context.solids.add(collider);
    try {
      dress?.(root);
      await new Promise((resolve) => setTimeout(resolve));
      await this.prepare(root, need);
    } catch (error) {
      takeBack();
      throw error;
    }
    if (this.gone) return root;
    parent.add(root);
    this.has.reflections.stale();
    return root;
  }

  /** The visitor pressed Enter: the camera leaves the opening view. */
  enter(): void {
    this.has.view.leave();
  }

  setNight(night: boolean, now = false): void {
    const wanted = night ? 1 : 0;
    if (wanted !== this.nightWanted) this.context.signals.emit("night", night);
    this.nightWanted = wanted;
    if (now) this.context.levels.night.value = wanted;
  }

  /** A click: kicks the ball when it is under the pointer, or uses what is. Returns whether anything took it. */
  click(at: { x: number; y: number } | null): boolean {
    const { ball, solids, signals } = this.context;
    const { camera } = this.has;
    this.raycaster.setFromCamera(camera.toFlat(this.pointer.set(at?.x ?? 0, at?.y ?? 0)), camera);
    const { ray } = this.raycaster;
    const along = toBall.subVectors(ball.position, ray.origin).dot(ray.direction);
    if (along > 0 && ray.at(along, toBall).distanceTo(ball.position) < CLICK_RADIUS) {
      if (solids.cast(ray.origin, ray.direction, along) > along - ball.radius * 1.5) {
        kickClicked(ball, camera.position, solids);
        signals.emit("ballKick");
        return true;
      }
    }
    for (const name of this.features.keys()) if (this.safely(name, (feature) => feature.click?.(ray))) return true;
    return false;
  }

  /** Back to the start: the drone over the rug, the ball on it. */
  reset(): void {
    this.spawnDrone();
    this.returnBall();
    this.context.signals.emit("reset");
  }

  private spawnDrone(): void {
    this.place(SPAWN.position, SPAWN.yaw, -0.12);
  }

  /** Puts the drone somewhere at once, with the camera behind it. */
  place(at: Vec3, yaw: number, pitch: number): void {
    const { drone } = this.context;
    drone.position.set(...at);
    drone.velocity.set(0, 0, 0);
    drone.yaw = yaw;
    drone.pitch = pitch;
    this.has.view.cut();
  }

  private returnBall(): void {
    const { ball } = this.context;
    ball.position.copy(this.restBall.position);
    ball.rotation.copy(this.restBall.rotation);
    ball.velocity.set(0, 0, 0);
    ball.spin.set(0, 0, 0);
    ball.resting = true;
    this.inGoal = false;
    this.sinceGoal = Infinity;
  }

  /** The share of the canvas's width and height that is drawn, and how much light it leaves out. */
  setPicture(share: number, ease: Ease): void {
    this.picture = { share, ease };
    this.has.headlight.shadowEvery = ease > 0 ? 2 : 1;
  }

  frame(delta: number, pilot: Pilot, turn: Look, calm: boolean): void {
    const { pipeline, camera } = this.has;
    const { share, ease } = this.picture;
    camera.lens.spare = pipeline.fine && share === 1;
    this.step(Math.min(delta, 0.05), pilot, turn, calm);
    this.context.renderer.getDrawingBufferSize(this.pointer);
    pipeline.setSize(this.pointer.x, this.pointer.y, share, ease);
    pipeline.render(calm);
  }

  private step(dt: number, pilot: Pilot, turn: Look, calm: boolean): void {
    const { levels, drone, ball, solids, signals } = this.context;
    const { camera, room, net, view, droneView, headlight, reflections, intoWindow } = this.has;
    levels.time.value += dt;

    const night = levels.night.value;
    if (night !== this.nightWanted) {
      const next = calm ? this.nightWanted : MathUtils.damp(night, this.nightWanted, 2.6, dt);
      levels.night.value = Math.abs(next - this.nightWanted) < 0.002 ? this.nightWanted : next;
    }
    const n = levels.night.value;
    levels.led.value = levels.monitor.value = n;
    levels.exposure.value = MathUtils.lerp(NIGHT_MIX.exposure[0] * DAY_EXPOSURE, NIGHT_MIX.exposure[1], n);

    inSteps(drone, dt, (short, part) => {
      const asked = { ...pilot };
      const turned = { yaw: turn.yaw * part, pitch: turn.pitch * part };
      drone.stretch = nextStretch(drone, solids, short);
      const led = [...this.features.keys()].some((name) => this.safely(name, (feature) => feature.steer?.(short, asked, turned)));
      look(drone, turned.yaw, turned.pitch);
      updateDrone(drone, asked, short, solids.forDrone);
      confine(drone.position);
      const push = this.railPush.update(drone, asked, led || drone.guide !== null, short);
      if (push > 0) signals.emit("push", push);
    });
    const far = fromHome(drone.position) > (this.far ? FAR * 0.8 : FAR);
    if (far !== this.far) signals.emit("far", (this.far = far));
    const hit = dt > 0 ? hitBall(drone, ball) : null;
    updateBall(ball, dt, solids.forBall);
    this.lostFor = ball.position.y < LOST_BALL ? this.lostFor + dt : 0;
    if (this.lostFor > LOST_SECONDS || ball.position.y < STREET_Y) this.returnBall();
    this.watchGoal(dt);
    if (hit) signals.emit("ballHit", hit);
    else if (drone.bump > SOFT_BUMP) signals.emit("bump", drone.bump);
    if (ball.impact > SOFT_BOUNCE) signals.emit("ballBounce", ball.impact);

    room.ball.position.copy(ball.position);
    room.ball.quaternion.copy(ball.rotation);
    net.update(dt);
    view.update(drone, dt, solids.forDrone, calm);
    droneView.update(drone, dt, view.room, calm);
    this.context.wardrobe.update(dt, calm);
    headlight.update(droneView, drone, ball, solids, n, dt);
    const seen = camera.position.z > WINDOW.z ? MathUtils.lerp(ROOM_FROM_OUTDOORS, 1, n) : 1;
    levels.roomSeen.value = MathUtils.damp(levels.roomSeen.value, seen, EYE, dt);

    this.arrivals.update(drone);
    const { wanted } = this.arrivals;
    if (wanted) this.addPart(wanted);

    levels.drone.value.copy(drone.position);
    levels.ball.value.copy(ball.position);
    levels.goal.value = Math.max(0, 1 - this.sinceGoal / FLASH_SECONDS) ** 1.6;
    const frame: Frame = { dt, time: levels.time.value, night: n, calm };
    for (const name of this.features.keys()) this.safely(name, (feature) => feature.update?.(frame));
    this.showWish.update(this.features.has("show") ? "here" : this.starting.has("show") ? "coming" : "lost", drone);
    if (this.started && !this.party && reflections.wants(n)) {
      const { roomSeen } = levels;
      const now = roomSeen.value;
      roomSeen.value = 1;
      intoWindow.showAll();
      reflections.capture(n);
      roomSeen.value = now;
    }
    intoWindow.update(camera.position);
    this.started = true;
  }

  /** A feature that throws is taken out, and the flight goes on without it. */
  private safely<T>(name: string, run: (feature: Feature) => T): T | undefined {
    const feature = this.features.get(name);
    if (!feature) return undefined;
    try {
      return run(feature);
    } catch (error) {
      console.warn(`[office-next] "${name}" stopped.`, error);
      this.features.delete(name);
      try {
        feature.dispose();
      } catch {
        // It was broken already.
      }
      return undefined;
    }
  }

  private watchGoal(dt: number): void {
    const { ball, signals } = this.context;
    this.sinceGoal += dt;
    const inside = crossedGoal(ball.position, ball.radius);
    if (ball.velocity.length() > 0.4 && touchesNet(ball.position, ball.radius))
      this.has.net.hit(ball.position, ball.velocity);
    if (inside && !this.inGoal) {
      this.inGoal = true;
      this.sinceGoal = 0;
      this.goals += 1;
      signals.emit("goal", this.goals);
    } else if (this.inGoal && leftGoal(ball.position, ball.radius)) {
      this.inGoal = false;
    }
    if (this.inGoal && this.sinceGoal > RETURN_AFTER && ball.velocity.length() < 0.12) {
      wake(ball);
      wayOut(ball.position, this.restBall.position, ball.velocity);
      this.sinceGoal = 0.6 * RETURN_AFTER;
    }
  }

  /** For checks from the console and from the browser tests. */
  get state(): {
    drone: Drone;
    ball: Ball;
    camera: LensCamera;
    goals: number;
    levels: Levels;
    signals: Signals;
    /** The headlight is on. */
    lamp: boolean;
    features: string[];
    downloaded: number;
  } {
    const { drone, ball, levels, signals, camera, downloads } = this.context;
    const features = [...this.features.keys()];
    const lamp = this.has.headlight.on;
    return { drone, ball, camera, goals: this.goals, levels, signals, lamp, features, downloaded: downloads.received };
  }

  dispose(): void {
    this.gone = true;
    for (const stop of this.stops) stop();
    const { pipeline, dust, air, net, droneView, reflections, decoder, headlight, scene } = this.has;
    const features = [...this.features.values()];
    this.features.clear();
    disposeAll([
      this.arrivals,
      this.showWish,
      ...features,
      this.context.wardrobe,
      pipeline,
      dust,
      air,
      net,
      droneView,
      this.context.surfaces,
      reflections,
      decoder,
      headlight.lamp,
    ]);
    scene.clear();
  }
}
