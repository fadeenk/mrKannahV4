import React, { useEffect, useMemo, type JSX, type RefObject } from "react";
import { RoundedBox, Text, useTexture } from "@react-three/drei";
import {
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type Group,
  type Object3D,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CaseStudyEntry } from "@site/src/components/CaseStudy/registry";
import { MOVER_LAYER } from "../mover-shadows";
import type { MoverPose } from "./movers";
import type { ActionRegistry } from "./actions";
import { Button3D, COLOR, FACE_GAP, FONT, Face, TextStack, type TextBlock } from "./primitives";

const BINDER_PAGE_EDGES = "/office-next/page-edges.png";
const BINDER_PAPER = "#f6f6f3";
const COVER_T = 0.004;
const SPINE_W = 0.006;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const NEG_X = new Vector3(-1, 0, 0);
const NEG_Y = new Vector3(0, -1, 0);

/** Portico's PNG comes from the logo carousel; AGI's wide lockup is rasterised from the case-study SVG. */
function binderLogo(study: CaseStudyEntry): string {
  return study.slug === "american-growth-insurance"
    ? "/office-next/clients/agi-logo.png"
    : study.logo.src;
}

/** Back cover and spine, merged into one paper mesh; the front cover swings separately. */
function basePaperGeometry(pose: MoverPose): BufferGeometry {
  const { center, size } = pose;
  const back = new RoundedBoxGeometry(size.x, COVER_T, size.z, 1, 0.0015);
  back.translate(center.x, center.y - size.y / 2 + COVER_T / 2, center.z);
  const spine = new RoundedBoxGeometry(SPINE_W, size.y, size.z, 1, 0.002);
  spine.translate(center.x + size.x / 2 - SPINE_W / 2, center.y, center.z);
  const merged = mergeGeometries([back, spine], false);
  if (!merged) return back;
  back.dispose();
  spine.dispose();
  return merged;
}

const castContactShadow = (m: Object3D | null): void => {
  m?.layers.enable(MOVER_LAYER);
};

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

type BinderModelProps = {
  pose: MoverPose;
  study: CaseStudyEntry;
  cover: string;
  spine: string;
  glow: number;
  /** The inside link button is live: Clients zone active and the book open. */
  pageEnabled: boolean;
  hingeRef: RefObject<Group | null>;
  actions: ActionRegistry;
  showPrint: boolean;
};

/**
 * A ring binder that opens like a book: the back cover, page block and spine stay together,
 * the front cover hinges on the spine edge, and the inside cover and first page hold the
 * case-study summary.
 */
