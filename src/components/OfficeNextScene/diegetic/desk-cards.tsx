import React, { useEffect, useMemo, useRef, type JSX, type ReactNode } from "react";
import { RoundedBox, Text, useTexture } from "@react-three/drei";
import { createPortal, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  MathUtils,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type Group,
  type MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CASE_STUDIES } from "@site/src/components/CaseStudy/registry";
import { BOOKING } from "@site/src/data/card-contact";
import { OFFICE_ENGAGEMENTS, PINNED_TESTIMONIALS } from "@site/src/data/office";
import type { ActionRegistry } from "./actions";
import { MOVER_LAYER, shadowCasters } from "../mover-shadows";
import { useMover, type MoverName, type MoverPose } from "./movers";
import { Button3D, COLOR, FACE_GAP, FONT, Face, TextStack, paperGlow, setCursor, type TextBlock } from "./primitives";
import { spring, stepSpring } from "./spring";

/** rest: on the desk or wall; front/back: held up to the camera with that face showing. */
export type CardMode = "rest" | "front" | "back";

type FaceSize = { width: number; height: number };

/** Emissive strength of a held card at full focus. */
const HELD_GLOW = 0.45;

export type DeskCard = {
  id: string;
  mover: MoverName;
  /** Accessible name of the card, for the DOM action list. */
  label: string;
  /** The face shown first when the card is picked up. */
  detailFace: "front" | "back";
  /** Plain text of both faces, read out by the DOM action list. */
  summary: string;
  kind: "card" | "binder";
  /** Binder print faces, copied from design/office/v2/textures/ into static/office-next/. */
  cover?: string;
  spine?: string;
  /** Fraction of the view the held card fills. */
  fill: number;
  front: (size: FaceSize, enabled: boolean, actions: ActionRegistry) => ReactNode;
  back: (size: FaceSize, enabled: boolean, actions: ActionRegistry) => ReactNode;
};

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const NEG_X = new Vector3(-1, 0, 0);

/** Cards face +X with +Y up; a binder lies flat, cover +Y, read with its top toward the wall (-X). */
const FRAMES = {
  card: { normal: X, up: Y },
  binder: { normal: Y, up: NEG_X },
} as const;

const ENGAGEMENT_BY_MOVER: Record<string, (typeof OFFICE_ENGAGEMENTS)[number]["id"]> = {
  assessment: "assessment",
  fixed: "project",
  embedded: "retainer",
};

