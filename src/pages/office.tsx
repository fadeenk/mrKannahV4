import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type JSX,
} from "react";
import "@fontsource-variable/besley/wght.css";
import besleyLatin from "@fontsource-variable/besley/files/besley-latin-wght-normal.woff2";
import Head from "@docusaurus/Head";
import Link from "@docusaurus/Link";
import Layout from "@theme/Layout";
import { useCalUrl } from "@site/src/components/BookCta/landing-campaign";
import NoIndex from "@site/src/components/NoIndex";
import OfficePlainView from "@site/src/components/OfficePlainView";
import OfficeScene, {
  type OfficeSceneHandle,
} from "@site/src/components/OfficeScene";
import {
  OFFICE_ZONES,
  TIME_MODE_LABELS,
  nextTimeMode,
  timeModeFromHour,
  yearsBuildingSoftware,
  type OfficeZoneId,
  type TimeMode,
} from "@site/src/data/office";
import styles from "./office.module.css";

/** Deterministic SSR default; updated to visitor's local clock on mount. */
const SSR_YEARS = 18;

type SubPill = { id: string; label: string };

const CLIENTS_SUB_PILLS: readonly SubPill[] = [
  { id: "portico", label: "Portico folder" },
  { id: "agi", label: "AGI folder" },
  { id: "assessment", label: "Assessment card" },
  { id: "project", label: "Fixed-Scope card" },
  { id: "retainer", label: "Partner card" },
  { id: "quote-0", label: "Luke Sophinos" },
  { id: "quote-1", label: "Anthony Bull" },
  { id: "quote-2", label: "Cathy Pucher" },
];

const SHOWCASE_SUB_PILLS: readonly SubPill[] = [
  { id: "0", label: "US Patent '496" },
  { id: "1", label: "US Patent '542" },
  { id: "2", label: "TechAlley" },
  { id: "3", label: "TechCrunch" },
  { id: "4", label: "Cool Companies" },
];

const PLAYGROUND_SUB_PILLS: readonly SubPill[] = [
  { id: "soccer", label: "Soccer ball" },
  { id: "dj", label: "DJ deck" },
  { id: "arduino", label: "Arduino / Pi" },
  { id: "dragonball", label: "4-Star Ball" },
  { id: "betrayal", label: "Betrayal" },
];

