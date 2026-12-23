import React, { useEffect, useMemo, useRef, type JSX, type ReactNode } from "react";
import { RoundedBox, Text, useTexture } from "@react-three/drei";
import { createPortal, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  MathUtils,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type Group,
  type MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
} from "three";
import { CASE_STUDIES, type CaseStudyEntry } from "@site/src/components/CaseStudy/registry";
import { BOOKING } from "@site/src/data/card-contact";
import { OFFICE_ENGAGEMENTS, PINNED_TESTIMONIALS } from "@site/src/data/office";
import { moverDayLight } from "@site/src/data/office-scene";
import type { ActionRegistry } from "./actions";
import BinderModel from "./clients-binder";
import FlipHint from "./flip-hint";
import { registerHintTarget } from "./hint-pulse";
import { MOVER_LAYER, shadowCasters } from "../mover-shadows";
import { useMover, type MoverName } from "./movers";
import {
  Button3D,
  COLOR,
  FACE_GAP,
  FONT,
  Face,
  InkMaterial,
  InkText,
  PaperMaterial,
  TextStack,
  inkUnder,
  setCursor,
  useInk,
  type PaperLight,
  type TextBlock,
} from "./primitives";
import { spring, stepSpring } from "./spring";

/** rest: on the desk or wall; front/back: held up to the camera with that face showing. */
export type CardMode = "rest" | "front" | "back";

type FaceSize = { width: number; height: number };

/**
 * Self-light on the print, at night and on a held card: at night the environment leaves paper near
 * black next to the lightmapped room, and a held card turns away from the room lights.
 */
const PRINT_GLOW = 0.45;
/** By day the front cover of a shelved binder faces away from the window, so it gets less light than the spine. */
const COVER_SHADE = 0.6;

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
  /** Runtime binder cover (copied from design/office/v2/textures/ into static/office/). */
  cover?: string;
  /** Runtime binder spine (written directly to static/office/clients/ by make_textures.py). */
  spine?: string;
  /** Headshot shown in a circle on the resting side of a quote card. */
  photo?: string;
  /** Case study binder: its logo and approved wording print on the cover and inside pages. */
  study?: CaseStudyEntry;
  /** Fraction of the view the held card fills. */
  fill: number;
  front: (size: FaceSize, enabled: boolean, actions: ActionRegistry, mode: CardMode, light: PaperLight) => ReactNode;
  back: (size: FaceSize, enabled: boolean, actions: ActionRegistry) => ReactNode;
};

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const NEG_X = new Vector3(-1, 0, 0);

/** Cards face +X with +Y up; a binder's local book frame has cover +Y and top toward -X (upright via pose quaternion). */
const FRAMES = {
  card: { normal: X, up: Y },
  binder: { normal: Y, up: NEG_X },
} as const;

const ENGAGEMENT_BY_MOVER: Record<string, (typeof OFFICE_ENGAGEMENTS)[number]["id"]> = {
  assessment: "assessment",
  fixed: "project",
  embedded: "retainer",
};