function engagementCards(): DeskCard[] {
  return (["assessment", "fixed", "embedded"] as const).flatMap((moverId) => {
    const offer = OFFICE_ENGAGEMENTS.find((e) => e.id === ENGAGEMENT_BY_MOVER[moverId]);
    if (!offer) return [];
    const proof = offer.proof ? `Proof: ${offer.proof.client} — ${offer.proof.note}` : null;
    const backBlocks: TextBlock[] = [
      { text: offer.title, size: 0.0056, font: FONT.semibold, gap: 0.003 },
      { text: `You get: ${offer.get}`, size: 0.0039, gap: 0.0022 },
      { text: `You need: ${offer.need}`, size: 0.0039, gap: 0.0022 },
      { text: `${offer.extraLabel}: ${offer.extra}`, size: 0.0039, gap: 0.0022 },
      ...(proof ? [{ text: proof, size: 0.0037, color: COLOR.forestInk, gap: 0.002 }] : []),
    ];
    return [
      {
        id: `eng-${offer.id}`,
        mover: `DYN_engcard_${moverId}` as const,
        label: offer.title,
        detailFace: "back" as const,
        kind: "card" as const,
        fill: 0.62,
        summary: [offer.title, offer.meta, offer.blurb, ...backBlocks.slice(1).map((b) => b.text)].join(" "),
        front: ({ width, height }) => (
          <>
            {offer.highlight ? (
              <group position={[-width / 2 + 0.024, height / 2 + 0.0045, 0]}>
                <mesh position={[0, 0, -0.0004]}>
                  <planeGeometry args={[0.04, 0.011]} />
                  <meshStandardMaterial color={COLOR.forest} emissive={COLOR.forest} emissiveIntensity={0.5} roughness={0.6} />
                </mesh>
                <Text
                  position={[0, 0.0005, FACE_GAP]}
                  fontSize={0.0048}
                  font={FONT.semibold}
                  color="#ffffff"
                  anchorX="center"
                  anchorY="middle"
                >
                  Start here
                </Text>
              </group>
            ) : null}
            <TextStack
              x={-width / 2 + 0.008}
              y={height / 2 - 0.01}
              width={width - 0.016}
              blocks={[
                { text: "Ways to Work", size: 0.0036, font: FONT.semibold, color: COLOR.forestInk, gap: 0.003 },
                { text: offer.title, size: 0.0086, font: FONT.serif, gap: 0.0028, lineHeight: 1.15 },
                { text: offer.meta, size: 0.0038, color: COLOR.muted, gap: 0.0045 },
                { text: offer.blurb, size: 0.0046 },
              ]}
            />
          </>
        ),
        back: ({ width, height }, enabled, actions) => (
          <>
            <TextStack x={-width / 2 + 0.007} y={height / 2 - 0.008} width={width - 0.014} blocks={backBlocks} />
            <Button3D
              position={[0, -height / 2 + 0.009]}
              width={width - 0.014}
              height={0.0085}
              fontSize={0.0036}
              label={BOOKING.label}
              variant="solid"
              enabled={enabled}
              onPress={() => actions.run("book")}
            />
          </>
        ),
      },
    ];
  });
}

const STUDY_BY_MOVER = {
  agi: "american-growth-insurance",
  portico: "portico-embedded-retainer",
} as const;

function binders(): DeskCard[] {
  return (["agi", "portico"] as const).flatMap((moverId) => {
    const study = CASE_STUDIES.find((c) => c.slug === STUDY_BY_MOVER[moverId]);
    if (!study) return [];
    const readLabel = `Read full ${study.client} case study`;
    return [
      {
        id: `case-${study.slug}`,
        mover: `DYN_binder_${moverId}` as const,
        label: `${study.client} case study`,
        detailFace: "back" as const,
        kind: "binder" as const,
        fill: 0.6,
        summary: [study.client, study.engagement, `${study.numeral} ${study.numeralLabel}`, study.outcome].join(". "),
        cover: `/office-next/binder-cover-${moverId}.png`,
        spine: `/office-next/binder-spine-${moverId}.png`,
        front: () => null,
        back: ({ width, height }, enabled, actions) => (
          <>
            <TextStack
              x={-width / 2 + 0.022}
              y={height / 2 - 0.022}
              width={width - 0.044}
              blocks={[
                { text: study.client, size: 0.0085, font: FONT.semibold, color: COLOR.forestInk, gap: 0.008 },
                { text: study.numeral, size: 0.026, font: FONT.serif, gap: 0.004, lineHeight: 1.1 },
                { text: study.numeralLabel, size: 0.0105, color: COLOR.muted, gap: 0.012 },
                { text: study.outcome, size: 0.0105, lineHeight: 1.4 },
              ]}
            />
            <Button3D
              position={[0, -height / 2 + 0.026]}
              width={width - 0.044}
              height={0.022}
              fontSize={0.0085}
              label={readLabel}
              variant="solid"
              enabled={enabled}
              onPress={() => actions.run(`case-${study.slug}`)}
            />
          </>
        ),
      },
    ];
  });
}

function PinPhoto({ src, size }: { src: string; size: number }): JSX.Element {
  const map = useTexture(src);
  return (
    <mesh position={[0, 0, FACE_GAP]}>
      <circleGeometry args={[size / 2, 48]} />
      <meshStandardMaterial map={map} roughness={0.8} />
    </mesh>
  );
}