export default function BinderModel({
  pose,
  study,
  cover,
  spine,
  glow,
  pageEnabled,
  hingeRef,
  actions,
  showPrint,
}: BinderModelProps): JSX.Element {
  const { center, size } = pose;
  const sx = size.x;
  const sy = size.y;
  const sz = size.z;
  const cx = center.x;
  const cy = center.y;
  const cz = center.z;

  const base = useMemo(() => basePaperGeometry(pose), [pose]);
  useEffect(() => () => base.dispose(), [base]);

  const pages = useTexture(BINDER_PAGE_EDGES);
  pages.colorSpace = SRGBColorSpace;
  pages.anisotropy = 8;
  const logo = useTexture(binderLogo(study));
  logo.colorSpace = SRGBColorSpace;
  logo.anisotropy = 8;

  const aspect = study.logo.width / study.logo.height;
  const coverLogoW = study.logo.wide ? sz * 0.46 : sz * 0.22;
  const coverLogoH = coverLogoW / aspect;
  const insideLogoW = study.logo.wide ? 0.19 : 0.085;
  const insideLogoH = insideLogoW / aspect;

  const hingeX = cx + sx / 2;
  const coverY = cy + sy / 2 - COVER_T / 2;
  const pageW = sx - 0.028;
  const pageH = sy - 0.012;
  const pageD = sz - 0.02;
  const pageX = cx - 0.006;
  const pageTop = cy + pageH / 2;
  const spineAt = useMemo(() => new Vector3(cx + sx / 2 + FACE_GAP, cy, cz), [cx, sx, cy, cz]);
  const outerCoverAt = useMemo(() => new Vector3(-sx / 2, COVER_T / 2, 0), [sx]);
  const innerCoverAt = useMemo(() => new Vector3(-sx / 2, -COVER_T / 2, 0), [sx]);
  const rightPageAt = useMemo(() => new Vector3(pageX, pageTop + 0.0006, cz), [pageX, pageTop, cz]);

  const insideTop = sz / 2 - 0.022;
  const insideLogoY = insideTop - insideLogoH / 2;
  const insideStackTop = insideTop - insideLogoH - 0.018;
  const insideBlocks: TextBlock[] = [
    { text: study.engagement, size: 0.0072, font: FONT.semibold, color: COLOR.forestInk, align: "center", gap: 0.007 },
    { text: study.headline, size: 0.015, font: FONT.serif, align: "center", lineHeight: 1.16, gap: 0.011 },
    { text: study.numeral, size: 0.022, font: FONT.serif, color: COLOR.forestInk, align: "center", lineHeight: 1.1, gap: 0.004 },
    { text: study.numeralLabel, size: 0.0086, color: COLOR.muted, align: "center" },
  ];
  const summaryBlocks: TextBlock[] = [
    { text: "Case study", size: 0.0062, font: FONT.semibold, color: COLOR.forestInk, gap: 0.005 },
    { text: study.outcome, size: 0.0104, lineHeight: 1.42 },
  ];
  const readLabel = `Read full ${study.client} case study`;

  const coverLogoX = sz / 2 - 0.026 - coverLogoW / 2;
  const coverLogoY = -sx / 2 + 0.024 + coverLogoH / 2;

  return (
    <>
      <mesh ref={castContactShadow} geometry={base}>
        <meshStandardMaterial color={BINDER_PAPER} emissive={BINDER_PAPER} emissiveIntensity={glow} roughness={0.5} />
      </mesh>
      <mesh ref={castContactShadow} position={[pageX, cy, cz]}>
        <boxGeometry args={[pageW, pageH, pageD]} />
        <meshStandardMaterial
          map={pages}
          emissive="#ffffff"
          emissiveMap={pages}
          emissiveIntensity={glow}
          roughness={0.85}
        />
      </mesh>
      <Face normal={X} up={Y} position={spineAt}>
        <React.Suspense fallback={null}>
          <PrintedArt src={spine} width={sz} height={sy} glow={glow} roughness={0.5} />
        </React.Suspense>
      </Face>

      <group ref={hingeRef} position={[hingeX, coverY, cz]}>
        <RoundedBox
          ref={castContactShadow}
          position={[-sx / 2, 0, 0]}
          args={[sx, COVER_T, sz]}
          radius={0.0015}
          smoothness={1}
        >
          <meshStandardMaterial color={BINDER_PAPER} emissive={BINDER_PAPER} emissiveIntensity={glow} roughness={0.5} />
        </RoundedBox>

        <Face normal={Y} up={NEG_X} position={outerCoverAt}>
          <React.Suspense fallback={null}>
            <PrintedArt src={cover} width={sz} height={sx} glow={glow} roughness={0.5} />
          </React.Suspense>
          <mesh position={[coverLogoX, coverLogoY, FACE_GAP * 2]} raycast={() => null}>
            <planeGeometry args={[coverLogoW, coverLogoH]} />
            <meshStandardMaterial
              map={logo}
              transparent
              opacity={0.78}
              depthWrite={false}
              emissive="#ffffff"
              emissiveMap={logo}
              emissiveIntensity={glow}
              roughness={0.6}
            />
          </mesh>
        </Face>

        <Face normal={NEG_Y} up={Z} position={innerCoverAt}>
          {showPrint ? (
            <>
              <mesh position={[0, insideLogoY, FACE_GAP * 1.5]} raycast={() => null}>
                <planeGeometry args={[insideLogoW, insideLogoH]} />
                <meshStandardMaterial
                  map={logo}
                  transparent
                  opacity={0.9}
                  depthWrite={false}
                  emissive="#ffffff"
                  emissiveMap={logo}
                  emissiveIntensity={glow}
                  roughness={0.6}
                />
              </mesh>
              <TextStack
                x={-sx / 2 + 0.02}
                y={insideStackTop}
                width={sx - 0.04}
                blocks={insideBlocks}
              />
            </>
          ) : null}
        </Face>
      </group>

      <Face normal={Y} up={Z} position={rightPageAt}>
        <mesh>
          <planeGeometry args={[pageW, pageD]} />
          <meshStandardMaterial color={BINDER_PAPER} emissive={BINDER_PAPER} emissiveIntensity={glow} roughness={0.85} />
        </mesh>
        {showPrint ? (
          <>
            <TextStack x={-pageW / 2 + 0.018} y={pageD / 2 - 0.022} width={pageW - 0.036} blocks={summaryBlocks} />
            <Button3D
              position={[0, -pageD / 2 + 0.03]}
              width={pageW - 0.036}
              height={0.024}
              fontSize={0.0076}
              label={readLabel}
              variant="solid"
              enabled={pageEnabled}
              onPress={() => actions.run(`case-${study.slug}`)}
            />
          </>
        ) : null}
      </Face>
    </>
  );
}
