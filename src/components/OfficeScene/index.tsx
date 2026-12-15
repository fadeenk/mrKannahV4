import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type JSX,
} from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  CSS3DObject,
  CSS3DRenderer,
} from "three/examples/jsm/renderers/CSS3DRenderer.js";
import {
  ClientsObject3D,
  LanyardBadge3D,
  MonitorOS,
  PlaygroundCallout3D,
  ShowcasePlaque3D,
  WallCalendar3D,
  type ClientsItemId,
} from "@site/src/components/OfficeDiegetic";
import type {
  MonitorAppId,
  OfficeZoneId,
  PlaygroundItemId,
  TimeMode,
} from "@site/src/data/office";
import styles from "./styles.module.css";

export type OfficeSceneHandle = {
  kickBall: () => void;
  pulseDragonBall: () => void;
  rollHauntDie: () => number;
};

type OfficeSceneProps = {
  activeZone: OfficeZoneId;
  selectedSub?: string;
  calendarOpen: boolean;
  timeMode: TimeMode;
  years: number;
  onSelectZone: (zone: OfficeZoneId, sub?: string) => void;
  onSubChange: (sub?: string) => void;
  onCycleTime: () => void;
  onOpenCalendar: () => void;
  onCloseCalendar: () => void;
  onWebGlError: () => void;
};

type CameraPreset = {
  pos: [number, number, number];
  target: [number, number, number];
  /** Minimum horizontal width in meters that must fit cleanly on narrow portrait screens. */
  fitWidth: number;
};

/** 1 Three.js meter = 1000 CSS pixels -> keeps CSS3D text razor-sharp in Chromium/WebKit. */
const CSS_SCALE = 1000;

/**
 * Blender (x, y, z) -> glTF / Three.js (x, z, -y).
 */
const ZONE_CAMERAS: Record<OfficeZoneId, CameraPreset> = {
  overview: {
    pos: [8.4, 6.65, 8.6],
    target: [-0.04, 1.32, -0.04],
    fitWidth: 5.5,
  },
  clients: {
    pos: [-0.36, 1.84, 0.36],
    target: [-0.68, 1.18, -1.48],
    fitWidth: 1.55,
  },
  apps: {
    // Framed flush on the iMac bezel + silver chin + keyboard edge
    pos: [0.36, 1.41, 0.24],
    target: [0.36, 1.41, -1.44],
    fitWidth: 1.04,
  },
  showcase: {
    pos: [-0.28, 2.28, 1.65],
    target: [-0.42, 2.24, -1.9],
    fitWidth: 2.35,
  },
  contact: {
    // Framed tightly on the hanging frosted-glass lanyard badge + green strap & brass peg
    pos: [1.48, 1.72, -1.04],
    target: [1.48, 1.71, -1.85],
    fitWidth: 0.24,
  },
  playground: {
    pos: [1.55, 1.82, 1.35],
    target: [-1.42, 0.56, -0.04],
    fitWidth: 1.95,
  },
};

const CALENDAR_CAMERA: CameraPreset = {
  pos: [1.22, 2.52, -0.58],
  target: [1.22, 2.52, -1.9],
  fitWidth: 0.56,
};

/** 5 Framed recognitions on the back wall (Z = -1.898), matching WALL_RECOGNITION order. */
const FRAME_ANCHORS: readonly {
  idx: number;
  label: string;
  center: [number, number, number];
  size: [number, number, number];
  plaquePos: [number, number, number];
  cam: CameraPreset;
}[] = [
  {
    idx: 0,
    label: "US Patent 10,551,496 B2 (2020)",
    center: [-1.04, 2.54, -1.9],
    size: [0.56, 0.72, 0.1],
    plaquePos: [-1.04, 1.94, -1.86],
    cam: {
      pos: [-0.98, 2.36, -0.25],
      target: [-1.04, 2.36, -1.9],
      fitWidth: 0.92,
    },
  },
  {
    idx: 1,
    label: "US Patent 10,212,542 B2 (2019)",
    center: [-0.42, 2.54, -1.9],
    size: [0.56, 0.72, 0.1],
    plaquePos: [-0.42, 1.94, -1.86],
    cam: {
      pos: [-0.36, 2.36, -0.25],
      target: [-0.42, 2.36, -1.9],
      fitWidth: 0.92,
    },
  },
  {
    idx: 2,
    label: "TechAlley Showcase (2022)",
    center: [-1.14, 1.88, -1.9],
    size: [0.38, 0.46, 0.1],
    plaquePos: [-0.62, 1.88, -1.86],
    cam: {
      pos: [-0.88, 1.88, -0.45],
      target: [-0.88, 1.88, -1.9],
      fitWidth: 0.92,
    },
  },
  {
    idx: 3,
    label: "TechCrunch Series B (2021)",
    center: [-0.68, 1.88, -1.9],
    size: [0.5, 0.38, 0.1],
    plaquePos: [-0.68, 1.44, -1.86],
    cam: {
      pos: [-0.68, 1.72, -0.35],
      target: [-0.68, 1.72, -1.9],
      fitWidth: 0.88,
    },
  },
  {
    idx: 4,
    label: "San Diego Cool Companies (2019)",
    center: [-0.25, 1.88, -1.9],
    size: [0.35, 0.4, 0.1],
    plaquePos: [-0.25, 1.44, -1.86],
    cam: {
      pos: [-0.25, 1.72, -0.35],
      target: [-0.25, 1.72, -1.9],
      fitWidth: 0.88,
    },
  },
];

/** Physical 3D origin & inspection camera for each Clients desk/pinboard item. */
const CLIENTS_ITEM_META: Record<
  ClientsItemId,
  {
    origin: [number, number, number];
    inspectPos: [number, number, number];
    cam: CameraPreset;
    scale: number;
  }
> = {
  portico: {
    origin: [-0.92, 0.98, -1.3],
    inspectPos: [-0.72, 1.24, -1.04],
    cam: {
      pos: [-0.55, 1.42, 0.18],
      target: [-0.72, 1.23, -1.04],
      fitWidth: 0.56,
    },
    scale: 0.92,
  },
  agi: {
    origin: [-0.88, 0.94, -1.24],
    inspectPos: [-0.72, 1.24, -1.04],
    cam: {
      pos: [-0.55, 1.42, 0.18],
      target: [-0.72, 1.23, -1.04],
      fitWidth: 0.56,
    },
    scale: 0.92,
  },
  assessment: {
    origin: [-0.58, 1.02, -1.34],
    inspectPos: [-0.54, 1.24, -1.06],
    cam: {
      pos: [-0.4, 1.42, 0.24],
      target: [-0.54, 1.23, -1.06],
      fitWidth: 0.56,
    },
    scale: 0.78,
  },
  project: {
    origin: [-0.44, 1.02, -1.32],
    inspectPos: [-0.44, 1.24, -1.06],
    cam: {
      pos: [-0.32, 1.42, 0.24],
      target: [-0.44, 1.23, -1.06],
      fitWidth: 0.56,
    },
    scale: 0.78,
  },
  retainer: {
    origin: [-0.3, 1.02, -1.3],
    inspectPos: [-0.36, 1.24, -1.06],
    cam: {
      pos: [-0.26, 1.42, 0.24],
      target: [-0.36, 1.23, -1.06],
      fitWidth: 0.56,
    },
    scale: 0.78,
  },
  "quote-0": {
    origin: [-1.02, 1.39, -1.89],
    inspectPos: [-0.94, 1.41, -1.56],
    cam: {
      pos: [-0.76, 1.48, -0.05],
      target: [-0.88, 1.4, -1.56],
      fitWidth: 0.62,
    },
    scale: 0.72,
  },
  "quote-1": {
    origin: [-0.7, 1.39, -1.89],
    inspectPos: [-0.7, 1.41, -1.56],
    cam: {
      pos: [-0.62, 1.48, -0.05],
      target: [-0.7, 1.4, -1.56],
      fitWidth: 0.62,
    },
    scale: 0.72,
  },
  "quote-2": {
    origin: [-0.38, 1.39, -1.89],
    inspectPos: [-0.42, 1.41, -1.56],
    cam: {
      pos: [-0.4, 1.48, -0.05],
      target: [-0.44, 1.4, -1.56],
      fitWidth: 0.62,
    },
    scale: 0.72,
  },
};