function pinCards(): DeskCard[] {
  return (["luke", "anthony", "cathy"] as const).flatMap((moverId) => {
    const t = PINNED_TESTIMONIALS.find((q) => q.name.toLowerCase().startsWith(moverId));
    if (!t) return [];
    const quote = `“${t.description.trim()}”`;
    return [
      {
        id: `quote-${moverId}`,
        mover: `DYN_pincard_${moverId}` as const,
        label: `Quote from ${t.name}`,
        detailFace: "front" as const,
        kind: "card" as const,
        fill: 0.6,
        summary: `${quote} ${t.name}, ${t.title}.`,
        front: ({ width, height }) => {
          // Matches the 1080 x 720 placeholder art in textures/pin_*.png: the quote fills the
          // ruled block and the name sits bottom-left at the same size as the printed line.
          const left = -width / 2 + (90 / 1080) * width;
          const top = height / 2;
          const quoteWidth = width * (760 / 1080);
          const quoteTop = top - (170 / 720) * height;
          const nameTop = top - (520 / 720) * height;
          const room = quoteTop - nameTop - 0.006;
          // 0.82 is the wrap and hard-line overhead of Inter at lineHeight 1.32.
          const quoteSize = Math.min(0.0048, Math.sqrt((room * quoteWidth) / (0.82 * quote.length)));
          return (
            <>
              <Text
                position={[left, quoteTop, FACE_GAP]}
                anchorX="left"
                anchorY="top"
                maxWidth={quoteWidth}
                fontSize={quoteSize}
                font={FONT.regular}
                lineHeight={1.32}
                color={COLOR.ink}
              >
                {quote}
              </Text>
              <Text
                position={[left, nameTop, FACE_GAP]}
                anchorX="left"
                anchorY="top"
                fontSize={(52 / 720) * height}
                font={FONT.regular}
                color={COLOR.ink}
              >
                {t.name}
              </Text>
              <Text
                position={[left, nameTop - (70 / 720) * height, FACE_GAP]}
                anchorX="left"
                anchorY="top"
                fontSize={(26 / 720) * height}
                font={FONT.regular}
                color={COLOR.muted}
              >
                {t.title}
              </Text>
            </>
          );
        },
        back: ({ width }) => (
          <>
            <group position={[0, 0.016, 0]}>
              <React.Suspense fallback={null}>
                <PinPhoto src={t.img} size={0.04} />
              </React.Suspense>
            </group>
            <TextStack
              x={-width / 2 + 0.01}
              y={-0.01}
              width={width - 0.02}
              blocks={[
                { text: t.name, size: 0.0075, font: FONT.serif, align: "center", gap: 0.002 },
                { text: t.title, size: 0.0048, color: COLOR.muted, align: "center" },
              ]}
            />
          </>
        ),
      },
    ];
  });
}

export const DESK_CARDS: readonly DeskCard[] = [...engagementCards(), ...binders(), ...pinCards()];

type CardProps = {
  card: DeskCard;
  scene: Object3D;
  mode: CardMode;
  hovered: boolean;
  interactive: boolean;
  showPrint: boolean;
  reduced: boolean;
  actions: ActionRegistry;
  onHover: (id: string | null) => void;
  onClick: (id: string) => void;
  onMissed: (id: string) => void;
  nightMix: number;
};

/** Extent of a size vector along a unit axis of the mover's frame. */
function extent(size: Vector3, axis: Vector3): number {
  return Math.abs(size.x * axis.x) + Math.abs(size.y * axis.y) + Math.abs(size.z * axis.z);
}

const BINDER_PAGE_EDGES = "/office-next/page-edges.png";
const BINDER_PAPER = "#f6f6f3";