/** The tag has its own glow in both modes, and dims with the card. */
function TagMaterial({ light }: { light: PaperLight }): JSX.Element {
  const material = useRef<MeshStandardMaterial>(null);
  useInk(light, (share) => {
    material.current?.color.set(inkUnder(COLOR.forest, share));
    material.current?.emissive.set(inkUnder(COLOR.forest, share));
  });
  return (
    <meshStandardMaterial
      ref={material}
      color={COLOR.forest}
      emissive={COLOR.forest}
      emissiveIntensity={0.5}
      roughness={0.6}
    />
  );
}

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
        detailFace: "front" as const,
        kind: "card" as const,
        fill: 0.62,
        summary: [offer.title, offer.meta, offer.blurb, ...backBlocks.slice(1).map((b) => b.text)].join(" "),
        front: ({ width, height }, _enabled, _actions, mode, light) => (
          <>
            {offer.highlight && mode === "rest" ? (
              <group position={[-width / 2 + 0.026, height / 2 + 0.0048, 0]}>
                <mesh position={[0, 0, -0.0004]}>
                  <planeGeometry args={[0.044, 0.012]} />
                  <TagMaterial light={light} />
                </mesh>
                <InkText
                  light={light}
                  position={[0, 0.0005, FACE_GAP]}
                  fontSize={0.0054}
                  font={FONT.semibold}
                  color="#ffffff"
                  anchorX="center"
                  anchorY="middle"
                >
                  Start here
                </InkText>
              </group>
            ) : null}
            <TextStack
              x={-width / 2 + 0.008}
              y={height / 2 - 0.009}
              width={width - 0.016}
              light={light}
              blocks={[
                { text: "Ways to Work", size: 0.0054, font: FONT.semibold, color: COLOR.forestInk, gap: 0.0024 },
                { text: offer.title, size: 0.0102, font: FONT.serif, gap: 0.0026, lineHeight: 1.12 },
                { text: offer.meta, size: 0.0056, font: FONT.semibold, color: COLOR.forestInk, gap: 0.0032 },
                { text: offer.blurb, size: 0.0072, lineHeight: 1.3 },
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
    return [
      {
        id: `case-${study.slug}`,
        mover: `DYN_binder_${moverId}` as const,
        label: `${study.client} case study binder`,
        detailFace: "back" as const,
        kind: "binder" as const,
        fill: 0.62,
        summary: [study.client, study.engagement, `${study.numeral} ${study.numeralLabel}`, study.outcome].join(". "),
        cover: `/office/binder-cover-${moverId}.png`,
        // Both live spines print the official client wordmark logo and number band.
        spine: `/office/clients/spine-${moverId}.png`,
        study,
        front: () => null,
        back: () => null,
      },
    ];
  });
}

type PinPhotoProps = {
  src: string;
  radius: number;
  position: readonly [number, number, number];
  light: PaperLight;
};

/** Circular headshot for the resting side of a quote card: the circle clips the square source photo. */
function PinPhoto({ src, radius, position, light }: PinPhotoProps): JSX.Element {
  const map = useTexture(src);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return (
    <group position={position} raycast={() => null}>
      <mesh position={[0, 0, FACE_GAP]} raycast={() => null}>
        <circleGeometry args={[radius + 0.0006, 40]} />
        <InkMaterial light={light} color={COLOR.line} />
      </mesh>
      <mesh position={[0, 0, FACE_GAP * 1.6]} raycast={() => null}>
        <circleGeometry args={[radius, 40]} />
        <InkMaterial light={light} map={map} color="#ffffff" />
      </mesh>
    </group>
  );
}

