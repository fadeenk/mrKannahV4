import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX } from "react";
import { Html } from "@react-three/drei";
import { createPortal, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  CanvasTexture,
  Color,
  DoubleSide,
  LinearSRGBColorSpace,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type Group,
  type Mesh,
  type Object3D,
} from "three";
import { useCalUrl } from "@site/src/components/BookCta/landing-campaign";
import { BOOKING } from "@site/src/data/card-contact";
import { modeAt } from "@site/src/data/daylight";
import type { OfficeMode } from "@site/src/data/office-scene";
import { ActionRegistry } from "./actions";
import { registerHintTarget } from "./hint-pulse";
import { setCursor } from "./primitives";
import { poseInParent, WALL_QUATERNION } from "./showcase-frames";
import listStyles from "./styles.module.css";
import { drawCalendar, dayKey } from "./wall-time-calendar";
import type { DiegeticFeatureProps } from "./zone-props";

const ABOVE_ALL: [number, number] = [16777271, 16777271];
const CLICK_SLOP_PX = 6;
const TAU = Math.PI * 2;
const SWEEP_SECONDS = 0.9;
/**
 * Linear tint on the unlit calendar page, matched to the Cycles references (review/renders,
 * CAM_Showcase and CAM_Overview): the page has no lightmap, so it carries the room light itself.
 */
const CALENDAR_LIGHT = { day: [0.91, 0.88, 0.84], night: [0.44, 0.40, 0.36] } as const;

/** Fallback clock centre from design/office/v2/layout.py CLOCK (three.js x, y, z). */
const CLOCK_CENTRE = new Vector3(0.066, 2.24, -2.28);
/** Fallback calendar centre from layout.py CALENDAR (w 0.40, h 0.37). */
const CALENDAR_CENTRE = new Vector3(0.0145, 1.72, -2.28);

type HandTurns = { hour: number; minute: number; second: number };

function turnsOf(hours: number): HandTurns {
  const h12 = ((hours % 12) + 12) % 12;
  return {
    hour: h12 / 12,
    minute: ((((hours * 60) % 60) + 60) % 60) / 60,
    second: ((((hours * 3600) % 60) + 60) % 60) / 60,
  };
}

/** Interpolates a turn angle along the shorter arc so a sweep never spins more than half a turn. */
function circularLerp(from: number, to: number, t: number): number {
  const delta = ((((to - from + 0.5) % 1) + 1) % 1) - 0.5;
  return ((((from + delta * t) % 1) + 1) % 1);
}

type HandBase = { position: Vector3; quaternion: Quaternion };

const handAxis = new Vector3();
const handTurn = new Quaternion();

/**
 * Turns a hand about the clock centre by `angle`, in radians. The contract puts the hand node's
 * origin on the clock centre; orbiting the origin round the pivot keeps this correct if it drifts.
 */
function turnHand(node: Object3D, base: HandBase, pivot: Vector3, angle: number): void {
  handAxis.set(0, 0, 1).applyQuaternion(base.quaternion);
  handTurn.setFromAxisAngle(handAxis, angle);
  node.quaternion.copy(handTurn).multiply(base.quaternion);
  node.position.copy(base.position).sub(pivot).applyQuaternion(handTurn).add(pivot);
}

function readSize(node: Object3D, fallback: Vector3): Vector3 {
  const raw = node.userData.size as unknown;
  if (Array.isArray(raw) && raw.length === 3 && raw.every((v) => typeof v === "number")) {
    return new Vector3(raw[0], raw[1], raw[2]);
  }
  return fallback;
}

function firstMesh(node: Object3D): Mesh | null {
  let found: Mesh | null = null;
  node.traverse((o) => {
    if (!found && (o as Mesh).isMesh) found = o as Mesh;
  });
  return found;
}

type ClockHit = {
  parent: Object3D;
  position: Vector3;
  quaternion: Quaternion;
  size: Vector3;
};