/** A printed plane on a face, loaded from static/office-next/ and lifted with the card. */
function PrintedArt({
  src,
  width,
  height,
  glow,
  roughness,
}: {
  src: string;
  width: number;
  height: number;
  glow: number;
  roughness: number;
}): JSX.Element {
  const map = useTexture(src);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return (
    <mesh position={[0, 0, FACE_GAP]}>
      <planeGeometry args={[width, height]} />
      <meshStandardMaterial
        map={map}
        emissive="#ffffff"
        emissiveMap={map}
        emissiveIntensity={glow}
        roughness={roughness}
      />
    </mesh>
  );
}

/** Two covers and the spine, merged into one paper mesh to save two draws per binder. */
function binderPaperGeometry(pose: MoverPose): BufferGeometry {
  const { center, size } = pose;
  const cover = 0.004;
  const spine = 0.006;
  const top = new RoundedBoxGeometry(size.x, cover, size.z, 1, 0.0015);
  top.translate(center.x, center.y + size.y / 2 - cover / 2, center.z);
  const bottom = new RoundedBoxGeometry(size.x, cover, size.z, 1, 0.0015);
  bottom.translate(center.x, center.y - size.y / 2 + cover / 2, center.z);
  const spinePart = new RoundedBoxGeometry(spine, size.y, size.z, 1, 0.002);
  spinePart.translate(center.x + size.x / 2 - spine / 2, center.y, center.z);
  const merged = mergeGeometries([top, bottom, spinePart], false);
  if (!merged) return top;
  top.dispose();
  bottom.dispose();
  spinePart.dispose();
  return merged;
}

/** Puts a replacement mesh on the layer the contact-shadow cameras render. */
const castContactShadow = (m: Object3D | null): void => {
  m?.layers.enable(MOVER_LAYER);
};

/** Two covers, the page block and the spine of a ring binder lying in the mover frame. */
function BinderBody({ pose, glow }: { pose: MoverPose; glow: number }): JSX.Element {
  const pages = useTexture(BINDER_PAGE_EDGES);
  pages.colorSpace = SRGBColorSpace;
  pages.anisotropy = 8;
  const { center, size } = pose;
  const paper = useMemo(() => binderPaperGeometry(pose), [pose]);
  useEffect(() => () => paper.dispose(), [paper]);
  return (
    <>
      <mesh ref={castContactShadow} geometry={paper}>
        <meshStandardMaterial
          color={BINDER_PAPER}
          emissive={BINDER_PAPER}
          emissiveIntensity={glow}
          roughness={0.5}
        />
      </mesh>
      <mesh ref={castContactShadow} position={[center.x - 0.006, center.y, center.z]}>
        <boxGeometry args={[size.x - 0.028, size.y - 0.012, size.z - 0.02]} />
        <meshStandardMaterial
          map={pages}
          emissive="#ffffff"
          emissiveMap={pages}
          emissiveIntensity={glow}
          roughness={0.85}
        />
      </mesh>
    </>
  );
}

