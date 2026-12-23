import React, { useMemo, useRef, useState, type ComponentProps, type JSX, type ReactNode } from "react";
import { RoundedBox, Text } from "@react-three/drei";
import { useFrame, useThree, type ThreeElements, type ThreeEvent } from "@react-three/fiber";
import {
  Color,
  Matrix4,
  Quaternion,
  Vector3,
  type Group,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  type Texture,
} from "three";
import { spring, stepSpring } from "./spring";

/** WOFF, not WOFF2: troika-three-text cannot parse WOFF2. Inter and Besley are both OFL. */
export const FONT = {
  regular: "/office/fonts/inter-latin-400.woff",
  semibold: "/office/fonts/inter-latin-600.woff",
  bold: "/office/fonts/inter-latin-700.woff",
  serif: "/office/fonts/besley-latin-700.woff",
} as const;

/** DESIGN.md colours: Forest Canopy, Forest Ink, card ink. */
export const COLOR = {
  forest: "#2e8555",
  forestInk: "#29784c",
  ink: "#1a1a1a",
  muted: "#5a6164",
  paper: "#fbfaf7",
  line: "#d9dcd9",
} as const;

/** Lifts printed text and buttons off a face so they never z-fight with it. */
export const FACE_GAP = 0.0002;

/**
 * Self-light on the framed picture that glides to the camera. It gets only the environment map, which
 * leaves it grey by day and near black by night next to the lightmapped room.
 */
export function paperGlow(nightMix: number): number {
  return 0.3 + 0.15 * nightMix;
}

/**
 * Light on a printed prop: the environment map, its strength, the self-light, and `ink`, the share of
 * the full light. The prop's owner writes it each frame, from outside its portal: inside one, R3F's
 * `scene` is the container.
 */
export type PaperLight = { map: Texture | null; env: number; glow: number; ink: number };

type PaperMaterialProps = ThreeElements["meshStandardMaterial"] & { light: PaperLight };

/** Standard material of a printed prop, lit by `light` instead of the full scene environment. */
export function PaperMaterial({ light, ...props }: PaperMaterialProps): JSX.Element {
  const material = useRef<MeshStandardMaterial>(null);
  useFrame(() => {
    const m = material.current;
    if (!m) return;
    // three reads envMapIntensity only from a material that has its own envMap.
    m.envMap = light.map;
    m.envMapIntensity = light.env;
    m.emissiveIntensity = light.glow;
  });
  return <meshStandardMaterial ref={material} {...props} />;
}

/** A print colour under `share` of the full light. */
export function inkUnder(hex: string, share: number): string {
  return share === 1 ? hex : `#${new Color(hex).multiplyScalar(share).getHexString()}`;
}

/** Text and photos are unlit: `paint` gets the paper's share of the light each time it changes, so the print follows. */
export function useInk(light: PaperLight | undefined, paint: (share: number) => void): void {
  const painted = useRef(1);
  useFrame(() => {
    if (!light || light.ink === painted.current) return;
    painted.current = light.ink;
    paint(light.ink);
  });
}

type InkMaterialProps = { light: PaperLight; color: string; map?: Texture };

/** Unlit print on a paper lit by `light`. */
export function InkMaterial({ light, color, map }: InkMaterialProps): JSX.Element {
  const material = useRef<MeshBasicMaterial>(null);
  useInk(light, (share) => material.current?.color.set(inkUnder(color, share)));
  return <meshBasicMaterial ref={material} map={map} color={color} toneMapped={false} />;
}

type InkTextProps = ComponentProps<typeof Text> & { light?: PaperLight; color: string };

/** Text on a paper lit by `light`; without one it keeps its full colour. */
export function InkText({ light, color, ...props }: InkTextProps): JSX.Element {
  const text = useRef<{ color: string }>(null);
  useInk(light, (share) => {
    if (text.current) text.current.color = inkUnder(color, share);
  });
  return <Text ref={text} color={color} {...props} />;
}

export function setCursor(el: HTMLElement, cursor: string): void {
  el.style.cursor = cursor;
  // CursorSync rewrites the canvas cursor every frame; this flag keeps a prop's pointer.
  if (cursor) el.dataset.propCursor = cursor;
  else delete el.dataset.propCursor;
  if (el.parentElement) el.parentElement.style.cursor = cursor;
}

type FaceProps = {
  /** Outward normal of the face, in the mover's frame. */
  normal: Vector3;
  /** Up direction on the face, in the mover's frame. */
  up: Vector3;
  /** Centre of the face plane, in the mover's frame. */
  position: Vector3;
  children: ReactNode;
};

/** A frame on a face: children lay out in its XY plane (metres), +Z out of the face. */
export function Face({ normal, up, position, children }: FaceProps): JSX.Element {
  const quaternion = useMemo(() => {
    const right = new Vector3().crossVectors(up, normal);
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, normal));
  }, [normal, up]);
  return (
    <group position={position} quaternion={quaternion}>
      {children}
    </group>
  );
}

export type TextBlock = {
  text: string;
  size: number;
  font?: string;
  color?: string;
  /** Space after the block, in metres. */
  gap?: number;
  lineHeight?: number;
  align?: "left" | "center";
};

type TextStackProps = {
  blocks: readonly TextBlock[];
  /** Top-left corner of the stack on the face. */
  x: number;
  y: number;
  width: number;
  light?: PaperLight;
};