export default function OfficePage(): JSX.Element {
  const bookHref = useCalUrl("office");
  const sceneRef = useRef<OfficeSceneHandle>(null);

  const [mounted, setMounted] = useState(false);
  const [years, setYears] = useState(SSR_YEARS);
  const [timeMode, setTimeMode] = useState<TimeMode>("day");
  const [plainView, setPlainView] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const [activeZone, setActiveZone] = useState<OfficeZoneId>("overview");
  const [selectedSub, setSelectedSub] = useState<string | undefined>(undefined);
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
    const now = new Date();
    setYears(yearsBuildingSoftware(now));
    setTimeMode(timeModeFromHour(now.getHours()));

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const plainRequested = new URLSearchParams(window.location.search).get("view") === "plain";
    if (reducedMotion || plainRequested) {
      setPlainView(true);
    }
  }, []);

  const handleSelectZone = useCallback((zone: OfficeZoneId, sub?: string) => {
    setCalendarOpen(false);
    setActiveZone(zone);
    setSelectedSub(sub);
  }, []);

  const handleCycleTime = useCallback(() => {
    setTimeMode((prev) => nextTimeMode(prev));
  }, []);

  const handleOpenCalendar = useCallback(() => {
    setCalendarOpen(true);
  }, []);

  const handleCloseCalendar = useCallback(() => {
    setCalendarOpen(false);
  }, []);

  const handleWebGlError = useCallback(() => {
    setWebglUnavailable(true);
    setPlainView(true);
  }, []);

  const handleSubPillClick = (id: string) => {
    if (selectedSub === id) {
      setSelectedSub(undefined);
      return;
    }
    setSelectedSub(id);
    if (activeZone === "playground") {
      if (id === "soccer") sceneRef.current?.kickBall();
      if (id === "dragonball") sceneRef.current?.pulseDragonBall();
      if (id === "betrayal") sceneRef.current?.rollHauntDie();
    }
  };

  const activeSubPills = calendarOpen
    ? null
    : activeZone === "clients"
      ? CLIENTS_SUB_PILLS
      : activeZone === "showcase"
        ? SHOWCASE_SUB_PILLS
        : activeZone === "playground"
          ? PLAYGROUND_SUB_PILLS
          : null;

  return (
    <Layout
      title="Studio Office · Fadee Kannah"
      description="Explore Fadee Kannah’s interactive 3D studio office: client case studies, shipped apps, US patents, digital card, and playground."
      noFooter
    >
      <NoIndex />
      <Head>
        <link
          rel="preload"
          as="font"
          type="font/woff2"
          href={besleyLatin}
          crossOrigin="anonymous"
        />
      </Head>

      <main
        className={styles.root}
        data-mode={plainView ? "plain" : timeMode}
      >
        {/* Top Floating Overlay Chrome (Option B pills + Option C Book a call) */}
        <header className={styles.topChrome}>
          <div className={styles.topLeft}>
            <Link to="/" className={styles.brandPill}>
              <span className={styles.brandDot} aria-hidden="true" />
              <span>Mr. Kannah</span>
            </Link>
            {!plainView ? (
              <button
                type="button"
                className={styles.timePill}
                onClick={handleCycleTime}
                title="Click to shift time of day (or click the corner LED bar / wall clock)"
              >
                <span className={styles.timeIndicator} aria-hidden="true" />
                <span>{TIME_MODE_LABELS[timeMode]}</span>
              </button>
            ) : null}
          </div>

          <div className={styles.topRight}>
            <button
              type="button"
              className={styles.pillBtn}
              onClick={() => setPlainView((v) => !v)}
            >
              {plainView ? "3D view" : "Plain view"}
            </button>
            <a
              href={bookHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.pillBtn} ${styles.pillSolid}`}
            >
              Book a call
            </a>
          </div>
        </header>

        {plainView ? (
          <OfficePlainView
            years={years}
            webglUnavailable={webglUnavailable}
            onSwitchTo3d={() => setPlainView(false)}
          />
        ) : (
          <div className={styles.viewport}>
            {mounted ? (
              <OfficeScene
                ref={sceneRef}
                activeZone={activeZone}
                selectedSub={selectedSub}
                calendarOpen={calendarOpen}
                timeMode={timeMode}
                years={years}
                onSelectZone={handleSelectZone}
                onSubChange={setSelectedSub}
                onCycleTime={handleCycleTime}
                onOpenCalendar={handleOpenCalendar}
                onCloseCalendar={handleCloseCalendar}
                onWebGlError={handleWebGlError}
              />
            ) : null}

            {/* Bottom Floating Zone Switcher (+ slim in-zone 3D object picker) */}
            <nav className={styles.zoneNav} aria-label="Studio zones">
              {activeSubPills ? (
                <div className={styles.subTrack} role="group" aria-label="Objects in this zone">
                  {activeSubPills.map((pill) => {
                    const isPicked = selectedSub === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        className={`${styles.subBtn} ${
                          isPicked ? styles.subBtnActive : ""
                        }`}
                        onClick={() => handleSubPillClick(pill.id)}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <div className={styles.zoneTrack}>
                {OFFICE_ZONES.map((zone) => {
                  const isActive = !calendarOpen && activeZone === zone.id;
                  return (
                    <button
                      key={zone.id}
                      type="button"
                      className={`${styles.zoneBtn} ${
                        isActive ? styles.zoneBtnActive : ""
                      }`}
                      aria-current={isActive ? "true" : undefined}
                      onClick={() => handleSelectZone(zone.id)}
                    >
                      {zone.label}
                    </button>
                  );
                })}
              </div>
            </nav>
          </div>
        )}
      </main>
    </Layout>
  );
}