function Card({
  card,
  scene,
  mode,
  hovered,
  interactive,
  showPrint,
  reduced,
  actions,
  onHover,
  onClick,
  onMissed,
  nightMix,
}: CardProps): JSX.Element {
  // Outside Clients a resting card keeps its baked print: the runtime faces only mount where they are legible.
  const replaced = card.kind === "binder" || showPrint || mode !== "rest";
  const pose: MoverPose = useMover(scene, card.mover, replaced);
  const gl = useThree((s) => s.gl);
  const group = useRef<Group>(null);
  useEffect(() => {
    const g = group.current;
    if (!g) return;
    shadowCasters.add(g);
    return () => {
      shadowCasters.delete(g);
    };
  }, []);
  const springs = useRef({ hover: spring(), focus: spring(), flip: spring() });
  const paper = useRef<MeshStandardMaterial>(null);
  const frame = FRAMES[card.kind];

  const geo = useMemo(() => {
    const right = new Vector3().crossVectors(frame.up, frame.normal);
    const depth = extent(pose.size, frame.normal);
    return {
      right,
      depth,
      face: { width: extent(pose.size, right), height: extent(pose.size, frame.up) },
      frontAt: pose.center.clone().addScaledVector(frame.normal, depth / 2),
      backAt: pose.center.clone().addScaledVector(frame.normal, -depth / 2),
      back: frame.normal.clone().negate(),
      /** Mover frame (right, up, normal) as columns; transposed, it maps the mover frame to that basis. */
      basisT: new Matrix4().makeBasis(right, frame.up, frame.normal).transpose(),
      centerScaled: pose.center.clone().multiply(pose.scale),
    };
  }, [pose, frame]);

  const tmp = useMemo(
    () => ({
      inv: new Matrix4(),
      parentQ: new Quaternion(),
      camQ: new Quaternion(),
      camPos: new Vector3(),
      r: new Vector3(),
      u: new Vector3(),
      b: new Vector3(),
      face: new Quaternion(),
      m: new Matrix4(),
      q: new Quaternion(),
      flip: new Quaternion(),
      restCentre: new Vector3(),
      centre: new Vector3(),
      offset: new Vector3(),
      focus: new Vector3(),
      scratch: new Vector3(),
    }),
    [],
  );

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const s = springs.current;
    const h = stepSpring(s.hover, hovered && mode === "rest" ? 1 : 0, delta, 260, 22, reduced);
    const f = stepSpring(s.focus, mode === "rest" ? 0 : 1, delta, 110, 19, reduced);
    const fl = stepSpring(s.flip, mode === "back" ? 1 : 0, delta, 120, 15, reduced);
    // A held card turns away from the room lights; a soft self-light keeps its print readable.
    if (paper.current) paper.current.emissiveIntensity = Math.max(paperGlow(nightMix), HELD_GLOW * MathUtils.clamp(f, 0, 1));

    if (h === 0 && f === 0 && fl === 0) {
      g.position.copy(pose.position);
      g.quaternion.copy(pose.quaternion);
      return;
    }

    // Camera pose in the parent's frame.
    const cam = state.camera as PerspectiveCamera;
    pose.parent.updateWorldMatrix(true, false);
    tmp.inv.copy(pose.parent.matrixWorld).invert();
    cam.getWorldPosition(tmp.camPos).applyMatrix4(tmp.inv);
    pose.parent.matrixWorld.decompose(tmp.scratch, tmp.parentQ, tmp.offset);
    cam.getWorldQuaternion(tmp.camQ).premultiply(tmp.parentQ.invert());
    tmp.r.set(1, 0, 0).applyQuaternion(tmp.camQ);
    tmp.u.set(0, 1, 0).applyQuaternion(tmp.camQ);
    tmp.b.set(0, 0, 1).applyQuaternion(tmp.camQ);

    // Orientation that shows the card's face square to the camera, upright.
    tmp.m.makeBasis(tmp.r, tmp.u, tmp.b).multiply(geo.basisT);
    tmp.face.setFromRotationMatrix(tmp.m);

    // Distance at which the card fills `fill` of the view.
    const tanV = Math.tan(MathUtils.degToRad(cam.fov) / 2);
    const w = geo.face.width * pose.scale.x;
    const hgt = geo.face.height * pose.scale.y;
    const dist = Math.max(hgt / (2 * tanV * card.fill), w / (2 * tanV * cam.aspect * card.fill));
    tmp.focus.copy(tmp.camPos).addScaledVector(tmp.b, -dist);

    tmp.restCentre.copy(geo.centerScaled).applyQuaternion(pose.quaternion).add(pose.position);
    tmp.scratch.copy(frame.normal).applyQuaternion(pose.quaternion);
    tmp.centre.copy(tmp.restCentre).addScaledVector(tmp.scratch, 0.012 * h);
    tmp.centre.lerp(tmp.focus, f);

    tmp.q.copy(pose.quaternion).slerp(tmp.face, 0.22 * h);
    tmp.q.slerp(tmp.face, MathUtils.clamp(f, 0, 1.1));
    tmp.flip.setFromAxisAngle(frame.up, Math.PI * fl);
    tmp.q.multiply(tmp.flip);

    g.quaternion.copy(tmp.q);
    g.position.copy(tmp.centre).sub(tmp.offset.copy(geo.centerScaled).applyQuaternion(tmp.q));
  });

  const frontEnabled = interactive && mode === "front";
  const backEnabled = interactive && mode === "back";
  const isBinder = card.kind === "binder";
  const glow = Math.max(paperGlow(nightMix), mode !== "rest" ? HELD_GLOW : 0);

  return createPortal(
    <group
      ref={group}
      visible={replaced}
      position={pose.position}
      quaternion={pose.quaternion}
      scale={pose.scale}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        if (!interactive) return;
        e.stopPropagation();
        onHover(card.id);
        setCursor(gl.domElement, "pointer");
      }}
      onPointerOut={() => {
        if (!interactive) return;
        onHover(null);
        setCursor(gl.domElement, "");
      }}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        if (interactive) e.stopPropagation();
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (!interactive) return;
        e.stopPropagation();
        onClick(card.id);
      }}
      onPointerMissed={() => onMissed(card.id)}
    >
      {isBinder ? (
        <React.Suspense fallback={null}>
          <BinderBody pose={pose} glow={glow} />
        </React.Suspense>
      ) : (
        <RoundedBox
          ref={castContactShadow}
          position={pose.center}
          args={[pose.size.x, pose.size.y, pose.size.z]}
          radius={Math.min(0.0012, geo.depth / 2.01)}
          smoothness={2}
        >
          <meshStandardMaterial
            ref={paper}
            color={COLOR.paper}
            emissive={COLOR.paper}
            emissiveIntensity={0}
            roughness={0.82}
          />
        </RoundedBox>
      )}
      {isBinder && card.cover && card.spine ? (
        <>
          <Face normal={frame.normal} up={frame.up} position={geo.frontAt}>
            <React.Suspense fallback={null}>
              <PrintedArt src={card.cover} width={geo.face.width} height={geo.face.height} glow={glow} roughness={0.5} />
            </React.Suspense>
          </Face>
          <Face
            normal={X}
            up={Y}
            position={new Vector3(pose.center.x + pose.size.x / 2 + FACE_GAP, pose.center.y, pose.center.z)}
          >
            <React.Suspense fallback={null}>
              <PrintedArt src={card.spine} width={pose.size.z} height={pose.size.y} glow={glow} roughness={0.5} />
            </React.Suspense>
          </Face>
        </>
      ) : (
        <Face normal={frame.normal} up={frame.up} position={geo.frontAt}>
          {showPrint ? card.front(geo.face, frontEnabled, actions) : null}
        </Face>
      )}
      <Face normal={geo.back} up={frame.up} position={geo.backAt}>
        {showPrint && mode !== "rest" ? card.back(geo.face, backEnabled, actions) : null}
      </Face>
    </group>,
    pose.parent,
  );
}

type DeskCardsProps = {
  scene: Object3D;
  modes: Readonly<Record<string, CardMode>>;
  hovered: string | null;
  interactive: boolean;
  /** The printed faces are only legible with the Clients zone active; elsewhere resting cards show their baked print. */
  showPrint: boolean;
  reduced: boolean;
  actions: ActionRegistry;
  onHover: (id: string | null) => void;
  onClick: (id: string) => void;
  onMissed: (id: string) => void;
  nightMix: number;
};

/** The Clients zone props: engagement cards, case-study binders and pinned quotes. */
export default function DeskCards({ modes, hovered, ...rest }: DeskCardsProps): JSX.Element {
  return (
    <>
      {DESK_CARDS.map((card) => (
        <Card key={card.id} card={card} mode={modes[card.id] ?? "rest"} hovered={hovered === card.id} {...rest} />
      ))}
    </>
  );
}