/** Text blocks stacked top-down; each block's height comes from troika's layout once it syncs. */
export function TextStack({ blocks, x, y, width, light }: TextStackProps): JSX.Element {
  const [heights, setHeights] = useState<readonly number[]>([]);
  let cursor = y;
  return (
    <>
      {blocks.map((b, i) => {
        const top = cursor;
        cursor -= (heights[i] ?? b.size * 1.3) + (b.gap ?? b.size * 0.7);
        const centred = b.align === "center";
        return (
          <InkText
            key={`${i}-${b.text.slice(0, 12)}`}
            light={light}
            position={[centred ? x + width / 2 : x, top, FACE_GAP]}
            anchorX={centred ? "center" : "left"}
            anchorY="top"
            textAlign={centred ? "center" : "left"}
            maxWidth={width}
            fontSize={b.size}
            font={b.font ?? FONT.regular}
            lineHeight={b.lineHeight ?? 1.32}
            color={b.color ?? COLOR.ink}
            onSync={(mesh: { textRenderInfo?: { blockBounds: number[] } }) => {
              const bb = mesh.textRenderInfo?.blockBounds;
              if (!bb) return;
              const h = bb[3] - bb[1];
              setHeights((prev) => {
                if (Math.abs((prev[i] ?? -1) - h) < 1e-6) return prev;
                const next = [...prev];
                next[i] = h;
                return next;
              });
            }}
          >
            {b.text}
          </InkText>
        );
      })}
    </>
  );
}

export type ButtonVariant = "solid" | "outline" | "quiet";

const BUTTON_FILL: Record<ButtonVariant, string> = {
  solid: COLOR.forest,
  outline: "#f7f9f8",
  quiet: "#eef1ef",
};
const BUTTON_TEXT: Record<ButtonVariant, string> = {
  solid: "#ffffff",
  outline: COLOR.forestInk,
  quiet: COLOR.ink,
};

type Button3DProps = {
  position: readonly [number, number];
  width: number;
  height: number;
  label: string;
  variant?: ButtonVariant;
  fontSize?: number;
  enabled: boolean;
  onPress: () => void;
};

const BUTTON_DEPTH = 0.0012;

/** A raised button on a face: lifts on hover, sinks on press, and calls onPress on click. */
export function Button3D({
  position,
  width,
  height,
  label,
  variant = "quiet",
  fontSize,
  enabled,
  onPress,
}: Button3DProps): JSX.Element {
  const gl = useThree((s) => s.gl);
  const group = useRef<Group>(null);
  const fill = useRef<MeshStandardMaterial>(null);
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const z = useRef(spring(0));
  const base = useMemo(() => new Color(BUTTON_FILL[variant]), [variant]);
  const hot = useMemo(
    () => base.clone().lerp(new Color(variant === "solid" ? "#3aa36a" : "#dff1e7"), 0.6),
    [base, variant],
  );

  useFrame((_, delta) => {
    const goal = !enabled ? 0 : pressed ? -0.0006 : hovered ? 0.0007 : 0;
    const value = stepSpring(z.current, goal, delta, 400, 28);
    if (group.current) group.current.position.z = FACE_GAP + BUTTON_DEPTH / 2 + value;
    if (fill.current) {
      fill.current.color.copy(enabled && hovered ? hot : base);
      fill.current.emissive.copy(fill.current.color);
    }
  });

  const radius = Math.min(height / 2, 0.0016);
  return (
    <group
      ref={group}
      position={[position[0], position[1], FACE_GAP + BUTTON_DEPTH / 2]}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        if (!enabled) return;
        e.stopPropagation();
        setHovered(true);
        setCursor(gl.domElement, "pointer");
      }}
      onPointerOut={() => {
        setHovered(false);
        setPressed(false);
        setCursor(gl.domElement, "");
      }}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        if (!enabled) return;
        e.stopPropagation();
        setPressed(true);
      }}
      onPointerUp={() => setPressed(false)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (!enabled) return;
        e.stopPropagation();
        onPress();
      }}
    >
      {variant === "outline" ? (
        <RoundedBox args={[width, height, BUTTON_DEPTH * 0.6]} radius={radius} smoothness={3}>
          <meshStandardMaterial color={COLOR.forest} roughness={0.6} />
        </RoundedBox>
      ) : null}
      <RoundedBox
        args={
          variant === "outline"
            ? [width - 0.0009, height - 0.0009, BUTTON_DEPTH]
            : [width, height, BUTTON_DEPTH]
        }
        radius={radius}
        smoothness={3}
      >
        <meshStandardMaterial ref={fill} color={base} emissive={base} emissiveIntensity={0.35} roughness={0.55} />
      </RoundedBox>
      <Text
        position={[0, 0, BUTTON_DEPTH / 2 + FACE_GAP]}
        anchorX="center"
        anchorY="middle"
        fontSize={fontSize ?? height * 0.42}
        font={FONT.semibold}
        color={BUTTON_TEXT[variant]}
        maxWidth={width * 0.94}
      >
        {label}
      </Text>
    </group>
  );
}

type HitAreaProps = {
  position: readonly [number, number];
  width: number;
  height: number;
  enabled: boolean;
  onPress: () => void;
};

/** An invisible press target over printed art; it glows mint on hover. */
export function HitArea({ position, width, height, enabled, onPress }: HitAreaProps): JSX.Element {
  const gl = useThree((s) => s.gl);
  const [hovered, setHovered] = useState(false);
  return (
    <mesh
      position={[position[0], position[1], FACE_GAP * 2]}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        if (!enabled) return;
        e.stopPropagation();
        setHovered(true);
        setCursor(gl.domElement, "pointer");
      }}
      onPointerOut={() => {
        setHovered(false);
        setCursor(gl.domElement, "");
      }}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        if (enabled) e.stopPropagation();
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (!enabled) return;
        e.stopPropagation();
        onPress();
      }}
    >
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial
        color="#25c2a0"
        transparent
        opacity={enabled && hovered ? 0.16 : 0}
        depthWrite={false}
      />
    </mesh>
  );
}
