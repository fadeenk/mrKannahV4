import React, { useMemo, type JSX } from "react";
import { useCalUrl } from "@site/src/components/BookCta/landing-campaign";
import { BOOKING } from "@site/src/data/card-contact";
import { PanelActions, PanelLink, PanelTitle } from "../../ui/panel-kit";
import styles from "./panels.module.css";

/** Today, and the call to book. */
export default function CalendarPanel(): JSX.Element {
  const href = useCalUrl("office");
  const today = useMemo(
    () => new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }),
    [],
  );
  return (
    <>
      <PanelTitle note={today}>Wall calendar</PanelTitle>
      <PanelActions>
        <PanelLink href={href} strong>
          {BOOKING.label}
          <span className={styles.srOnly}> (opens in a new tab)</span>
        </PanelLink>
      </PanelActions>
    </>
  );
}
