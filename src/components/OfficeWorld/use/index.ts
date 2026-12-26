import { Vector3, type Ray } from "three";
import type { WorldPart } from "@site/src/data/office-world";
import { PLACES } from "../objects/places.ts";
import { OBJECTS } from "../objects/registry";
import type { WorldObject } from "../objects/types";
import type { MakeFeature } from "../scene/feature";
import { viewDirection } from "../sim/drone.ts";
import { Aim } from "./aim.ts";
import { AirRoutes } from "./air-route.ts";
import { Autopilot, type Spot } from "./autopilot.ts";
import { distanceTo, passing, sees, type Cast } from "./boxes.ts";
import { Choice, inReach, pointedAt, POINT_REACH } from "./choose.ts";
import { inReadingOrder, neighbour } from "./company.ts";
import { clearOfHouse, dock, hoverSpot, inPicture, onScreen, ViewShift } from "./framing.ts";
import { Glow } from "./glow.ts";
import { LookAround } from "./look-around.ts";
import { neighboursOf } from "./neighbours";
import { overlayOf, type Sight } from "./overlay.ts";
import { Reactions } from "./reactions.ts";

/** A click reaches this far from the camera, metres. */
const CLICK_REACH = 3.4;
/** The reaction of an object is made when the drone comes this near, metres, so that its first use is smooth. */
const READY_WITHIN = 1.2;
/** Share of the flight after which the object is used, so that it answers as the drone arrives. */
const USE_AT = 0.86;
/** The visitor counts as flying until the keys rest for this long, seconds. */
const FLIES_FOR = 2.5;
/** A camera further from the drone than this, metres, still comes from the opening view. */
const CAMERA_NEAR = 0.7;

const NOTHING = { right: 0, bottom: 0 } as const;

/** What the drone is on its way to. `object` is null for a place, and once the object has been used. */
type Errand = {
  id: string;
  object: WorldObject | null;
  /** It only turns to what the keys chose: the choice stays, and nobody has to hear of the flight. */
  quiet?: boolean;
};

