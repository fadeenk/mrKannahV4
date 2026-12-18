import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState, type JSX } from "react";
import { Html } from "@react-three/drei";
import type { Object3D } from "three";
import type { OfficeNextMode } from "@site/src/data/office-next";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import type { OfficeZoneId } from "@site/src/data/office";
import { cardShareData } from "@site/src/lib/contact-actions";
import ActionList from "./action-list";
import { ActionRegistry } from "./actions";
import BonsaiSpin from "./bonsai-spin";
import DeskCards, { DESK_CARDS, type CardMode } from "./desk-cards";
import DisplayScreen from "./display-screen";
import HintAction from "./hint-action";
import HintGlow from "./hint-glow";
import Playground from "./playground";
import Showcase from "./showcase";
import WallTime from "./wall-time";
import type { DiegeticFeatureProps } from "./zone-props";
import { useReducedMotion } from "./spring";

const LanyardStage = lazy(() => import("./lanyard-stage"));

export type OfficeDiegeticLayerProps = {
  /** Root of the loaded office.glb; DYN_* movers are found under it by name. */
  scene: Object3D;
  zone: OfficeZoneId;
  /** True once the camera has finished moving into `zone`. */
  atRest: boolean;
  /** 0 = day, 1 = night; animated continuously. */
  nightMix: number;
  mode: OfficeNextMode;
  onSetMode: (mode: OfficeNextMode) => void;
  onRequestZone: (zone: OfficeZoneId) => void;
};

const ABOVE_ALL: [number, number] = [16777271, 16777271];

/** In-scene content: live display OS, cards, binders, pinned quotes and the lanyard badge. */
export default function OfficeDiegeticLayer({
  scene,
  zone,
  atRest,
  nightMix,
  mode,
  onSetMode,
  onRequestZone,
}: OfficeDiegeticLayerProps): JSX.Element | null {
  const { siteConfig } = useDocusaurusContext();
  const reduced = useReducedMotion();
  const actions = useMemo(() => new ActionRegistry(), []);
  const share = useMemo(() => cardShareData(siteConfig.url), [siteConfig.url]);

  const [modes, setModes] = useState<Readonly<Record<string, CardMode>>>({});
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);
  const [badgeFlipped, setBadgeFlipped] = useState(false);
  const [shareLabel, setShareLabel] = useState("Share");

  // Leaving a zone puts its props back.
  useEffect(() => {
    if (zone !== "clients") {
      setModes({});
      setHoveredCard(null);
    }
    if (zone !== "contact") setBadgeFlipped(false);
  }, [zone]);

  const cardHeld = Object.values(modes).some((m) => m !== "rest");

  // Escape puts a held card or a turned badge back first. The capture listener on window runs
  // before the runtime's bubble listener, so stopping it here keeps the camera in the zone.
  useEffect(() => {
    if (!cardHeld && !badgeFlipped) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setModes({});
      setBadgeFlipped(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [cardHeld, badgeFlipped]);

  /** Picks a card up showing its detail face; a held card turns over; a binder opens or closes. */
  const clickCard = useCallback((id: string) => {
    const card = DESK_CARDS.find((c) => c.id === id);
    if (!card) return;
    setModes((prev) => {
      const mode = prev[id] ?? "rest";
      if (card.kind === "binder") return mode === "rest" ? { [id]: card.detailFace } : {};
      const next: CardMode = mode === "rest" ? card.detailFace : mode === "front" ? "back" : "front";
      return { [id]: next };
    });
  }, []);

  const toggleCard = useCallback((id: string) => {
    const card = DESK_CARDS.find((c) => c.id === id);
    if (!card) return;
    setModes((prev) => ((prev[id] ?? "rest") === "rest" ? { [id]: card.detailFace } : {}));
  }, []);

  const turnCard = useCallback((id: string) => {
    setModes((prev) => {
      const mode = prev[id];
      if (!mode || mode === "rest") return prev;
      return { [id]: mode === "front" ? "back" : "front" };
    });
  }, []);

  const putBack = useCallback((id: string) => {
    setModes((prev) => (prev[id] && prev[id] !== "rest" ? {} : prev));
  }, []);

  const flipBadge = useCallback(() => setBadgeFlipped((f) => !f), []);
  const feature: DiegeticFeatureProps = { scene, zone, atRest, nightMix, reduced, mode, onSetMode, onRequestZone };

  return (
    <>
      <Suspense fallback={null}>
        <DisplayScreen
          scene={scene}
          live={zone === "apps" && atRest}
          nightMix={nightMix}
          reduced={reduced}
          onRequestZone={onRequestZone}
        />
      </Suspense>

      <Suspense fallback={null}>
        <DeskCards
          scene={scene}
          modes={modes}
          hovered={hoveredCard}
          interactive={zone === "clients"}
          showPrint={zone === "clients"}
          reduced={reduced}
          actions={actions}
          onHover={setHoveredCard}
          onClick={clickCard}
          onMissed={putBack}
          nightMix={nightMix}
        />
      </Suspense>

      <Suspense fallback={null}>
        {/* The rig lives only at rest in a zone, where the parallax pivot is neutral; the overview shows the baked badge. */}
        <LanyardStage
          scene={scene}
          interactive={zone === "contact"}
          running={zone !== "overview"}
          live={zone !== "overview" && atRest}
          paused={zone === "overview"}
          flipped={badgeFlipped}
          reduced={reduced}
          shareLabel={shareLabel}
          actions={actions}
          onFlip={flipBadge}
          nightMix={nightMix}
        />
      </Suspense>

      <Suspense fallback={null}>
        <Playground {...feature} />
      </Suspense>
      <Suspense fallback={null}>
        <Showcase {...feature} />
      </Suspense>
      <Suspense fallback={null}>
        <WallTime {...feature} />
      </Suspense>

      <BonsaiSpin scene={scene} reduced={reduced} />
      <HintGlow scene={scene} reduced={reduced} />

      <Html calculatePosition={(_, __, size) => [0, size.height]} zIndexRange={ABOVE_ALL}>
        <ActionList
          zone={zone}
          actions={actions}
          cards={DESK_CARDS}
          modes={modes}
          onToggleCard={toggleCard}
          onTurnCard={turnCard}
          badgeFlipped={badgeFlipped}
          onFlipBadge={flipBadge}
          share={share}
          onShareLabel={setShareLabel}
        />
      </Html>
      <HintAction />
    </>
  );
}
