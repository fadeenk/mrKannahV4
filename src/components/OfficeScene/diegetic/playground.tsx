import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type JSX,
} from "react";
import PlaygroundBall from "./playground-ball";
import PlaygroundBetrayal from "./playground-betrayal";
import PlaygroundBoardGames from "./playground-boardgames";
import PlaygroundDeck from "./playground-deck";
import { HAUNTS, ROLL_SECONDS } from "./playground-die";
import PlaygroundDragonBall from "./playground-dragonball";
import PlaygroundPanels, { PlaygroundKeys } from "./playground-panels";
import PlaygroundPi from "./playground-pi";
import type { HauntRoll, PlaygroundActions } from "./playground-shared";
import type { DiegeticFeatureProps } from "./zone-props";

/** The Playground props: ball, Dragon Ball, DJ deck, board games, Raspberry Pi and the haunt die. */
export default function Playground({
  scene,
  zone,
  nightMix,
  reduced,
}: DiegeticFeatureProps): JSX.Element {
  const [djOpen, setDjOpen] = useState(false);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [arduinoOpen, setArduinoOpen] = useState(false);
  const [haunt, setHaunt] = useState<HauntRoll | null>(null);
  const actions = useRef<PlaygroundActions>({ kick: null, powerUp: null });
  const landTimer = useRef<number | null>(null);
  const nonce = useRef(0);
  const lastHaunt = useRef<number | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const inPlayground = zone === "playground";
  const anyOpen = djOpen || gamesOpen || arduinoOpen;

  const clearLandTimer = useCallback(() => {
    if (landTimer.current === null) return;
    window.clearTimeout(landTimer.current);
    landTimer.current = null;
  }, []);

  /** A keyboard use of the hidden DOM controls gets focus back when the panel closes. */
  const rememberTrigger = useCallback(() => {
    const active = document.activeElement;
    returnFocus.current =
      active instanceof HTMLElement && active.closest("[data-playground-keys]") ? active : null;
  }, []);

  const openDj = useCallback(() => {
    if (zone !== "playground") return;
    if (!anyOpen) rememberTrigger();
    clearLandTimer();
    setHaunt(null);
    setGamesOpen(false);
    setArduinoOpen(false);
    setDjOpen(true);
  }, [zone, anyOpen, rememberTrigger, clearLandTimer]);

  const openArduino = useCallback(() => {
    if (zone !== "playground") return;
    if (!anyOpen) rememberTrigger();
    clearLandTimer();
    setHaunt(null);
    setDjOpen(false);
    setGamesOpen(false);
    setArduinoOpen(true);
  }, [zone, anyOpen, rememberTrigger, clearLandTimer]);

  // Any board-game box, the die, "Roll again" and the hidden DOM button all open the board games
  // panel and roll a haunt.
  const rollHaunt = useCallback(() => {
    if (zone !== "playground") return;
    if (!anyOpen) rememberTrigger();
    setDjOpen(false);
    setArduinoOpen(false);
    setGamesOpen(true);
    const value = 1 + Math.floor(Math.random() * 6);
    // A roll never repeats the last haunt, even after the panel was closed.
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
  }, [zone, anyOpen, reduced, rememberTrigger, clearLandTimer]);

  const dismiss = useCallback(() => {
    clearLandTimer();
    setDjOpen(false);
    setGamesOpen(false);
    setArduinoOpen(false);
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
    setGamesOpen(false);
    setArduinoOpen(false);
    setHaunt(null);
    returnFocus.current = null;
  }, [inPlayground, clearLandTimer]);

  useEffect(() => () => clearLandTimer(), [clearLandTimer]);

  // Escape closes an open panel before the runtime's listener can step back to the overview.
  useEffect(() => {
    if (!anyOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      dismiss();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [anyOpen, dismiss]);

  const night = nightMix >= 0.5;

  return (
    <>
      <PlaygroundBall scene={scene} reduced={reduced} actions={actions} />
      <PlaygroundDeck
        scene={scene}
        interactive={inPlayground}
        open={djOpen}
        onOpen={openDj}
      />
      <PlaygroundDragonBall
        scene={scene}
        interactive={inPlayground}
        reduced={reduced}
        nightMix={nightMix}
        actions={actions}
      />
      <PlaygroundBetrayal
        scene={scene}
        interactive={inPlayground}
        reduced={reduced}
        roll={haunt}
        onOpenGames={rollHaunt}
      />
      <PlaygroundBoardGames
        scene={scene}
        interactive={inPlayground}
        onOpenGames={rollHaunt}
      />
      <PlaygroundPi
        scene={scene}
        interactive={inPlayground}
        onOpenArduino={openArduino}
      />
      <PlaygroundPanels
        djOpen={djOpen}
        gamesOpen={gamesOpen}
        arduinoOpen={arduinoOpen}
        haunt={haunt}
        night={night}
        onClose={dismiss}
        onRollAgain={rollHaunt}
      />
      <PlaygroundKeys
        zone={zone}
        night={night}
        djOpen={djOpen}
        gamesOpen={gamesOpen}
        arduinoOpen={arduinoOpen}
        onKick={() => actions.current.kick?.()}
        onPowerUp={() => actions.current.powerUp?.()}
        onOpenDj={openDj}
        onOpenGames={rollHaunt}
        onOpenArduino={openArduino}
      />
    </>
  );
}
