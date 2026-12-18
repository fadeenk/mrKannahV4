import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type JSX,
} from "react";
import PlaygroundBall from "./playground-ball";
import PlaygroundBetrayal from "./playground-betrayal";
import PlaygroundDeck from "./playground-deck";
import { HAUNTS, ROLL_SECONDS } from "./playground-die";
import PlaygroundDragonBall from "./playground-dragonball";
import PlaygroundPanels, { PlaygroundKeys } from "./playground-panels";
import type { HauntRoll, PlaygroundActions } from "./playground-shared";
import type { DiegeticFeatureProps } from "./zone-props";

/** The Playground props: ball, Dragon Ball, DJ deck, Betrayal and its die. */
export default function Playground({
  scene,
  zone,
  nightMix,
  reduced,
}: DiegeticFeatureProps): JSX.Element {
  const [djOpen, setDjOpen] = useState(false);
  const [haunt, setHaunt] = useState<HauntRoll | null>(null);
  const actions = useRef<PlaygroundActions>({ kick: null, powerUp: null });
  const landTimer = useRef<number | null>(null);
  const nonce = useRef(0);
  const lastHaunt = useRef<number | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const inPlayground = zone === "playground";

  const clearLandTimer = useCallback(() => {
    if (landTimer.current === null) return;
    window.clearTimeout(landTimer.current);
    landTimer.current = null;
  }, []);

  /** A keyboard use of the hidden DOM controls gets focus back when the card closes. */
  const rememberTrigger = useCallback(() => {
    const active = document.activeElement;
    returnFocus.current =
      active instanceof HTMLElement && active.closest("[data-playground-keys]") ? active : null;
  }, []);

  const openDj = useCallback(() => {
    if (zone !== "playground") return;
    if (!djOpen && !haunt) rememberTrigger();
    clearLandTimer();
    setHaunt(null);
    setDjOpen(true);
  }, [zone, djOpen, haunt, rememberTrigger, clearLandTimer]);

  const rollHaunt = useCallback(() => {
    if (zone !== "playground") return;
    if (!djOpen && !haunt) rememberTrigger();
    setDjOpen(false);
    const value = 1 + Math.floor(Math.random() * 6);
    // A roll never repeats the last haunt, even after the card was closed.
    const previous = lastHaunt.current;
    let hauntIndex = Math.floor(Math.random() * (previous === null ? HAUNTS.length : HAUNTS.length - 1));
    if (previous !== null && hauntIndex >= previous) hauntIndex += 1;
    lastHaunt.current = hauntIndex;
    const id = ++nonce.current;
    clearLandTimer();
    setHaunt({ value, haunt: hauntIndex, nonce: id, landed: reduced });
    if (!reduced) {
      landTimer.current = window.setTimeout(() => {
        landTimer.current = null;
        setHaunt((h) => (h && h.nonce === id ? { ...h, landed: true } : h));
      }, ROLL_SECONDS * 1000);
    }
  }, [zone, djOpen, haunt, reduced, rememberTrigger, clearLandTimer]);

  const dismiss = useCallback(() => {
    clearLandTimer();
    setDjOpen(false);
    setHaunt(null);
    const target = returnFocus.current;
    returnFocus.current = null;
    if (target?.isConnected) target.focus({ preventScroll: true });
  }, [clearLandTimer]);

  // Leaving the zone puts the panels away; the ball keeps rolling.
  useEffect(() => {
    if (inPlayground) return;
    clearLandTimer();
    setDjOpen(false);
    setHaunt(null);
    returnFocus.current = null;
  }, [inPlayground, clearLandTimer]);

  useEffect(() => () => clearLandTimer(), [clearLandTimer]);

  // Escape closes an open card before the runtime's listener can step back to the overview.
  const panelOpen = djOpen || haunt !== null;
  useEffect(() => {
    if (!panelOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      dismiss();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [panelOpen, dismiss]);

  const night = nightMix >= 0.5;

  return (
    <>
      <PlaygroundBall scene={scene} reduced={reduced} actions={actions} />
      <PlaygroundDeck
        scene={scene}
        interactive={inPlayground}
        open={djOpen}
        reduced={reduced}
        onOpen={openDj}
      />
      <PlaygroundDragonBall
        scene={scene}
        interactive={inPlayground}
        reduced={reduced}
        actions={actions}
      />
      <PlaygroundBetrayal
        scene={scene}
        interactive={inPlayground}
        reduced={reduced}
        roll={haunt}
        onRoll={rollHaunt}
      />
      <PlaygroundPanels
        djOpen={djOpen}
        haunt={haunt}
        night={night}
        onClose={dismiss}
        onRollAgain={rollHaunt}
      />
      <PlaygroundKeys
        zone={zone}
        night={night}
        djOpen={djOpen}
        hauntOpen={haunt !== null}
        onKick={() => actions.current.kick?.()}
        onPowerUp={() => actions.current.powerUp?.()}
        onOpenDj={openDj}
        onRoll={rollHaunt}
      />
    </>
  );
}