/** 3D diegetic callout anchor & close-up camera for each Playground prop. */
const PLAYGROUND_META: Record<
  PlaygroundItemId,
  {
    calloutPos: [number, number, number];
    cam: CameraPreset;
  }
> = {
  dj: {
    calloutPos: [-1.45, 1.18, 0.24],
    cam: {
      pos: [0.45, 1.42, 0.88],
      target: [-1.48, 0.96, 0.24],
      fitWidth: 0.72,
    },
  },
  arduino: {
    calloutPos: [-1.45, 1.12, -0.42],
    cam: {
      pos: [0.35, 1.35, 0.25],
      target: [-1.48, 0.94, -0.42],
      fitWidth: 0.68,
    },
  },
  dragonball: {
    calloutPos: [-1.45, 1.12, -0.72],
    cam: {
      pos: [0.35, 1.35, -0.05],
      target: [-1.48, 0.94, -0.72],
      fitWidth: 0.68,
    },
  },
  betrayal: {
    calloutPos: [-1.36, 0.68, -0.1],
    cam: {
      pos: [0.42, 0.98, 0.56],
      target: [-1.42, 0.5, -0.1],
      fitWidth: 0.72,
    },
  },
  soccer: {
    calloutPos: [0.14, 0.64, 0.28],
    cam: {
      pos: [1.55, 1.65, 1.75],
      target: [-0.3, 0.42, 0.18],
      fitWidth: 1.45,
    },
  },
};

type HotspotAnchor = {
  id: string;
  label: string;
  world: [number, number, number];
  accent?: "mint" | "gold";
  action:
    | { type: "zone"; zone: OfficeZoneId; sub?: string }
    | { type: "cycleTime" }
    | { type: "calendar" };
};

const HOTSPOTS: readonly HotspotAnchor[] = [
  {
    id: "clients",
    label: "Clients · Folders, Cards & Quotes",
    world: [-0.68, 1.14, -1.3],
    action: { type: "zone", zone: "clients" },
  },
  {
    id: "apps",
    label: "Computer OS · Apps, About & Calendar",
    world: [0.36, 1.45, -1.45],
    action: { type: "zone", zone: "apps" },
  },
  {
    id: "showcase",
    label: "Showcase Wall · 5 Framed Recognitions",
    world: [-0.68, 2.34, -1.88],
    action: { type: "zone", zone: "showcase" },
  },
  {
    id: "contact",
    label: "Hanging Lanyard · Digital Card",
    world: [1.48, 1.72, -1.88],
    action: { type: "zone", zone: "contact" },
  },
  {
    id: "calendar",
    label: "Wall Calendar · Book a call",
    world: [1.22, 2.52, -1.89],
    accent: "mint",
    action: { type: "calendar" },
  },
  {
    id: "led",
    label: "Corner LED · Shift time of day",
    world: [-1.2, 1.42, -1.66],
    accent: "mint",
    action: { type: "cycleTime" },
  },
  {
    id: "playground",
    label: "Playground · DJ, Pi, Dragon Ball & Betrayal",
    world: [-1.58, 0.84, -0.18],
    accent: "gold",
    action: { type: "zone", zone: "playground" },
  },
];

type ColliderAction =
  | { type: "zone"; zone: OfficeZoneId; sub?: string }
  | { type: "cycleTime" }
  | { type: "calendar" }
  | { type: "playground"; item: PlaygroundItemId };

type ColliderSpec = {
  name: string;
  label: string;
  center: [number, number, number];
  size: [number, number, number];
  hoverCardIdx?: number;
  hoverFolder?: boolean;
  action: ColliderAction;
};

const COLLIDERS: readonly ColliderSpec[] = [
  {
    name: "col_led",
    label: "Corner LED · Click to shift time",
    center: [-1.2, 1.32, -1.66],
    size: [0.24, 0.88, 0.24],
    action: { type: "cycleTime" },
  },
  {
    name: "col_clock",
    label: "Wall Clock · Click to shift time",
    center: [0.56, 2.56, -1.9],
    size: [0.54, 0.54, 0.14],
    action: { type: "cycleTime" },
  },
  {
    name: "col_calendar",
    label: "Wall Calendar · Click to book a call",
    center: [1.22, 2.52, -1.9],
    size: [0.5, 0.52, 0.14],
    action: { type: "calendar" },
  },
  {
    name: "col_lanyard",
    label: "Lanyard Badge · Click to inspect & flip QR",
    center: [1.48, 1.76, -1.89],
    size: [0.26, 0.6, 0.14],
    action: { type: "zone", zone: "contact" },
  },
  ...FRAME_ANCHORS.map(
    (f): ColliderSpec => ({
      name: `col_frame_${f.idx}`,
      label: `${f.label} · Click to inspect`,
      center: f.center,
      size: f.size,
      action: { type: "zone", zone: "showcase", sub: String(f.idx) },
    }),
  ),
  {
    name: "col_monitor",
    label: "Studio Computer · Click to use OS",
    center: [0.36, 1.38, -1.46],
    size: [1.04, 0.78, 0.22],
    action: { type: "zone", zone: "apps" },
  },
  // Individual Clients desk objects: 2 folders + 3 upright engagement cards + 3 pinned quotes!
  {
    name: "col_folder_portico",
    label: "Portico Folder · Click to open dossier",
    center: [-0.92, 0.96, -1.3],
    size: [0.38, 0.08, 0.44],
    hoverFolder: true,
    action: { type: "zone", zone: "clients", sub: "portico" },
  },
  {
    name: "col_folder_agi",
    label: "American Growth Insurance Folder · Click to open",
    center: [-0.88, 0.91, -1.16],
    size: [0.36, 0.06, 0.18],
    action: { type: "zone", zone: "clients", sub: "agi" },
  },
  {
    name: "col_card_0",
    label: "Delivery Assessment Card · Click to lift",
    center: [-0.58, 1.03, -1.34],
    size: [0.14, 0.24, 0.12],
    hoverCardIdx: 0,
    action: { type: "zone", zone: "clients", sub: "assessment" },
  },
  {
    name: "col_card_1",
    label: "Fixed-Scope Project Card · Click to lift",
    center: [-0.44, 1.03, -1.32],
    size: [0.14, 0.24, 0.12],
    hoverCardIdx: 1,
    action: { type: "zone", zone: "clients", sub: "project" },
  },
  {
    name: "col_card_2",
    label: "Embedded Delivery Partner Card · Click to lift",
    center: [-0.3, 1.03, -1.3],
    size: [0.14, 0.24, 0.12],
    hoverCardIdx: 2,
    action: { type: "zone", zone: "clients", sub: "retainer" },
  },
  {
    name: "col_quote_0",
    label: "Pinned Quote · Luke Sophinos",
    center: [-1.02, 1.39, -1.9],
    size: [0.29, 0.22, 0.1],
    action: { type: "zone", zone: "clients", sub: "quote-0" },
  },
  {
    name: "col_quote_1",
    label: "Pinned Quote · Anthony Bull",
    center: [-0.7, 1.39, -1.9],
    size: [0.29, 0.22, 0.1],
    action: { type: "zone", zone: "clients", sub: "quote-1" },
  },
  {
    name: "col_quote_2",
    label: "Pinned Quote · Cathy Pucher",
    center: [-0.38, 1.39, -1.9],
    size: [0.29, 0.22, 0.1],
    action: { type: "zone", zone: "clients", sub: "quote-2" },
  },
  // Playground props
  {
    name: "col_dj",
    label: "DJ Deck & Headphones · Click to play clip",
    center: [-1.6, 0.78, 0.2],
    size: [0.46, 0.36, 0.88],
    action: { type: "playground", item: "dj" },
  },
  {
    name: "col_pi",
    label: "Arduino & Raspberry Pi · Click to inspect",
    center: [-1.58, 0.76, -0.42],
    size: [0.3, 0.26, 0.26],
    action: { type: "playground", item: "arduino" },
  },
  {
    name: "col_dragonball",
    label: "4-Star Dragon Ball · Click to power up",
    center: [-1.58, 0.78, -0.72],
    size: [0.24, 0.26, 0.24],
    action: { type: "playground", item: "dragonball" },
  },
  {
    name: "col_betrayal",
    label: "Betrayal at House on the Hill · Click to roll haunt die",
    center: [-1.54, 0.29, -0.14],
    size: [0.54, 0.26, 1.04],
    action: { type: "playground", item: "betrayal" },
  },
];