function pinCards(): DeskCard[] {
  return (["luke", "anthony", "cathy"] as const).flatMap((moverId) => {
    const t = PINNED_TESTIMONIALS.find((q) => q.name.toLowerCase().startsWith(moverId));
    if (!t) return [];
    const quote = `“${t.description.trim()}”`;
    const photo = t.img;
    return [
      {
        id: `quote-${moverId}`,
        mover: `DYN_pincard_${moverId}` as const,
        label: `Quote from ${t.name}`,
        detailFace: "back" as const,
        kind: "card" as const,
        fill: 0.6,
        photo,
        summary: `${quote} ${t.name}, ${t.title}.`,
        front: ({ width, height }, _enabled, _actions, _mode, light) => {
          // Resting side on the pinboard: circular photo beside name and role, clear of the pin head at top centre.
          // The baked texture (textures/pin_*.png) uses the same fractions of the card.
          const photoX = -width / 2 + width * 0.1975;
          const photoR = width * 0.1235;
          const photoY = -height * 0.0278;
          const textX = -width / 2 + width * 0.3642;
          const textWidth = width * 0.59;
          return (
            <>
              <React.Suspense fallback={null}>
                <PinPhoto src={photo} radius={photoR} position={[photoX, photoY, 0]} light={light} />
              </React.Suspense>
              <mesh position={[textX + width * 0.05, height * 0.148, FACE_GAP]}>
                <planeGeometry args={[width * 0.111, height * 0.0139]} />
                <InkMaterial light={light} color={COLOR.forest} />
              </mesh>
              <InkText
                light={light}
                position={[textX, height * 0.0185, FACE_GAP]}
                anchorX="left"
                anchorY="middle"
                maxWidth={textWidth}
                fontSize={height * 0.099}
                font={FONT.serif}
                lineHeight={1.05}
                color={COLOR.ink}
              >
                {t.name}
              </InkText>
              <InkText
                light={light}
                position={[textX, -height * 0.1296, FACE_GAP]}
                anchorX="left"
                anchorY="middle"
                maxWidth={textWidth}
                fontSize={height * 0.0722}
                font={FONT.semibold}
                color={COLOR.forestInk}
              >
                {t.title}
              </InkText>
            </>
          );
        },
        back: ({ width, height }) => {
          // Quote side: the text block sits where the 1080 x 720 card art (textures/pin_*.png) is laid out.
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

/** Puts a replacement mesh on the layer the contact-shadow cameras render. */
const castContactShadow = (m: Object3D | null): void => {
  m?.layers.enable(MOVER_LAYER);
};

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
  const pose = useMover(scene, card.mover, replaced);
  const gl = useThree((s) => s.gl);
  const group = useRef<Group>(null);
  const hinge = useRef<Group>(null);
  useEffect(() => {
    const g = group.current;
    if (!g) return;
    shadowCasters.add(g);
    return () => {
      shadowCasters.delete(g);
    };
  }, []);
  useEffect(() => {
    const g = group.current;
    return replaced && g ? registerHintTarget(card.mover, g) : undefined;
  }, [replaced, card.mover]);
  const springs = useRef({ hover: spring(), focus: spring(), flip: spring(), open: spring() });
  const light = useRef<PaperLight>({ map: null, env: 1, glow: 0, ink: 1 }).current;
  const coverLight = useRef<PaperLight>({ map: null, env: 1, glow: 0, ink: 1 }).current;
  const dayLight = moverDayLight(card.mover) ?? 1;
  const isBinder = card.kind === "binder";
  const frame = FRAMES[card.kind];

  const geo = useMemo(() => {
    const right = new Vector3().crossVectors(frame.up, frame.normal);
    const depth = extent(pose.size, frame.normal);
    const sx = extent(pose.size, X);
    const sz = extent(pose.size, Z);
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
      /** Open binder spread: both covers lie side by side around the spine hinge. */
      openBook: {
        width: 2 * sx,
        height: sz,
        pivot: new Vector3(pose.center.x + sx / 2, pose.center.y, pose.center.z),
      },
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
      negR: new Vector3(),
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
    const fl = stepSpring(s.flip, !isBinder && mode === "back" ? 1 : 0, delta, 120, 15, reduced);
    // The cover waits until the binder is mostly lifted, then closes fast before the binder lands.
    const opening = mode !== "rest" && f > 0.55;
    const op = isBinder
      ? stepSpring(s.open, opening ? 1 : 0, delta, opening ? 55 : 220, opening ? 15 : 28, reduced)
      : 0;
    if (hinge.current) hinge.current.rotation.z = -Math.PI * op;
    const lift = Math.max(nightMix, MathUtils.clamp(f, 0, 1));
    light.ink = MathUtils.lerp(dayLight, 1, lift);
    coverLight.ink = MathUtils.lerp(dayLight * COVER_SHADE, 1, lift);
    light.map = coverLight.map = state.scene.environment;
    light.env = light.ink * state.scene.environmentIntensity;
    coverLight.env = coverLight.ink * state.scene.environmentIntensity;
    light.glow = coverLight.glow = PRINT_GLOW * lift;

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

    // Orientation that shows the card's face square to the camera, upright. An open binder puts its
    // spine on the left: local +Z up, local +Y to the camera, local +X to the left.
    if (isBinder) {
      tmp.negR.copy(tmp.r).negate();
      tmp.m.makeBasis(tmp.negR, tmp.b, tmp.u);
    } else {
      tmp.m.makeBasis(tmp.r, tmp.u, tmp.b).multiply(geo.basisT);
    }
    tmp.face.setFromRotationMatrix(tmp.m);

    // Distance at which the card fills `fill` of the view.
    const tanV = Math.tan(MathUtils.degToRad(cam.fov) / 2);
    const w = isBinder ? geo.openBook.width : geo.face.width * pose.scale.x;
    const hgt = isBinder ? geo.openBook.height : geo.face.height * pose.scale.y;
    const dist = Math.max(hgt / (2 * tanV * card.fill), w / (2 * tanV * cam.aspect * card.fill));
    tmp.focus.copy(tmp.camPos).addScaledVector(tmp.b, -dist);

    tmp.restCentre.copy(geo.centerScaled).applyQuaternion(pose.quaternion).add(pose.position);
    // Upright binders pull slightly forward along their spine (+X) on hover so they never clip the bookend or neighbour.
    tmp.scratch.copy(isBinder ? X : frame.normal).applyQuaternion(pose.quaternion);
    tmp.centre.copy(tmp.restCentre).addScaledVector(tmp.scratch, (isBinder ? 0.016 : 0.012) * h);
    tmp.centre.lerp(tmp.focus, f);

    tmp.q.copy(pose.quaternion);
    if (!isBinder) tmp.q.slerp(tmp.face, 0.22 * h);
    tmp.q.slerp(tmp.face, MathUtils.clamp(f, 0, 1.1));
    if (!isBinder) {
      tmp.flip.setFromAxisAngle(frame.up, Math.PI * fl);
      tmp.q.multiply(tmp.flip);
    }

    g.quaternion.copy(tmp.q);
    if (isBinder) {
      tmp.offset.copy(geo.openBook.pivot).applyQuaternion(tmp.q).multiplyScalar(MathUtils.clamp(f, 0, 1));
      g.position.copy(tmp.centre).sub(tmp.offset);
    } else {
      g.position.copy(tmp.centre).sub(tmp.offset.copy(geo.centerScaled).applyQuaternion(tmp.q));
    }
  });

  const frontEnabled = interactive && mode === "front";
  const backEnabled = interactive && mode === "back";
  // A labelled turning-arrow hint sits under the held face only; resting cards show no hint over their print.
  const heldHintSize = geo.face.height * 0.115;
  const heldHintAt: [number, number, number] = [
    0,
    geo.face.height / 2 + heldHintSize * 1.1,
    FACE_GAP * 1.5,
  ];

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
        card.study && card.cover && card.spine ? (
          <React.Suspense fallback={null}>
            <BinderModel
              pose={pose}
              study={card.study}
              cover={card.cover}
              spine={card.spine}
              light={light}
              coverLight={coverLight}
              pageEnabled={interactive && mode !== "rest"}
              hingeRef={hinge}
              actions={actions}
              showPrint={showPrint}
            />
          </React.Suspense>
        ) : null
      ) : (
        <>
          <RoundedBox
            ref={castContactShadow}
            position={pose.center}
            args={[pose.size.x, pose.size.y, pose.size.z]}
            radius={Math.min(0.0012, geo.depth / 2.01)}
            smoothness={2}
          >
            <PaperMaterial light={light} color={COLOR.paper} emissive={COLOR.paper} roughness={0.82} />
          </RoundedBox>
          <Face normal={frame.normal} up={frame.up} position={geo.frontAt}>
            {showPrint ? card.front(geo.face, frontEnabled, actions, mode, light) : null}
            {showPrint && mode === "front" ? (
              <FlipHint
                position={heldHintAt}
                size={heldHintSize}
                label="Tap to turn over"
                backing
                reduced={reduced}
              />
            ) : null}
          </Face>
          <Face normal={geo.back} up={frame.up} position={geo.backAt}>
            {showPrint && mode !== "rest" ? card.back(geo.face, backEnabled, actions) : null}
            {showPrint && mode === "back" ? (
              <FlipHint
                position={heldHintAt}
                size={heldHintSize}
                label="Tap to turn over"
                backing
                reduced={reduced}
              />
            ) : null}
          </Face>
        </>
      )}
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
