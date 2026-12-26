import React, { useEffect, useId, useRef, type JSX } from "react";
import { PanelButton, PanelFoot, PanelText, PanelTitle } from "../../ui/panel-kit";
import useTouch from "../../ui/use-touch";
import { SKINS, type Giver, type Sign } from "../../scene/skins/list.ts";
import { HOW, OPENS, unlocked } from "../../scene/skins/unlock.ts";
import { useCell } from "../play/cell";
import type { PanelProps } from "../types";
import { PAINTS } from "./landing-paint.ts";
import { BOOST_SECONDS } from "./landing-plan.ts";
import { padAnswer, wornCoat } from "./landing-state";
import styles from "./landing-panel.module.css";

/** Keys that work from anywhere in this panel, and those that a radio button has no use for. */
const ALWAYS = new Set(["KeyR", "KeyF"]);
const FROM_RADIO = new Set(["KeyE", "KeyW", "KeyA", "KeyS", "KeyD", "KeyC", "ShiftLeft", "ShiftRight", "KeyM", "KeyN"]);

const LEGENDS: Record<Giver, string> = { goals: "The goal scorer’s skin", dragon: "The dragon’s skins" };

/** The drone from above in the dark, with a lock on it. */
function LockedShape(): JSX.Element {
  return (
    <svg className={styles.shape} viewBox="0 0 40 40" aria-hidden="true">
      <path d="M11 3a8 8 0 0 1 7.7 6h2.6a8 8 0 1 1 9.2 9.9v2.2A8 8 0 1 1 21.3 31h-2.6a8 8 0 1 1-9.2-9.9v-2.2A8 8 0 0 1 11 3Z" />
      <path className={styles.lock} d="M16.6 19v-2.6a3.4 3.4 0 0 1 6.8 0V19M14.9 19h10.2v7.4H14.9Z" />
    </svg>
  );
}

function SkinSign({ ground, marks }: Sign): JSX.Element {
  return (
    <svg viewBox="0 0 28 28">
      <circle cx="14" cy="14" r="14" fill={ground} />
      {marks.map(([path, color, line]) => (
        <path key={path} d={path} fill={line ? "none" : color} stroke={line ? color : "none"} strokeWidth={line} />
      ))}
    </svg>
  );
}

type GroupProps = { by: Giver; name: string; worn: string; act: PanelProps["act"] };

/** The skins that one thing opens, and the line that says what it is, or why the drone does not wear the last one asked for. */
function Skins({ by, name, worn, act }: GroupProps): JSX.Element {
  const open = useCell(unlocked[by]);
  const answer = useCell(padAnswer);
  const group = useRef<HTMLFieldSetElement>(null);
  const skins = SKINS.filter((skin) => skin.by === by);
  const own = skins.some(({ id }) => id === answer?.coat) ? answer : null;

  // An answer is old when the panel closes, and when the skins open.
  useEffect(() => () => padAnswer.write(null), [open]);
  // The answer can be longer than the line before, and moves the skin that it is about.
  useEffect(() => {
    if (own) group.current?.querySelector(`input[value="${own.coat}"]`)?.scrollIntoView({ block: "nearest" });
  }, [own]);

  return (
    <fieldset ref={group} className={styles.paints}>
      <legend>{LEGENDS[by]}</legend>
      <p className={styles.answer} role="status">
        {own ? <strong key={own.at}>{own.words}</strong> : open ? null : HOW[by]}
      </p>
      <div className={styles.tiles}>
        {/* A locked one takes the focus and a press as well, to say what opens it. */}
        {skins.map((skin) => (
          <label key={skin.id} className={styles.paint} data-locked={!open}>
            <input
              type="radio"
              name={name}
              value={skin.id}
              checked={skin.id === worn}
              aria-disabled={open ? undefined : true}
              onChange={() => act(`paint:${skin.id}`)}
            />
            {open ? (
              <span className={styles.chip} data-sign aria-hidden="true">
                <SkinSign {...skin.sign} />
              </span>
            ) : (
              <LockedShape />
            )}
            <span>
              {skin.name}
              {open ? null : (
                <>
                  <span className={styles.spoken}>Locked.</span>
                  <small>{OPENS[by]}</small>
                </>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The drone stands on the pad: its coat, and the way off again. */
export default function LandingPanel({ act, onClose }: PanelProps): JSX.Element {
  const worn = useCell(wornCoat);
  const touch = useTouch();
  const name = useId();
  const form = useRef<HTMLFieldSetElement>(null);

  // The page keeps these keys from the world while the focus is in a panel, as in a text field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!e.isTrusted || e.ctrlKey || e.metaKey || e.altKey || !(e.target instanceof Element)) return;
      if (!form.current?.closest('[role="dialog"]')?.contains(e.target)) return;
      if (!ALWAYS.has(e.code) && !(FROM_RADIO.has(e.code) && e.target.matches('input[type="radio"]'))) return;
      const { code, key, shiftKey, repeat } = e;
      window.dispatchEvent(new KeyboardEvent("keydown", { code, key, shiftKey, repeat }));
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, []);

  return (
    <>
      <PanelTitle>Landing pad</PanelTitle>
      <fieldset ref={form} className={styles.paints}>
        <legend>Pick a colour for your drone</legend>
        <div className={styles.tiles}>
          {PAINTS.map((paint) => (
            <label key={paint.id} className={styles.paint}>
              <input
                type="radio"
                name={name}
                value={paint.id}
                checked={paint.id === worn}
                onChange={() => act(`paint:${paint.id}`)}
              />
              <span className={styles.chip} style={{ background: paint.chip }} aria-hidden="true" />
              {paint.name}
            </label>
          ))}
        </div>
      </fieldset>
      <Skins by="goals" name={name} worn={worn} act={act} />
      <Skins by="dragon" name={name} worn={worn} act={act} />
      <PanelText>
        The ring charges the drone. For {BOOST_SECONDS} seconds after take-off, the boost
        {touch ? " button" : " (Shift)"} is faster and quicker.
      </PanelText>
      <PanelFoot>
        <PanelButton strong onClick={onClose}>
          Take off
        </PanelButton>
      </PanelFoot>
    </>
  );
}