const ROOM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ROOM_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform float uNight;
  uniform float uGolden;
  varying vec2 vUv;

  void main() {
    vec3 dayCol = texture2D(uDayMap, vUv).rgb;
    vec3 nightCol = texture2D(uNightMap, vUv).rgb;
    vec3 col = mix(dayCol, nightCol, uNight);
    vec3 goldenTint = vec3(1.10, 0.94, 0.76);
    col = mix(col, col * goldenTint, uGolden * 0.78);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const BONSAI_VERTEX_SHADER = /* glsl */ `
  attribute vec4 color;
  #ifdef HAS_COL_NIGHT
    attribute vec4 color_1;
  #endif
  varying vec3 vDay;
  varying vec3 vNight;
  void main() {
    vDay = color.rgb;
    #ifdef HAS_COL_NIGHT
      vNight = color_1.rgb;
    #else
      vNight = color.rgb * vec3(0.28, 0.44, 0.39);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BONSAI_FRAGMENT_SHADER = /* glsl */ `
  uniform float uNight;
  uniform float uGolden;
  varying vec3 vDay;
  varying vec3 vNight;

  vec3 softTone(vec3 x) {
    return x / (x + vec3(0.58)) * 1.18;
  }

  void main() {
    vec3 dayT = softTone(vDay * 1.15);
    vec3 nightT = softTone(vNight * 1.25);
    vec3 col = mix(dayT, nightT, uNight);
    col = mix(col, col * vec3(1.08, 0.94, 0.78), uGolden * 0.7);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

function createRadialShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.48,
    );
    grad.addColorStop(0, "rgba(18, 22, 28, 0.42)");
    grad.addColorStop(0.55, "rgba(18, 22, 28, 0.18)");
    grad.addColorStop(1, "rgba(18, 22, 28, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGoldenAuraTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.1,
      size / 2,
      size / 2,
      size * 0.48,
    );
    grad.addColorStop(0, "rgba(255, 232, 130, 0.92)");
    grad.addColorStop(0.4, "rgba(255, 168, 42, 0.48)");
    grad.addColorStop(0.75, "rgba(245, 118, 18, 0.14)");
    grad.addColorStop(1, "rgba(245, 118, 18, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const BALL_RADIUS = 0.125;
const BALL_BOUNDS = { minX: -1.04, maxX: 1.7, minZ: -0.42, maxZ: 1.72 };

function isClientsItem(sub?: string): sub is ClientsItemId {
  return (
    sub === "portico" ||
    sub === "agi" ||
    sub === "assessment" ||
    sub === "project" ||
    sub === "retainer" ||
    sub === "quote-0" ||
    sub === "quote-1" ||
    sub === "quote-2"
  );
}

function isPlaygroundItem(sub?: string): sub is PlaygroundItemId {
  return (
    sub === "soccer" ||
    sub === "dj" ||
    sub === "arduino" ||
    sub === "dragonball" ||
    sub === "betrayal"
  );
}

const OfficeScene = forwardRef<OfficeSceneHandle, OfficeSceneProps>(
  function OfficeScene(
    {
      activeZone,
      selectedSub,
      calendarOpen,
      timeMode,
      years,
      onSelectZone,
      onSubChange,
      onCycleTime,
      onOpenCalendar,
      onCloseCalendar,
      onWebGlError,
    },
    ref,
  ): JSX.Element {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const cssLayerRef = useRef<HTMLDivElement>(null);
    const hotspotRefs = useRef<(HTMLButtonElement | null)[]>([]);

    const [loaded, setLoaded] = useState(false);
    const [hoverLabel, setHoverLabel] = useState<string | null>(null);
    const [activeApp, setActiveApp] = useState<MonitorAppId>("about");

    // Stable DOM containers for Three.js CSS3DObjects (populated via React portals!)
    const portalHosts = useMemo(() => {
      if (typeof document === "undefined") return null;
      const make = () => {
        const el = document.createElement("div");
        el.className = styles.css3dSurface;
        return el;
      };
      return {
        monitor: make(),
        lanyard: make(),
        clients: make(),
        plaque: make(),
        calendar: make(),
        playground: make(),
      };
    }, []);

    // Derive active diegetic sub-states cleanly from props
    const activeClientsItem: ClientsItemId | null =
      activeZone === "clients" && isClientsItem(selectedSub)
        ? selectedSub
        : null;

    const activeFrameIdx: number | null = (() => {
      if (activeZone !== "showcase" || selectedSub === undefined) return null;
      const parsed = Number.parseInt(selectedSub, 10);
      return !Number.isNaN(parsed) &&
        parsed >= 0 &&
        parsed < FRAME_ANCHORS.length
        ? parsed
        : null;
    })();

    const activePlaygroundItem: PlaygroundItemId | null =
      activeZone === "playground" && isPlaygroundItem(selectedSub)
        ? selectedSub
        : null;

    // Latest reactive props read inside rAF loop without rebuilding WebGL context
    const stateRef = useRef({
      activeZone,
      calendarOpen,
      timeMode,
      activeClientsItem,
      activeFrameIdx,
      activePlaygroundItem,
    });
    stateRef.current = {
      activeZone,
      calendarOpen,
      timeMode,
      activeClientsItem,
      activeFrameIdx,
      activePlaygroundItem,
    };

    const callbacksRef = useRef({
      onSelectZone,
      onSubChange,
      onCycleTime,
      onOpenCalendar,
      onCloseCalendar,
      onWebGlError,
    });
    callbacksRef.current = {
      onSelectZone,
      onSubChange,
      onCycleTime,
      onOpenCalendar,
      onCloseCalendar,
      onWebGlError,
    };

    const actionsRef = useRef<{
      kickBall: () => void;
      pulseDragonBall: () => void;
      rollHauntDie: () => number;
    }>({
      kickBall: () => {},
      pulseDragonBall: () => {},
      rollHauntDie: () => Math.floor(Math.random() * 6) + 1,
    });

    useImperativeHandle(
      ref,
      () => ({
        kickBall: () => actionsRef.current.kickBall(),
        pulseDragonBall: () => actionsRef.current.pulseDragonBall(),
        rollHauntDie: () => actionsRef.current.rollHauntDie(),
      }),
      [],
    );

    // Escape key steps back cleanly (sub-item -> zone -> overview)
    useEffect(() => {
      const onKey = (e: KeyboardEvent) => {
        if (e.key !== "Escape") return;
        if (calendarOpen) {
          onCloseCalendar();
        } else if (selectedSub) {
          onSubChange(undefined);
        } else if (activeZone !== "overview") {
          onSelectZone("overview");
        }
      };
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    }, [
      activeZone,
      calendarOpen,
      selectedSub,
      onCloseCalendar,
      onSelectZone,
      onSubChange,
    ]);

    useEffect(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      const cssLayer = cssLayerRef.current;
      if (!container || !canvas || !cssLayer || !portalHosts) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        });
      } catch {
        callbacksRef.current.onWebGlError();
        return;
      }

      renderer.toneMapping = THREE.NoToneMapping;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

      const scene = new THREE.Scene();

      const fov = 25.5;
      const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.05, 60);
      camera.position.set(...ZONE_CAMERAS.overview.pos);
      const currentTarget = new THREE.Vector3(...ZONE_CAMERAS.overview.target);
      camera.lookAt(currentTarget);

      // Synchronized Three.js CSS3DRenderer (1m = 1000px for razor-sharp native text)
      const cssScene = new THREE.Scene();
      const cssCamera = new THREE.PerspectiveCamera(
        fov,
        16 / 9,
        0.05 * CSS_SCALE,
        60 * CSS_SCALE,
      );
      const cssRenderer = new CSS3DRenderer();
      cssRenderer.domElement.style.position = "absolute";
      cssRenderer.domElement.style.inset = "0";
      cssRenderer.domElement.style.pointerEvents = "none";
      const innerCamEl = cssRenderer.domElement.firstElementChild as
        | HTMLElement
        | null;
      if (innerCamEl) {
        innerCamEl.style.pointerEvents = "none";
      }
      cssLayer.appendChild(cssRenderer.domElement);

      // 1) Monitor OS CSS3DObject — flush inside the 3D iMac bezel (0.92m x 0.51m)
      const monitorCss = new CSS3DObject(portalHosts.monitor);
      monitorCss.position.set(
        0.36 * CSS_SCALE,
        1.425 * CSS_SCALE,
        -1.438 * CSS_SCALE,
      );
      monitorCss.visible = false;
      cssScene.add(monitorCss);

      // 2) Hanging Lanyard Badge CSS3DObject — directly on the 3D frosted-glass lanyard!
      const lanyardCss = new CSS3DObject(portalHosts.lanyard);
      lanyardCss.position.set(
        1.48 * CSS_SCALE,
        1.69 * CSS_SCALE,
        -1.845 * CSS_SCALE,
      );
      lanyardCss.scale.setScalar(0.168 / 0.36); // 360px -> 0.168m physical badge width
      lanyardCss.visible = false;
      cssScene.add(lanyardCss);

      // 3) Clients lifted 3D card / dossier / pinned quote
      const clientsCss = new CSS3DObject(portalHosts.clients);
      clientsCss.position.set(
        -0.64 * CSS_SCALE,
        1.24 * CSS_SCALE,
        -1.08 * CSS_SCALE,
      );
      clientsCss.visible = false;
      cssScene.add(clientsCss);

      // 4) Showcase gallery museum plaque mounted on the back plaster wall
      const plaqueCss = new CSS3DObject(portalHosts.plaque);
      plaqueCss.scale.setScalar(0.92);
      plaqueCss.visible = false;
      cssScene.add(plaqueCss);

      // 5) Wall Calendar interactive page flush on the 3D wall calendar (0.456m x 0.476m)
      const calendarCss = new CSS3DObject(portalHosts.calendar);
      calendarCss.position.set(
        1.22 * CSS_SCALE,
        2.52 * CSS_SCALE,
        -1.895 * CSS_SCALE,
      );
      calendarCss.visible = false;
      cssScene.add(calendarCss);

      // 6) Playground diegetic prop callout hovering above the selected credenza prop
      const playgroundCss = new CSS3DObject(portalHosts.playground);
      playgroundCss.scale.setScalar(0.95);
      playgroundCss.visible = false;
      cssScene.add(playgroundCss);

      // Subtle lightweight rig strictly for non-baked dynamic meshes
      const hemiLight = new THREE.HemisphereLight(0xfffaf2, 0xc8bca8, 1.35);
      scene.add(hemiLight);
      const dirLight = new THREE.DirectionalLight(0xfff4e2, 1.45);
      dirLight.position.set(-4.5, 5.2, 2.4);
      scene.add(dirLight);
      const mintFill = new THREE.PointLight(0x25c2a0, 0, 5.5, 1.6);
      mintFill.position.set(-1.1, 1.4, -1.6);
      scene.add(mintFill);

      // Grounded drop shadow beneath cutaway concrete slab
      const shadowTex = createRadialShadowTexture();
      const slabShadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const slabShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(6.8, 6.8),
        slabShadowMat,
      );
      slabShadow.rotation.x = -Math.PI / 2;
      slabShadow.position.set(0.05, -0.195, -0.05);
      scene.add(slabShadow);

      // Dynamic contact shadow sliding under the soccer ball
      const ballShadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      });
      const ballShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.42),
        ballShadowMat,
      );
      ballShadow.rotation.x = -Math.PI / 2;
      ballShadow.position.set(0.14, 0.004, 0.28);
      scene.add(ballShadow);

      // Expandable soft 3D golden ki aura halo around the 4-Star Dragon Ball
      const auraTex = createGoldenAuraTexture();
      const auraMat = new THREE.MeshBasicMaterial({
        map: auraTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const auraRing = new THREE.Mesh(
        new THREE.PlaneGeometry(0.32, 0.32),
        auraMat,
      );
      auraRing.position.set(-1.58, 0.75, -0.72);
      scene.add(auraRing);

      // Semantic invisible raycast colliders
      const colliderMat = new THREE.MeshBasicMaterial({ visible: false });
      const colliderMeshes: THREE.Mesh[] = [];
      for (const spec of COLLIDERS) {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(...spec.size),
          colliderMat,
        );
        mesh.name = spec.name;
        mesh.position.set(...spec.center);
        mesh.userData = { spec };
        scene.add(mesh);
        colliderMeshes.push(mesh);
      }

      // Mutable references to loaded GLB objects & materials
      const uniformHandles: {
        uNight: { value: number };
        uGolden: { value: number };
      }[] = [];
      const crispArtMaterials: {
        mat: THREE.MeshBasicMaterial;
        dayColor: THREE.Color;
        goldenColor: THREE.Color;
        nightColor: THREE.Color;
      }[] = [];

      let soccerBall: THREE.Object3D | null = null;
      let lanyardArtMesh: THREE.Object3D | null = null;
      let clockHour: THREE.Object3D | null = null;
      let clockMin: THREE.Object3D | null = null;
      let clockSec: THREE.Object3D | null = null;
      let hauntDie: THREE.Object3D | null = null;
      let dragonOrbMat: THREE.MeshPhysicalMaterial | null = null;
      let windowGlassMat: THREE.MeshBasicMaterial | null = null;

      // Dynamic 3D card meshes in the slotted oak stand + Portico folder cover
      const engagementMeshes: {
        parts: { obj: THREE.Object3D; baseY: number }[];
      }[] = [{ parts: [] }, { parts: [] }, { parts: [] }];
      const folderParts: { obj: THREE.Object3D; baseY: number; baseRotX: number }[] =
        [];

      const ballPos = new THREE.Vector3(0.14, BALL_RADIUS, 0.28);
      const ballVel = new THREE.Vector3(0, 0, 0);
      let ballVy = 0;
      const rollAxis = new THREE.Vector3();
      const rollQuat = new THREE.Quaternion();

      let dragonPulse = 0;
      let dieTumbleTime = 0;
      const dieSpin = new THREE.Vector3(6, 9, 5);
      const dieRestPos = new THREE.Vector3(-1.48, 0.238, -0.54);

      const kickBall = (impulseDir?: THREE.Vector3) => {
        if (impulseDir && impulseDir.lengthSq() > 0.001) {
          ballVel.x = impulseDir.x * 2.1;
          ballVel.z = impulseDir.z * 2.1;
        } else {
          const angle = Math.random() * Math.PI * 2;
          const speed = 1.65 + Math.random() * 0.85;
          ballVel.x = Math.cos(angle) * speed;
          ballVel.z = Math.sin(angle) * speed;
        }
        ballVy = 1.35 + Math.random() * 0.45;
      };

      const pulseDragonBall = () => {
        dragonPulse = 1.0;
      };

      const rollHauntDie = () => {
        dieTumbleTime = 0.72;
        dieSpin.set(
          9 + Math.random() * 6,
          11 + Math.random() * 6,
          8 + Math.random() * 6,
        );
        return Math.floor(Math.random() * 6) + 1;
      };

      actionsRef.current = { kickBall, pulseDragonBall, rollHauntDie };

      // Load textures & Draco-compressed Cycles-baked GLB
      const texLoader = new THREE.TextureLoader();
      const loadBakedTex = (url: string) => {
        const tex = texLoader.load(url);
        tex.flipY = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        return tex;
      };

      const bakedDayTex = loadBakedTex("/models/office-baked-day.webp");
      const bakedNightTex = loadBakedTex("/models/office-baked-night.webp");
      const monDayTex = loadBakedTex("/models/office-monitor-day.webp");
      const monNightTex = loadBakedTex("/models/office-monitor-night.webp");

      const dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath("/draco/");
      const gltfLoader = new GLTFLoader();
      gltfLoader.setDRACOLoader(dracoLoader);

      let disposed = false;

      const initMode = stateRef.current.timeMode;
      const initialNight =
        initMode === "night" ? 1 : initMode === "golden" ? 0.08 : 0;
      const initialGolden = initMode === "golden" ? 1 : 0;

      gltfLoader.load(
        "/models/office-studio.glb",
        (gltf) => {
          if (disposed) return;
          scene.add(gltf.scene);

          gltf.scene.traverse((obj) => {
            if (obj.name === "SoccerBall") {
              soccerBall = obj;
              ballPos.copy(obj.position);
              ballPos.y = BALL_RADIUS;
              obj.userData = { isSoccerBall: true };
            } else if (obj.name === "Clock_HourHand") {
              clockHour = obj;
            } else if (obj.name === "Clock_MinHand") {
              clockMin = obj;
            } else if (obj.name === "Clock_SecHand") {
              clockSec = obj;
            } else if (obj.name === "HauntDie") {
              hauntDie = obj;
              dieRestPos.copy(obj.position);
            } else if (obj.name === "Lanyard_Art") {
              lanyardArtMesh = obj;
            } else if (obj.name.startsWith("EngagementCard_0")) {
              engagementMeshes[0].parts.push({ obj, baseY: obj.position.y });
            } else if (obj.name.startsWith("EngagementCard_1")) {
              engagementMeshes[1].parts.push({ obj, baseY: obj.position.y });
            } else if (obj.name.startsWith("EngagementCard_2")) {
              engagementMeshes[2].parts.push({ obj, baseY: obj.position.y });
            } else if (
              obj.name === "Folder_Portico_Cover" ||
              obj.name === "Folder_Portico_Art"
            ) {
              folderParts.push({
                obj,
                baseY: obj.position.y,
                baseRotX: obj.rotation.x,
              });
            }

            if (!(obj instanceof THREE.Mesh)) return;

            if (obj.name === "StudioRoom_Baked") {
              obj.frustumCulled = false;
              const uniforms = {
                uDayMap: { value: bakedDayTex },
                uNightMap: { value: bakedNightTex },
                uNight: { value: initialNight },
                uGolden: { value: initialGolden },
              };
              uniformHandles.push(uniforms);
              obj.material = new THREE.ShaderMaterial({
                uniforms,
                vertexShader: ROOM_VERTEX_SHADER,
                fragmentShader: ROOM_FRAGMENT_SHADER,
              });
            } else if (obj.name === "Bonsai_Canopy") {
              obj.frustumCulled = false;
              const hasNightCol = Boolean(obj.geometry.getAttribute("color_1"));
              const uniforms = {
                uNight: { value: initialNight },
                uGolden: { value: initialGolden },
              };
              uniformHandles.push(uniforms);
              obj.material = new THREE.ShaderMaterial({
                uniforms,
                defines: hasNightCol ? { HAS_COL_NIGHT: "" } : {},
                vertexShader: BONSAI_VERTEX_SHADER,
                fragmentShader: BONSAI_FRAGMENT_SHADER,
              });
            } else if (obj.name === "iMac_Screen") {
              const uniforms = {
                uDayMap: { value: monDayTex },
                uNightMap: { value: monNightTex },
                uNight: { value: initialNight },
                uGolden: { value: initialGolden },
              };
              uniformHandles.push(uniforms);
              obj.material = new THREE.ShaderMaterial({
                uniforms,
                vertexShader: ROOM_VERTEX_SHADER,
                fragmentShader: ROOM_FRAGMENT_SHADER,
              });
            } else if (obj.name === "Window_Glass") {
              windowGlassMat = new THREE.MeshBasicMaterial({
                color: 0xdbeafe,
                transparent: true,
                opacity: 0.14,
                depthWrite: false,
                side: THREE.DoubleSide,
              });
              obj.material = windowGlassMat;
            } else if (obj.name === "DragonBall_Orb") {
              dragonOrbMat = new THREE.MeshPhysicalMaterial({
                color: 0xff8c18,
                emissive: 0xff6200,
                emissiveIntensity: 0.25,
                roughness: 0.08,
                metalness: 0.05,
                transparent: true,
                opacity: 0.72,
                depthWrite: false,
              });
              obj.material = dragonOrbMat;
            } else if (obj.name.startsWith("DragonStar_")) {
              obj.material = new THREE.MeshBasicMaterial({ color: 0xe62214 });
            } else if (
              obj.name.startsWith("Frame_") ||
              obj.name === "Calendar_Art" ||
              obj.name === "Lanyard_Art" ||
              obj.name === "Betrayal_CoverArt" ||
              obj.name === "Folder_Portico_Art" ||
              obj.name.endsWith("_Art")
            ) {
              const srcMat = obj.material as THREE.MeshStandardMaterial;
              if (srcMat && srcMat.map) {
                srcMat.map.anisotropy = Math.min(
                  8,
                  renderer.capabilities.getMaxAnisotropy(),
                );
                const isWall =
                  obj.name.startsWith("Frame_") ||
                  obj.name === "Calendar_Art" ||
                  obj.name === "Lanyard_Art";
                const isLowCredenza = obj.name === "Betrayal_CoverArt";
                const dayColor = new THREE.Color(
                  isLowCredenza ? 0xd2cec8 : 0xebe9e4,
                );
                const goldenColor = new THREE.Color(
                  isLowCredenza ? 0xd4c1aa : 0xefd8be,
                );
                const nightColor = new THREE.Color(
                  isWall ? 0x5c7774 : isLowCredenza ? 0x3b4852 : 0x587c76,
                );
                const mat = new THREE.MeshBasicMaterial({
                  map: srcMat.map,
                  color: dayColor.clone(),
                });
                obj.material = mat;
                crispArtMaterials.push({
                  mat,
                  dayColor,
                  goldenColor,
                  nightColor,
                });
              }
            }
          });

          setLoaded(true);
        },
        undefined,
        () => {
          if (!disposed) {
            callbacksRef.current.onWebGlError();
          }
        },
      );

      // Resize handler
      let width = container.clientWidth || 1280;
      let height = container.clientHeight || 720;
      const handleResize = () => {
        if (!container) return;
        width = Math.max(1, container.clientWidth);
        height = Math.max(1, container.clientHeight);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        cssCamera.aspect = width / height;
        cssCamera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
        cssRenderer.setSize(width, height);
      };
      handleResize();
      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);

      // Pointer parallax, constrained drag-orbit in Overview, and raycast clicking
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let parallaxX = 0;
      let parallaxY = 0;
      let dragYaw = 0;
      let dragPitch = 0;
      let targetDragYaw = 0;
      let targetDragPitch = 0;
      let isDragging = false;
      let dragMoved = false;
      let downX = 0;
      let downY = 0;
      let hoveredCardIdx = -1;
      let hoveredFolder = false;

      const pickInteractive = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const targets: THREE.Object3D[] = [...colliderMeshes];
        if (soccerBall) targets.push(soccerBall);
        return raycaster.intersectObjects(targets, false)[0] ?? null;
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        isDragging = true;
        dragMoved = false;
        downX = e.clientX;
        downY = e.clientY;
      };

      const onPointerMove = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        parallaxX = THREE.MathUtils.clamp(nx, -1, 1);
        parallaxY = THREE.MathUtils.clamp(ny, -1, 1);

        if (isDragging && stateRef.current.activeZone === "overview") {
          const dx = e.clientX - downX;
          const dy = e.clientY - downY;
          if (Math.hypot(dx, dy) > 6) {
            dragMoved = true;
            targetDragYaw = THREE.MathUtils.clamp(
              targetDragYaw - e.movementX * 0.0028,
              -0.36,
              0.36,
            );
            targetDragPitch = THREE.MathUtils.clamp(
              targetDragPitch + e.movementY * 0.0018,
              -0.16,
              0.16,
            );
          }
        } else if (e.pointerType === "mouse") {
          const hit = pickInteractive(e.clientX, e.clientY);
          if (hit?.object.userData?.isSoccerBall) {
            hoveredCardIdx = -1;
            hoveredFolder = false;
            setHoverLabel("Soccer Ball · Click to kick");
          } else if (hit?.object.userData?.spec) {
            const spec = hit.object.userData.spec as ColliderSpec;
            hoveredCardIdx = spec.hoverCardIdx ?? -1;
            hoveredFolder = Boolean(spec.hoverFolder);
            setHoverLabel(spec.label);
          } else {
            hoveredCardIdx = -1;
            hoveredFolder = false;
            setHoverLabel(null);
          }
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        const wasClick = isDragging && !dragMoved;
        isDragging = false;
        if (!wasClick) return;

        const hit = pickInteractive(e.clientX, e.clientY);
        if (!hit) return;

        if (hit.object.userData?.isSoccerBall) {
          const dir = new THREE.Vector3(
            ballPos.x - camera.position.x,
            0,
            ballPos.z - camera.position.z,
          ).normalize();
          dir.x += (Math.random() - 0.5) * 0.9;
          dir.z += (Math.random() - 0.5) * 0.9;
          dir.normalize();
          kickBall(dir);
          return;
        }

        const spec = hit.object.userData?.spec as ColliderSpec | undefined;
        if (!spec) return;
        const { action } = spec;

        if (action.type === "cycleTime") {
          callbacksRef.current.onCycleTime();
        } else if (action.type === "calendar") {
          callbacksRef.current.onOpenCalendar();
        } else if (action.type === "playground") {
          if (action.item === "dragonball") pulseDragonBall();
          if (action.item === "betrayal") rollHauntDie();
          callbacksRef.current.onSelectZone("playground", action.item);
        } else if (action.type === "zone") {
          callbacksRef.current.onSelectZone(action.zone, action.sub);
        }
      };

      const onPointerLeave = () => {
        isDragging = false;
        parallaxX = 0;
        parallaxY = 0;
        hoveredCardIdx = -1;
        hoveredFolder = false;
        setHoverLabel(null);
      };

      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      canvas.addEventListener("pointerleave", onPointerLeave);

      // Animation loop
      let rafId = 0;
      let prevTime = performance.now();
      let currentNight = initialNight;
      let currentGolden = initialGolden;

      const cardLift = [0, 0, 0];
      let folderLift = 0;
      let lastClientsItem: ClientsItemId | null = null;
      const clientsCurrPos = new THREE.Vector3(-0.64, 1.24, -1.08);

      const desiredPos = new THREE.Vector3();
      const desiredTarget = new THREE.Vector3();
      const offsetVec = new THREE.Vector3();
      const spherical = new THREE.Spherical();
      const projVec = new THREE.Vector3();
      const tmpColor = new THREE.Color();
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(fov / 2));

      const animate = (now: number) => {
        if (disposed) return;
        rafId = window.requestAnimationFrame(animate);
        const dt = Math.min(0.05, (now - prevTime) / 1000);
        prevTime = now;

        const st = stateRef.current;

        // 1) Smooth lighting crossfade (Day <-> Golden Hour <-> Night)
        const targetNight =
          st.timeMode === "night" ? 1 : st.timeMode === "golden" ? 0.08 : 0;
        const targetGolden = st.timeMode === "golden" ? 1 : 0;
        const blendSpeed = 1 - Math.exp(-5.5 * dt);
        currentNight += (targetNight - currentNight) * blendSpeed;
        currentGolden += (targetGolden - currentGolden) * blendSpeed;

        for (const u of uniformHandles) {
          u.uNight.value = currentNight;
          u.uGolden.value = currentGolden;
        }

        for (const entry of crispArtMaterials) {
          tmpColor
            .copy(entry.dayColor)
            .lerp(entry.goldenColor, currentGolden)
            .lerp(entry.nightColor, currentNight);
          entry.mat.color.copy(tmpColor);
        }

        hemiLight.intensity = THREE.MathUtils.lerp(1.35, 0.42, currentNight);
        dirLight.intensity = THREE.MathUtils.lerp(1.45, 0.25, currentNight);
        dirLight.color.setHex(currentGolden > 0.3 ? 0xffcf99 : 0xfff4e2);
        mintFill.intensity = currentNight * 2.2;
        slabShadowMat.opacity = THREE.MathUtils.lerp(0.72, 0.35, currentNight);

        if (windowGlassMat) {
          windowGlassMat.color.setHex(
            currentNight > 0.5 ? 0x1e3048 : 0xdbeafe,
          );
          windowGlassMat.opacity = THREE.MathUtils.lerp(
            0.14,
            0.22,
            currentNight,
          );
        }

        if (dragonOrbMat) {
          dragonOrbMat.emissiveIntensity =
            THREE.MathUtils.lerp(0.28, 1.35, currentNight) + dragonPulse * 2.2;
        }

        // 2) Choose active 3D camera target (supports zone AND specific physical object zoom!)
        let preset: CameraPreset = ZONE_CAMERAS[st.activeZone];
        if (st.calendarOpen) {
          preset = CALENDAR_CAMERA;
        } else if (st.activeZone === "clients" && st.activeClientsItem) {
          preset = CLIENTS_ITEM_META[st.activeClientsItem].cam;
        } else if (
          st.activeZone === "showcase" &&
          st.activeFrameIdx !== null
        ) {
          preset = FRAME_ANCHORS[st.activeFrameIdx].cam;
        } else if (st.activeZone === "playground" && st.activePlaygroundItem) {
          preset = PLAYGROUND_META[st.activePlaygroundItem].cam;
        }

        desiredPos.set(...preset.pos);
        desiredTarget.set(...preset.target);

        // Compute exact horizontal fit on narrow viewports / mobile portrait so diegetic 3D objects never clip!
        const aspect = width / height;
        offsetVec.copy(desiredPos).sub(desiredTarget);
        const baseDist = offsetVec.length();
        const minDistForWidth =
          preset.fitWidth / (2 * tanHalfFov * Math.max(aspect, 0.35));
        if (minDistForWidth > baseDist) {
          offsetVec.multiplyScalar(minDistForWidth / baseDist);
          desiredPos.copy(desiredTarget).add(offsetVec);
        }

        if (st.activeZone === "overview" && !st.calendarOpen) {
          dragYaw += (targetDragYaw - dragYaw) * (1 - Math.exp(-7 * dt));
          dragPitch += (targetDragPitch - dragPitch) * (1 - Math.exp(-7 * dt));
          offsetVec.copy(desiredPos).sub(desiredTarget);
          spherical.setFromVector3(offsetVec);
          spherical.theta += dragYaw + parallaxX * 0.05;
          spherical.phi = THREE.MathUtils.clamp(
            spherical.phi - dragPitch + parallaxY * 0.03,
            0.65,
            1.28,
          );
          offsetVec.setFromSpherical(spherical);
          desiredPos.copy(desiredTarget).add(offsetVec);
        } else {
          targetDragYaw *= 0.88;
          targetDragPitch *= 0.88;
          dragYaw *= 0.88;
          dragPitch *= 0.88;
          // Gentle subtle depth parallax when zoomed into a 3D object
          desiredPos.x += parallaxX * 0.025;
          desiredPos.y -= parallaxY * 0.018;
        }

        const camLerp = 1 - Math.exp(-5.8 * dt);
        camera.position.lerp(desiredPos, camLerp);
        currentTarget.lerp(desiredTarget, camLerp);
        camera.lookAt(currentTarget);

        // 3) Physical 3D lift animation for the 3 engagement cards & Portico folder cover
        const liftLerp = 1 - Math.exp(-10 * dt);
        const selectedCardIdx =
          st.activeClientsItem === "assessment"
            ? 0
            : st.activeClientsItem === "project"
              ? 1
              : st.activeClientsItem === "retainer"
                ? 2
                : -1;
        for (let i = 0; i < 3; i++) {
          const targetLift =
            selectedCardIdx === i ? 0.065 : hoveredCardIdx === i ? 0.035 : 0;
          cardLift[i] += (targetLift - cardLift[i]) * liftLerp;
          for (const part of engagementMeshes[i].parts) {
            part.obj.position.y = part.baseY + cardLift[i];
          }
        }
        const targetFolderLift =
          st.activeClientsItem === "portico" || hoveredFolder ? 1 : 0;
        folderLift += (targetFolderLift - folderLift) * liftLerp;
        for (const fp of folderParts) {
          fp.obj.position.y = fp.baseY + folderLift * 0.014;
          fp.obj.rotation.x = fp.baseRotX - folderLift * 0.08;
        }

        // 4) Sync diegetic CSS3DObjects to physical 3D world positions & camera orientation
        monitorCss.visible = st.activeZone === "apps" && !st.calendarOpen;
        lanyardCss.visible = st.activeZone === "contact" && !st.calendarOpen;
        if (lanyardArtMesh) {
          lanyardArtMesh.visible = !lanyardCss.visible;
        }
        calendarCss.visible = st.calendarOpen;

        if (st.activeZone === "clients" && st.activeClientsItem && !st.calendarOpen) {
          const meta = CLIENTS_ITEM_META[st.activeClientsItem];
          if (lastClientsItem !== st.activeClientsItem) {
            lastClientsItem = st.activeClientsItem;
            clientsCurrPos.set(...meta.origin);
          }
          clientsCurrPos.lerp(
            offsetVec.set(...meta.inspectPos),
            1 - Math.exp(-8 * dt),
          );
          clientsCss.position.copy(clientsCurrPos).multiplyScalar(CSS_SCALE);
          clientsCss.scale.setScalar(meta.scale);
          clientsCss.lookAt(
            camera.position.x * CSS_SCALE,
            camera.position.y * CSS_SCALE,
            camera.position.z * CSS_SCALE,
          );
          clientsCss.visible = true;
        } else {
          lastClientsItem = null;
          clientsCss.visible = false;
        }

        if (
          st.activeZone === "showcase" &&
          st.activeFrameIdx !== null &&
          !st.calendarOpen
        ) {
          const fa = FRAME_ANCHORS[st.activeFrameIdx];
          plaqueCss.position.set(
            fa.plaquePos[0] * CSS_SCALE,
            fa.plaquePos[1] * CSS_SCALE,
            fa.plaquePos[2] * CSS_SCALE,
          );
          plaqueCss.visible = true;
        } else {
          plaqueCss.visible = false;
        }

        if (
          st.activeZone === "playground" &&
          st.activePlaygroundItem &&
          !st.calendarOpen
        ) {
          const pm = PLAYGROUND_META[st.activePlaygroundItem];
          const px =
            st.activePlaygroundItem === "soccer" ? ballPos.x : pm.calloutPos[0];
          const py =
            st.activePlaygroundItem === "soccer"
              ? ballPos.y + 0.42
              : pm.calloutPos[1];
          const pz =
            st.activePlaygroundItem === "soccer" ? ballPos.z : pm.calloutPos[2];
          playgroundCss.position.set(
            px * CSS_SCALE,
            py * CSS_SCALE,
            pz * CSS_SCALE,
          );
          playgroundCss.lookAt(
            camera.position.x * CSS_SCALE,
            camera.position.y * CSS_SCALE,
            camera.position.z * CSS_SCALE,
          );
          playgroundCss.visible = true;
        } else {
          playgroundCss.visible = false;
        }

        // 5) Live Analog Wall Clock Hands
        if (clockHour && clockMin && clockSec) {
          const d = new Date();
          const sec = d.getSeconds() + d.getMilliseconds() / 1000;
          const min =
            st.timeMode === "day"
              ? d.getMinutes() + sec / 60
              : st.timeMode === "golden"
                ? 45 + sec / 60
                : 20 + sec / 60;
          const hr =
            st.timeMode === "day"
              ? (d.getHours() % 12) + min / 60
              : st.timeMode === "golden"
                ? 5 + min / 60
                : 10 + min / 60;
          clockSec.rotation.z = -(sec / 60) * Math.PI * 2;
          clockMin.rotation.z = -(min / 60) * Math.PI * 2;
          clockHour.rotation.z = -(hr / 12) * Math.PI * 2;
        }

        // 6) Soccer ball 3D rolling physics + dynamic floor contact shadow
        if (soccerBall) {
          const speedSq = ballVel.x * ballVel.x + ballVel.z * ballVel.z;
          if (
            speedSq > 0.0004 ||
            ballPos.y > BALL_RADIUS + 0.001 ||
            ballVy > 0
          ) {
            const prevX = ballPos.x;
            const prevZ = ballPos.z;
            ballPos.x += ballVel.x * dt;
            ballPos.z += ballVel.z * dt;

            ballVy -= 7.8 * dt;
            ballPos.y += ballVy * dt;
            if (ballPos.y <= BALL_RADIUS) {
              ballPos.y = BALL_RADIUS;
              if (Math.abs(ballVy) > 0.28) {
                ballVy = -ballVy * 0.48;
              } else {
                ballVy = 0;
              }
            }

            if (ballPos.x < BALL_BOUNDS.minX) {
              ballPos.x = BALL_BOUNDS.minX;
              ballVel.x = Math.abs(ballVel.x) * 0.72;
            } else if (ballPos.x > BALL_BOUNDS.maxX) {
              ballPos.x = BALL_BOUNDS.maxX;
              ballVel.x = -Math.abs(ballVel.x) * 0.72;
            }
            if (ballPos.z < BALL_BOUNDS.minZ) {
              ballPos.z = BALL_BOUNDS.minZ;
              ballVel.z = Math.abs(ballVel.z) * 0.72;
            } else if (ballPos.z > BALL_BOUNDS.maxZ) {
              ballPos.z = BALL_BOUNDS.maxZ;
              ballVel.z = -Math.abs(ballVel.z) * 0.72;
            }

            const friction = Math.exp(-1.45 * dt);
            ballVel.x *= friction;
            ballVel.z *= friction;

            const dx = ballPos.x - prevX;
            const dz = ballPos.z - prevZ;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.0001) {
              rollAxis.set(dz, 0, -dx).normalize();
              rollQuat.setFromAxisAngle(rollAxis, dist / BALL_RADIUS);
              soccerBall.quaternion.premultiply(rollQuat);
            }
            soccerBall.position.copy(ballPos);
          }
          ballShadow.position.set(ballPos.x, 0.004, ballPos.z);
          const heightFactor = THREE.MathUtils.clamp(
            1 - (ballPos.y - BALL_RADIUS) * 0.9,
            0.35,
            1,
          );
          ballShadow.scale.setScalar(heightFactor);
          ballShadowMat.opacity =
            THREE.MathUtils.lerp(0.58, 0.34, currentNight) * heightFactor;
        }

        // 7) 4-Star Dragon Ball aura pulse
        if (dragonPulse > 0.005) {
          dragonPulse = Math.max(0, dragonPulse - dt * 1.15);
          const s = 1 + (1 - dragonPulse) * 2.4;
          auraRing.scale.setScalar(s);
          auraRing.lookAt(camera.position);
          auraMat.opacity = dragonPulse * 0.85;
        } else {
          auraMat.opacity = 0;
        }

        // 8) Betrayal Haunt Die tumble
        if (hauntDie && dieTumbleTime > 0) {
          dieTumbleTime = Math.max(0, dieTumbleTime - dt);
          const tNorm = dieTumbleTime / 0.72;
          hauntDie.position.set(
            dieRestPos.x,
            dieRestPos.y + Math.sin(tNorm * Math.PI) * 0.16,
            dieRestPos.z,
          );
          hauntDie.rotation.x += dieSpin.x * dt;
          hauntDie.rotation.y += dieSpin.y * dt;
          hauntDie.rotation.z += dieSpin.z * dt;
          if (dieTumbleTime === 0) {
            hauntDie.position.copy(dieRestPos);
            hauntDie.rotation.set(
              Math.round(hauntDie.rotation.x / (Math.PI / 2)) * (Math.PI / 2),
              Math.round(hauntDie.rotation.y / (Math.PI / 2)) * (Math.PI / 2),
              Math.round(hauntDie.rotation.z / (Math.PI / 2)) * (Math.PI / 2),
            );
          }
        }

        // 9) Project Option A 3D hotspots onto viewport pixels in Overview
        if (st.activeZone === "overview" && !st.calendarOpen) {
          for (let i = 0; i < HOTSPOTS.length; i++) {
            const btn = hotspotRefs.current[i];
            if (!btn) continue;
            const anchor = HOTSPOTS[i];
            projVec.set(...anchor.world).project(camera);
            const sx = (projVec.x * 0.5 + 0.5) * width;
            const sy = (-projVec.y * 0.5 + 0.5) * height;
            btn.style.transform = `translate3d(${sx - 17}px, ${sy - 17}px, 0)`;
          }
        }

        // Render synchronized WebGL + CSS3D passes!
        renderer.render(scene, camera);
        cssCamera.position.copy(camera.position).multiplyScalar(CSS_SCALE);
        cssCamera.quaternion.copy(camera.quaternion);
        cssRenderer.render(cssScene, cssCamera);
      };

      rafId = window.requestAnimationFrame(animate);

      return () => {
        disposed = true;
        window.cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        canvas.removeEventListener("pointerleave", onPointerLeave);
        if (cssRenderer.domElement.parentNode === cssLayer) {
          cssLayer.removeChild(cssRenderer.domElement);
        }
        dracoLoader.dispose();
        bakedDayTex.dispose();
        bakedNightTex.dispose();
        monDayTex.dispose();
        monNightTex.dispose();
        shadowTex.dispose();
        auraTex.dispose();
        slabShadowMat.dispose();
        ballShadowMat.dispose();
        auraMat.dispose();
        colliderMat.dispose();
        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material?.dispose();
            }
          }
        });
        renderer.dispose();
      };
    }, [portalHosts]);

    const handleHotspotClick = (action: HotspotAnchor["action"]) => {
      if (action.type === "cycleTime") {
        onCycleTime();
      } else if (action.type === "calendar") {
        onOpenCalendar();
      } else {
        onSelectZone(action.zone, action.sub);
      }
    };

    const showHotspots = loaded && activeZone === "overview" && !calendarOpen;

    const hintText = hoverLabel
      ? hoverLabel
      : activeZone === "overview"
        ? "Drag to tilt · Click any object or kick the ball"
        : activeZone === "clients" && !activeClientsItem
          ? "Click a folder, engagement card, or pinned quote on the wall"
          : activeZone === "showcase" && activeFrameIdx === null
            ? "Click any framed recognition, wall clock, or calendar"
            : activeZone === "playground" && !activePlaygroundItem
              ? "Click the DJ deck, Pi, Dragon Ball, Betrayal box, or kick the ball"
              : null;

    return (
      <div ref={containerRef} className={styles.viewport} data-mode={timeMode}>
        <canvas
          ref={canvasRef}
          className={`${styles.canvas} ${
            hoverLabel ? styles.canvasPointer : ""
          }`}
          aria-label="Interactive 3D architectural studio office"
        />

        {/* Synchronized Three.js CSS3DRenderer plane */}
        <div ref={cssLayerRef} className={styles.css3dLayer} />

        {/* Diegetic 3D UI portals rendered directly onto physical 3D objects */}
        {portalHosts && loaded ? (
          <>
            {activeZone === "apps" && !calendarOpen
              ? createPortal(
                  <MonitorOS
                    timeMode={timeMode}
                    years={years}
                    activeApp={activeApp}
                    onSelectApp={setActiveApp}
                    onSelectZone={onSelectZone}
                    onClose={() => onSelectZone("overview")}
                  />,
                  portalHosts.monitor,
                )
              : null}

            {activeZone === "contact" && !calendarOpen
              ? createPortal(
                  <LanyardBadge3D onClose={() => onSelectZone("overview")} />,
                  portalHosts.lanyard,
                )
              : null}

            {activeZone === "clients" && activeClientsItem && !calendarOpen
              ? createPortal(
                  <ClientsObject3D
                    item={activeClientsItem}
                    onSelectItem={(next) => onSubChange(next)}
                    onPutBack={() => onSubChange(undefined)}
                  />,
                  portalHosts.clients,
                )
              : null}

            {activeZone === "showcase" &&
            activeFrameIdx !== null &&
            !calendarOpen
              ? createPortal(
                  <ShowcasePlaque3D
                    frameIdx={activeFrameIdx}
                    timeMode={timeMode}
                    onSelectFrame={(next) => onSubChange(String(next))}
                    onClose={() => onSubChange(undefined)}
                  />,
                  portalHosts.plaque,
                )
              : null}

            {calendarOpen
              ? createPortal(
                  <WallCalendar3D
                    onOpenInMonitor={() => {
                      onCloseCalendar();
                      setActiveApp("calendar");
                      onSelectZone("apps");
                    }}
                    onClose={onCloseCalendar}
                  />,
                  portalHosts.calendar,
                )
              : null}

            {activeZone === "playground" &&
            activePlaygroundItem &&
            !calendarOpen
              ? createPortal(
                  <PlaygroundCallout3D
                    itemId={activePlaygroundItem}
                    timeMode={timeMode}
                    onKickBall={() => actionsRef.current.kickBall()}
                    onPulseDragonBall={() =>
                      actionsRef.current.pulseDragonBall()
                    }
                    onRollHauntDie={() => actionsRef.current.rollHauntDie()}
                    onClose={() => onSubChange(undefined)}
                  />,
                  portalHosts.playground,
                )
              : null}
          </>
        ) : null}

        {!loaded ? (
          <div className={styles.loadingScrim} aria-live="polite">
            <span className={styles.loadingSpinner} aria-hidden="true" />
            <span>Loading 3D studio…</span>
          </div>
        ) : null}

        <div className={styles.hotspotsLayer} aria-hidden={!showHotspots}>
          {HOTSPOTS.map((spot, idx) => (
            <button
              key={spot.id}
              ref={(el) => {
                hotspotRefs.current[idx] = el;
              }}
              type="button"
              tabIndex={showHotspots ? 0 : -1}
              className={`${styles.hotspot} ${
                spot.accent === "mint"
                  ? styles.hotspotMint
                  : spot.accent === "gold"
                    ? styles.hotspotGold
                    : ""
              } ${showHotspots ? "" : styles.hotspotHidden}`}
              aria-label={spot.label}
              onClick={() => handleHotspotClick(spot.action)}
            >
              <span className={styles.dot} aria-hidden="true" />
              <span className={styles.tooltip}>{spot.label}</span>
            </button>
          ))}
        </div>

        {loaded && hintText ? (
          <div className={styles.hint} aria-hidden="true">
            {hintText}
          </div>
        ) : null}
      </div>
    );
  },
);

export default OfficeScene;