/** Finds the object that the visitor means, makes it glow, flies to it and uses it. */
const make: MakeFeature = (world) => {
  const { signals, drone, ball, camera, solids } = world;
  const overlay = overlayOf(signals);
  const cast: Cast = (origin, direction, far) => solids.cast(origin, direction, far);
  const air = new AirRoutes(solids);
  const autopilot = new Autopilot(drone, air, ball.position, world.cut);
  const reactions = new Reactions(world);
  const aim = new Aim(world.renderer.domElement, camera);
  const shift = new ViewShift(camera);
  const view = new Vector3();
  const arrivedParts = new Set<WorldPart>();
  /** Meshes made by code that stand in the scene now. */
  const madeMeshes = new Set<string>();
  const stands = (name: string): boolean => {
    if (!madeMeshes.has(name) && world.scene.children.some((o) => o.name === name)) madeMeshes.add(name);
    return madeMeshes.has(name);
  };
  const there = ({ part, mesh }: WorldObject): boolean => (!part || arrivedParts.has(part)) && (!mesh || stands(mesh));
  const choice = new Choice(OBJECTS, (object, from) => there(object) && sees(object, from, cast), cast, there);
  const together = (a: WorldObject, b: WorldObject): boolean => neighboursOf(a).includes(b);
  const glow = new Glow(world.levels);
  let near: WorldObject | null = null;
  let open: WorldObject | null = null;
  let errand: Errand | null = null;
  /** Chosen for the visitor since the last frame. */
  let given: WorldObject | null = null;
  /** While a panel is open: the neighbour that the visitor points at. */
  let other: WorldObject | null = null;
  const around = new LookAround<WorldObject>();
  let calm = false;
  let flownFor = Infinity;

  for (const part of new Set(OBJECTS.flatMap((o) => o.part ?? [])))
    world.shown(part).then(
      () => arrivedParts.add(part),
      () => undefined,
    );

  const setNear = (object: WorldObject | null): void => {
    if (object === near) return;
    near = object;
    overlay.near = object?.id ?? null;
    signals.emit("near", overlay.near);
  };

  /** Ends the flight, if there is one. */
  const land = (): void => {
    if (!errand) return;
    const { quiet } = errand;
    errand = null;
    if (!quiet) signals.emit("flying", null);
  };

  /** Chooses for the visitor. It counts from the next picture on, when the drone has taken the last step of a flight. */
  const pin = (object: WorldObject): void => {
    given = object;
  };

  const close = (): void => {
    if (!open) return;
    const { id } = open;
    if (!errand) {
      autopilot.release();
      pin(open);
    }
    open = other = null;
    around.stop();
    overlay.looksAround = false;
    reactions.close(id);
    signals.emit("panel", null);
  };

  /** The visitor flies on with the keys: the page keeps the focus off its buttons, or Space would press one. */
  const flyOff = (): void => {
    if (open) overlay.opener = null;
    close();
  };

  const fly = (next: Errand, spot: Spot, arrived: () => void): void => {
    errand = next;
    given = null;
    if (!next.quiet) {
      setNear(null);
      choice.set(null);
      signals.emit("flying", next.id);
    }
    autopilot.go(
      spot,
      {
        arrived: () => {
          arrived();
          land();
          if (!open) autopilot.release();
        },
        // A look around leaves the panel open: the drone only stops holding still for it.
        taken: (by) => {
          land();
          if (by === "keys") flyOff();
        },
      },
      calm,
    );
  };

  /** The drone is at the object. */
  const begin = (object: WorldObject): void => {
    if (open && open !== object) close();
    reactions.use(object);
    signals.emit("used", object.id);
    if (!object.Panel || open === object) return;
    open = object;
    signals.emit("panel", object.id);
  };

  const use = (object: WorldObject): void => {
    // The second press while the drone is on its way.
    if (errand?.object === object) return;
    // From one book to its neighbour, the new one comes at once and the drone follows.
    const swaps = open !== null && open !== object && there(object) && together(open, object);
    const beside =
      swaps ||
      (inReach(object, drone.position) && (object === near || !there(object) || sees(object, drone.position, cast)));
    if (open === object || (beside && !object.Panel)) {
      begin(object);
      return;
    }
    if (open) close();
    if (beside) begin(object);
    else reactions.prepare(object);
    const spot = hoverSpot(object, drone.position, camera, object.Panel ? overlay.covered : NOTHING, air, cast);
    const next: Errand = { id: object.id, object: beside ? null : object };
    fly(next, spot, () => {
      if (next.object) begin(object);
      next.object = null;
      if (!open) pin(object);
    });
  };

  /** Chooses a thing for the visitor, and brings it into the picture when it is not there. */
  const show = (object: WorldObject): void => {
    if (errand) {
      autopilot.release();
      land();
    }
    aim.toMiddle();
    pin(object);
    setNear(object);
    if (inPicture(object, camera)) return;
    const spot = hoverSpot(object, drone.position, camera, NOTHING, air, cast);
    // For less motion the page goes dark while the drone changes place, so there it has to hear of the flight.
    fly({ id: object.id, object: null, quiet: !calm }, spot, () => pin(object));
  };

  /** Where the steps begin when nothing is chosen: at the closest of the things that stand together. */
  const firstHere = (): WorldObject | null => {
    let first: WorldObject | null = null;
    let least = POINT_REACH;
    for (const object of OBJECTS) {
      const away = distanceTo(object, drone.position);
      if (away >= least || !there(object) || neighboursOf(object).length === 0) continue;
      first = object;
      least = away;
    }
    return first;
  };

  /** Goes to the neighbour in the order of the shelf. An open panel takes it in place of its own thing. */
  overlay.step = (by) => {
    // On the way to a place there is nothing to step through yet.
    if (drone.guide || (errand && !errand.object && !errand.quiet && !open)) return;
    const from = open ?? errand?.object ?? (near && neighboursOf(near).length > 0 ? near : null);
    const start = from ?? firstHere();
    if (!start) return;
    const order = inReadingOrder(neighboursOf(start).filter(there), viewDirection(drone, view));
    if (!order.includes(start)) return;
    const next = from ? neighbour(order, start, by) : start;
    if (open || errand?.object) use(next);
    else show(next);
  };

  const stop = [
    signals.on("askUse", (id) => {
      const object = id === null ? near : OBJECTS.find((o) => o.id === id);
      if (id === null && open) {
        if (open.steps) begin(open);
        else close();
      } else if (object) use(object);
    }),
    signals.on("askPlace", (id) => {
      const place = PLACES.find((p) => p.id === id);
      if (!place) return;
      close();
      const spot = clearOfHouse({ ...place.view, at: new Vector3(...place.view.at) }, camera);
      fly({ id, object: null }, spot, () => {
        signals.emit("arrived", id);
        const main = OBJECTS.find((o) => o.id === place.object);
        if (main && there(main)) pin(main);
        // The drone can be here before the object shows.
        else if (main?.part) {
          void world.shown(main.part).then(
            () => !errand && !open && drone.position.distanceTo(spot.at) < 0.3 && pin(main),
            () => undefined,
          );
        }
      });
    }),
    signals.on("askAct", (action) => {
      if (open) reactions.act(open.id, action);
    }),
    signals.on("askClose", close),
    signals.on("reset", () => {
      autopilot.release();
      land();
      close();
    }),
  ];

  /** Makes the reaction of the nearest object that has none yet. A flight of its own stays smooth instead. */
  const makeReady = (): void => {
    if (autopilot.flying || !reactions.idle) return;
    let nearest: WorldObject | null = null;
    let least = READY_WITHIN;
    for (const object of OBJECTS) {
      if (!reactions.isNew(object) || !there(object)) continue;
      const away = distanceTo(object, drone.position);
      if (away >= least) continue;
      nearest = object;
      least = away;
    }
    if (nearest) reactions.prepare(nearest);
  };

  /** Tells the page when the visitor starts to fly by hand, and when that has rested for a moment. */
  const watchHands = (dt: number, active: boolean): void => {
    const before = flownFor < FLIES_FOR;
    flownFor = active ? 0 : flownFor + dt;
    const now = flownFor < FLIES_FOR;
    if (now !== before) overlay.onFlown?.(now);
  };

  /** The neighbour of the thing with the open panel that the visitor points at, when nothing in the hand hides it. */
  const beyond = (shown: WorldObject): WorldObject | null => {
    if (overlay.hides?.(aim.ray)) return null;
    const slack = aim.free ? aim.slack : 0;
    const it = pointedAt(neighboursOf(shown).filter(there), aim.ray, { cast, far: CLICK_REACH, slack, held: other });
    return it !== shown && it?.Panel ? it : null;
  };

  /** While a panel is open: a look that rests on a neighbour takes it, and the free mouse shows what a click takes. */
  const lookOn = (dt: number, shown: WorldObject): void => {
    // Only a thing that makes room for the look can be left by one. The others would hide what the look is on.
    const looks = overlay.hides !== null && !errand && !autopilot.flying && (around.on || !aim.free);
    const taken = around.update(dt, view, looks, () => beyond(shown));
    overlay.looksAround = around.on;
    other = around.on ? around.other : aim.free && !errand ? beyond(shown) : null;
    if (taken && !aim.free) use(taken);
  };

  const underClick = (ray: Ray): WorldObject | null =>
    pointedAt(OBJECTS.filter(there), ray, { cast, far: CLICK_REACH, slack: aim.slack, held: other ?? near });

  /** Where the thing with a next step is held up, or null. */
  const heldUp = (): ReturnType<Reactions["held"]> => (open?.steps && !errand && !other ? reactions.held(open.id) : null);

  /** Whether a click on this line takes that step. */
  const meetsHeld = (ray: Ray): boolean => {
    const box = heldUp();
    return box !== null && passing({ id: "held", ...box }, ray).angle === 0;
  };

  const sight: Sight = { held: false, mark: null };
  /** Tells the page where the prompt and the mark belong in this picture. */
  const draw = (): void => {
    const meant = errand && !errand.quiet ? null : open ? other : near;
    const held = heldUp();
    sight.held = held !== null;
    if (held) sight.object = onScreen(held, camera);
    else if (meant && !open) sight.object = meant.allAround ? null : onScreen(meant, camera);
    else sight.object = undefined;
    sight.mark = !errand && !drone.guide && !aim.free && (open ? around.on : choice.points) ? aim.middle() : null;
    overlay.follow?.(sight);
  };

  return {
    steer: (dt, pilot, look) => {
      const flies = pilot.forward !== 0 || pilot.right !== 0 || pilot.up !== 0;
      if (flies || look.yaw !== 0 || look.pitch !== 0) aim.toMiddle();
      if (autopilot.steer(dt, pilot, look)) return true;
      if (flies) flyOff();
      watchHands(dt, flies);
      return false;
    },
    click: (ray) => {
      // A click on the book in the hand is not meant for the shelf behind it.
      if (open && overlay.hides?.(ray)) return true;
      const locked = document.pointerLockElement !== null;
      if (open && meetsHeld(locked ? aim.ray : ray)) {
        begin(open);
        return true;
      }
      const hit = underClick(locked ? aim.ray : ray);
      // A held mouse has no place of its own on the screen: there the click means what glows.
      const object = locked ? (near ?? hit) : hit;
      if (object) use(object);
      else if (open) close();
      else return false;
      return true;
    },
    update: (frame) => {
      calm = frame.calm;
      const goal = errand?.object;
      if (goal && errand && autopilot.progress > USE_AT) {
        errand.object = null;
        begin(goal);
      }
      aim.update();
      viewDirection(drone, view);
      if (given) choice.pin(given, drone.position, view);
      given = null;
      if (aim.takeMove()) choice.letGo();
      if (open) lookOn(frame.dt, open);
      if (open) setNear(other);
      else if (drone.guide) setNear(null);
      else if (!autopilot.flying) {
        const behind = camera.position.distanceTo(drone.position) < CAMERA_NEAR;
        setNear(choice.update(frame.dt, drone.position, view, behind || aim.free ? aim.ray : undefined));
      }
      aim.hand(aim.free && (meetsHeld(aim.ray) || underClick(aim.ray) !== null));
      // The thing with the open panel is in front of the visitor, in its own colours.
      glow.update(frame, errand?.object ?? other ?? (open ? null : near));
      shift.update(frame.dt, open ? overlay.covered : dock(), frame.calm);
      draw();
      makeReady();
      reactions.update(frame);
    },
    dispose: () => {
      for (const end of stop) end();
      overlay.step = overlay.hides = overlay.near = null;
      aim.dispose();
      autopilot.release();
      reactions.dispose();
      glow.dispose();
      shift.dispose();
    },
  };
};

export default make;
