import React, { Suspense, useCallback, useEffect, useMemo, useState, type JSX } from "react";
import { Html } from "@react-three/drei";
import { Physics } from "@react-three/rapier";
import type { Object3D } from "three";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import type { OfficeZoneId } from "@site/src/data/office";
import { cardShareData } from "@site/src/lib/contact-actions";
import ActionList from "./action-list";
import { ActionRegistry } from "./actions";
import DeskCards, { DESK_CARDS, type CardMode } from "./desk-cards";
import DisplayScreen from "./display-screen";
import LanyardBadge from "./lanyard-badge";
import { useReducedMotion } from "./spring";

export type OfficeDiegeticLayerProps = {
  /** Root of the loaded office.glb; DYN_* movers are found under it by name. */
  scene: Object3D;
  zone: OfficeZoneId;
  /** True once the camera has finished moving into `zone`. */
  atRest: boolean;
  /** 0 = day, 1 = night; animated continuously. */
  nightMix: number;
  onRequestZone: (zone: OfficeZoneId) => void;
};

const ABOVE_ALL: [number, number] = [16777271, 16777271];

/** In-scene content: live display OS, cards, binders, pinned quotes and the lanyard badge. */
export default function OfficeDiegeticLayer({
  scene,
  zone,
  atRest,
  nightMix,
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

  useEffect(() => {
    (window as unknown as Record<string, unknown>).__scene = scene;
  }, [scene]);

  /** Picks a card up showing its detail face; a held card turns over. */
  const clickCard = useCallback((id: string) => {
    const card = DESK_CARDS.find((c) => c.id === id);
    if (!card) return;
    setModes((prev) => {
      const mode = prev[id] ?? "rest";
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

  return (
    <>
      <Suspense fallback={null}>
        <DisplayScreen
          scene={scene}
          live={zone === "apps" && atRest}
          nightMix={nightMix}
          onRequestZone={onRequestZone}
        />
      </Suspense>

      <Suspense fallback={null}>
        <DeskCards
          scene={scene}
          modes={modes}
          hovered={hoveredCard}
          interactive={zone === "clients"}
          reduced={reduced}
          actions={actions}
          onHover={setHoveredCard}
          onClick={clickCard}
          onMissed={putBack}
          nightMix={nightMix}
        />
      </Suspense>

      <Suspense fallback={null}>
        {/* The parallax turns the scene in the overview; a paused world keeps the badge on it. */}
        <Physics paused={zone === "overview"} timeStep={1 / 60} numSolverIterations={8}>
          <LanyardBadge
            scene={scene}
            interactive={zone === "contact"}
            running={zone !== "overview"}
            flipped={badgeFlipped}
            reduced={reduced}
            shareLabel={shareLabel}
            actions={actions}
            onFlip={flipBadge}
            nightMix={nightMix}
          />
        </Physics>
      </Suspense>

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
    </>
  );
}