type CalendarSource = {
  mesh: Mesh;
  parent: Object3D;
  /** The baked DYN page uses v-up UVs; the placeholder mesh uses glTF's top-down UVs. */
  fromBake: boolean;
};

type CalendarFallback = {
  parent: Object3D;
  position: Vector3;
  quaternion: Quaternion;
};

type HandRefs = { hour: Group | null; minute: Group | null; second: Group | null };

/** The wall clock (real local time; click toggles day and night) and the calendar (today; click books a call). */
export default function WallTime({
  scene,
  zone,
  nightMix,
  reduced,
  mode,
  onSetMode,
  onRequestZone,
}: DiegeticFeatureProps): JSX.Element | null {
  /** Clock and calendar are clickable in any zone that shows the wall; in the overview a click still picks the zone. */
  const interactive = zone !== "overview";
  const gl = useThree((s) => s.gl);
  const actions = useMemo(() => new ActionRegistry(), []);
  const bookHref = useCalUrl("office");
  const toggleMode = useCallback(() => {
    onSetMode(mode === "day" ? "night" : "day");
  }, [mode, onSetMode]);

  const [calendarHovered, setCalendarHovered] = useState(false);
  const [today, setToday] = useState(() => new Date());

  // Keep the wall calendar on the visitor's local date across midnight.
  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 80);
      timer = window.setTimeout(() => {
        setToday(new Date());
        schedule();
      }, Math.max(1000, next.getTime() - now.getTime()));
    };
    schedule();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const now = new Date();
      setToday((prev) => (dayKey(prev) === dayKey(now) ? prev : now));
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // HIT_clock, or the layout.py box until the bake writes the empty.
  const clockHit = useMemo<ClockHit>(() => {
    scene.updateWorldMatrix(true, true);
    const node = scene.getObjectByName("HIT_clock");
    if (node?.parent) {
      return {
        parent: node.parent,
        position: node.position.clone(),
        quaternion: node.quaternion.clone(),
        size: readSize(node, new Vector3(0.4, 0.4, 0.06)),
      };
    }
    const parent = scene.getObjectByName("ZONE_showcase") ?? scene;
    const pose = poseInParent(scene, parent, new Vector3(0.092, 2.24, -2.28), WALL_QUATERNION);
    return {
      parent,
      position: pose.position,
      quaternion: pose.quaternion,
      // Zero depth: the press plane sits on the clock glass.
      size: new Vector3(0.38, 0.38, 0),
    };
  }, [scene]);

  // DYN_clock_* movers, or own hands on the placeholder clock until the bake writes them.
  const dynamicHands = useMemo(() => {
    const hour = scene.getObjectByName("DYN_clock_hour");
    const minute = scene.getObjectByName("DYN_clock_minute");
    const second = scene.getObjectByName("DYN_clock_second");
    return hour && minute && second ? { hour, minute, second } : null;
  }, [scene]);

  const handBases = useMemo(() => {
    if (!dynamicHands) return null;
    const read = (node: Object3D): HandBase => ({
      position: node.position.clone(),
      quaternion: node.quaternion.clone(),
    });
    return {
      hour: read(dynamicHands.hour),
      minute: read(dynamicHands.minute),
      second: read(dynamicHands.second),
    };
  }, [dynamicHands]);

  /** Clock centre in the hands' parent frame: HIT_clock, or layout.py until the bake writes it. */
  const handPivot = useMemo(() => {
    if (!dynamicHands) return null;
    scene.updateWorldMatrix(true, true);
    const hit = scene.getObjectByName("HIT_clock");
    const world = hit
      ? hit.getWorldPosition(new Vector3())
      : CLOCK_CENTRE.clone().applyMatrix4(scene.parent?.matrixWorld ?? scene.matrixWorld);
    const parent = dynamicHands.hour.parent ?? scene;
    parent.updateWorldMatrix(true, false);
    return parent.worldToLocal(world.clone());
  }, [scene, dynamicHands]);

  const placeholderHands = useMemo(() => {
    const found: Object3D[] = [];
    for (const name of ["S_showcase_ClockHands", "S_showcase_ClockSecond"]) {
      const node = scene.getObjectByName(name);
      if (node) found.push(node);
    }
    return found;
  }, [scene]);
  useLayoutEffect(() => {
    if (!placeholderHands.length) return;
    const before = placeholderHands.map((node) => node.visible);
    for (const node of placeholderHands) node.visible = false;
    return () => {
      placeholderHands.forEach((node, i) => {
        node.visible = before[i] ?? true;
      });
    };
  }, [placeholderHands]);

  const fallbackClock = useMemo(() => {
    const parent = scene.getObjectByName("ZONE_showcase") ?? scene;
    return { parent, ...poseInParent(scene, parent, CLOCK_CENTRE, WALL_QUATERNION) };
  }, [scene]);
  const fallbackRefs = useRef<HandRefs>({ hour: null, minute: null, second: null });

  // Calendar page: reuse the baked/replacement quad's geometry and transform, with our live canvas.
  const calendarSource = useMemo<CalendarSource | null>(() => {
    scene.updateWorldMatrix(true, true);
    const dyn = scene.getObjectByName("DYN_calendar_page");
    let mesh: Mesh | null = dyn ? firstMesh(dyn) : null;
    const fromBake = Boolean(mesh);
    if (!mesh) {
      const placeholder = scene.getObjectByName("S_showcase_CalendarPage");
      if (placeholder && (placeholder as Mesh).isMesh) mesh = placeholder as Mesh;
    }
    if (!mesh?.parent) return null;
    return { mesh, parent: mesh.parent, fromBake };
  }, [scene]);

  const dateKey = dayKey(today);
  const calendarTexture = useMemo(() => {
    const canvas = document.createElement("canvas");
    drawCalendar(canvas, today);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    if (calendarSource && !calendarSource.fromBake) texture.flipY = false;
    return texture;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateKey, calendarSource]);
  useEffect(() => () => calendarTexture.dispose(), [calendarTexture]);

  useLayoutEffect(() => {
    const mesh = calendarSource?.mesh;
    if (!mesh) return;
    const before = mesh.visible;
    mesh.visible = false;
    return () => {
      mesh.visible = before;
    };
  }, [calendarSource]);

  const fallbackCalendar = useMemo<CalendarFallback | null>(() => {
    if (calendarSource) return null;
    const parent = scene.getObjectByName("ZONE_showcase") ?? scene;
    return { parent, ...poseInParent(scene, parent, CALENDAR_CENTRE, WALL_QUATERNION) };
  }, [scene, calendarSource]);

  const calendarMesh = useRef<Mesh>(null);
  useEffect(() => {
    const mesh = calendarMesh.current;
    return mesh ? registerHintTarget("DYN_calendar_page", mesh) : undefined;
  }, [calendarSource, fallbackCalendar]);

  const clock = useRef<{
    turns: HandTurns;
    lastMode: OfficeMode | null;
    lastNatural: OfficeMode | null;
    minute: number;
    natural: OfficeMode;
    anim: { started: number; from: HandTurns; fixedHours: number; toReal: boolean } | null;
  }>({
    turns: { hour: 0, minute: 0, second: 0 },
    lastMode: null,
    lastNatural: null,
    minute: -1,
    natural: "day",
    anim: null,
  });

  useFrame(() => {
    const now = new Date();
    const realHours =
      now.getHours() +
      now.getMinutes() / 60 +
      now.getSeconds() / 3600 +
      now.getMilliseconds() / 3_600_000;
    const s = clock.current;
    const minute = Math.floor(now.getTime() / 60_000);
    if (minute !== s.minute) {
      s.minute = minute;
      s.natural = modeAt(now);
    }
    const { natural } = s;
    const toReal = mode === natural;
    const fixedHours = mode === "day" ? 10 : 22;
    const dest = turnsOf(toReal ? realHours : fixedHours);
    const first = s.lastMode === null;
    const changed = first || s.lastMode !== mode || s.lastNatural !== natural;
    const stamp = performance.now();

    if (changed) {
      s.lastMode = mode;
      s.lastNatural = natural;
      if (first || reduced) {
        s.anim = null;
        s.turns = dest;
      } else {
        s.anim = { started: stamp, from: { ...s.turns }, fixedHours, toReal };
      }
    }

    let turns: HandTurns;
    if (reduced && s.anim) {
      s.anim = null;
      s.turns = dest;
    }
    if (s.anim) {
      const t = Math.min(1, Math.max(0, (stamp - s.anim.started) / (SWEEP_SECONDS * 1000)));
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const target = turnsOf(s.anim.toReal ? realHours : s.anim.fixedHours);
      turns = {
        hour: circularLerp(s.anim.from.hour, target.hour, eased),
        minute: circularLerp(s.anim.from.minute, target.minute, eased),
        second: circularLerp(s.anim.from.second, target.second, eased),
      };
      if (t >= 1) {
        s.anim = null;
        turns = target;
      }
    } else {
      turns = dest;
    }
    s.turns = turns;

    if (dynamicHands && handBases && handPivot) {
      turnHand(dynamicHands.hour, handBases.hour, handPivot, -turns.hour * TAU);
      turnHand(dynamicHands.minute, handBases.minute, handPivot, -turns.minute * TAU);
      turnHand(dynamicHands.second, handBases.second, handPivot, -turns.second * TAU);
    }
    const refs = fallbackRefs.current;
    if (refs.hour) refs.hour.rotation.z = -turns.hour * TAU;
    if (refs.minute) refs.minute.rotation.z = -turns.minute * TAU;
    if (refs.second) refs.second.rotation.z = -turns.second * TAU;
  });

  const night = nightMix >= 0.5;
  const calendarTint = useMemo(() => {
    const t = Math.min(1, Math.max(0, nightMix));
    const lift = calendarHovered ? 1.12 : 1;
    const mix = (day: number, night: number) => (day + (night - day) * t) * lift;
    return new Color().setRGB(
      mix(CALENDAR_LIGHT.day[0], CALENDAR_LIGHT.night[0]),
      mix(CALENDAR_LIGHT.day[1], CALENDAR_LIGHT.night[1]),
      mix(CALENDAR_LIGHT.day[2], CALENDAR_LIGHT.night[2]),
      LinearSRGBColorSpace,
    );
  }, [nightMix, calendarHovered]);

  const calendarHandlers = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      if (!interactive) return;
      e.stopPropagation();
      setCalendarHovered(true);
      setCursor(gl.domElement, "pointer");
    },
    onPointerOut: (e: ThreeEvent<PointerEvent>) => {
      if (!interactive) return;
      e.stopPropagation();
      setCalendarHovered(false);
      setCursor(gl.domElement, "");
    },
    onPointerDown: (e: ThreeEvent<PointerEvent>) => {
      if (interactive) e.stopPropagation();
    },
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      if (interactive) e.stopPropagation();
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (e.delta > CLICK_SLOP_PX) return;
      if (!interactive) {
        onRequestZone("showcase");
        return;
      }
      actions.run("book");
    },
  };

  return (
    <>
      {/* Clock press target; in the overview events pass through and pick the Showcase zone. */}
      {createPortal(
        <group position={clockHit.position} quaternion={clockHit.quaternion}>
          <mesh
            position={[0, 0, clockHit.size.z / 2 + 0.002]}
            onPointerOver={(e: ThreeEvent<PointerEvent>) => {
              if (!interactive) return;
              e.stopPropagation();
              setCursor(gl.domElement, "pointer");
            }}
            onPointerOut={(e: ThreeEvent<PointerEvent>) => {
              if (!interactive) return;
              e.stopPropagation();
              setCursor(gl.domElement, "");
            }}
            onPointerDown={(e: ThreeEvent<PointerEvent>) => {
              if (interactive) e.stopPropagation();
            }}
            onPointerMove={(e: ThreeEvent<PointerEvent>) => {
              if (interactive) e.stopPropagation();
            }}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              if (e.delta > CLICK_SLOP_PX) return;
              if (!interactive) {
                onRequestZone("showcase");
                return;
              }
              actions.run("clock");
            }}
          >
            <planeGeometry args={[clockHit.size.x, clockHit.size.y]} />
            <meshBasicMaterial
              color="#25c2a0"
              transparent
              opacity={0}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>,
        clockHit.parent,
      )}

      {dynamicHands
        ? null
        : createPortal(
            <group position={fallbackClock.position} quaternion={fallbackClock.quaternion}>
              <group
                ref={(el) => {
                  fallbackRefs.current.hour = el;
                }}
              >
                <mesh position={[0, 0.042, 0.0002]}>
                  <boxGeometry args={[0.012, 0.084, 0.0008]} />
                  <meshStandardMaterial color="#1a1a1a" emissive="#1a1a1a" emissiveIntensity={0.2} roughness={0.4} />
                </mesh>
              </group>
              <group
                ref={(el) => {
                  fallbackRefs.current.minute = el;
                }}
              >
                <mesh position={[0, 0.06, 0.0005]}>
                  <boxGeometry args={[0.008, 0.12, 0.0008]} />
                  <meshStandardMaterial color="#1a1a1a" emissive="#1a1a1a" emissiveIntensity={0.2} roughness={0.4} />
                </mesh>
              </group>
              <group
                ref={(el) => {
                  fallbackRefs.current.second = el;
                }}
              >
                <mesh position={[0, 0.073, 0.0008]}>
                  <boxGeometry args={[0.003, 0.146, 0.0006]} />
                  <meshStandardMaterial color="#2e8555" emissive="#2e8555" emissiveIntensity={0.2} roughness={0.4} />
                </mesh>
              </group>
            </group>,
            fallbackClock.parent,
          )}

      {calendarSource
        ? createPortal(
            <mesh
              key={calendarSource.mesh.uuid}
              ref={calendarMesh}
              geometry={calendarSource.mesh.geometry}
              position={calendarSource.mesh.position}
              quaternion={calendarSource.mesh.quaternion}
              scale={calendarSource.mesh.scale}
              {...calendarHandlers}
            >
              <meshBasicMaterial map={calendarTexture} color={calendarTint} side={DoubleSide} toneMapped={false} />
            </mesh>,
            calendarSource.parent,
          )
        : fallbackCalendar
          ? createPortal(
              <group position={fallbackCalendar.position} quaternion={fallbackCalendar.quaternion}>
                <mesh ref={calendarMesh} {...calendarHandlers}>
                  <planeGeometry args={[0.4, 0.37]} />
                  <meshBasicMaterial map={calendarTexture} color={calendarTint} side={DoubleSide} toneMapped={false} />
                </mesh>
              </group>,
              fallbackCalendar.parent,
            )
          : null}

      {zone === "showcase" ? (
        <Html calculatePosition={(_, __, size) => [0, size.height]} zIndexRange={ABOVE_ALL}>
          <section className={listStyles.actions} aria-label="Wall clock and calendar actions">
            <ul>
              <li>
                <button ref={actions.ref("clock")} type="button" onClick={toggleMode}>
                  {mode === "day" ? "Switch the clock to night" : "Switch the clock to day"}
                </button>
              </li>
              <li>
                <a
                  ref={actions.ref("book")}
                  href={bookHref}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {BOOKING.label}
                  <span className={listStyles.srOnly}> (opens in a new tab)</span>
                </a>
              </li>
            </ul>
          </section>
        </Html>
      ) : null}
    </>
  );
}
