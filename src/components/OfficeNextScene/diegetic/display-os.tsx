import React, { useEffect, useState, type JSX } from "react";
import { useCalUrl } from "@site/src/components/BookCta/landing-campaign";
import {
  ABOUT_CHAPTERS,
  MONITOR_APPS,
  getTrackStats,
  yearsBuildingSoftware,
  type MonitorAppId,
  type OfficeZoneId,
} from "@site/src/data/office";
import {
  HINT_TINT_COLOR,
  HINT_TINT_OPACITY,
  hintPulseActive,
  hintPulseLevel,
  hintTargetStrength,
  subscribeHint,
} from "./hint-pulse";
import styles from "./display-os.module.css";

/** Size of the layout drei Html maps onto DYN_screen, in CSS px. */
export const DISPLAY_PX = { width: 1280, height: 720 } as const;

type DisplayOSProps = {
  night: boolean;
  reduced: boolean;
  onRequestZone: (zone: OfficeZoneId) => void;
};

/**
 * Strength of the mint hint tint for one key, in step with the WebGL HintGlow. The live page
 * sits over the screen's 3D plane, so it needs its own DOM overlay.
 */
function useHintTint(key: string, reduced: boolean): number {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    let raf = 0;
    let last = -1;
    const read = () => {
      raf = 0;
      const now = performance.now();
      const pulse = hintPulseActive(now) ? hintPulseLevel(now, reduced) : 0;
      const strength = Math.max(pulse, hintTargetStrength(key));
      const rounded = Math.round(strength * 100) / 100;
      if (rounded !== last) {
        last = rounded;
        setLevel(rounded);
      }
      if (hintPulseActive(now) || hintTargetStrength(key) > 0) raf = requestAnimationFrame(read);
    };
    read();
    const unsubscribe = subscribeHint(() => {
      if (!raf) raf = requestAnimationFrame(read);
    });
    return () => {
      unsubscribe();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [key, reduced]);
  return level;
}

/**
 * The live display: dock apps, demo players and the Cal.com booking, ported from /office's
 * MonitorOS. It renders in drei Html's own React root, which has no Docusaurus router, so
 * internal links are plain anchors.
 */
export default function DisplayOS({ night, reduced, onRequestZone }: DisplayOSProps): JSX.Element {
  const bookHref = useCalUrl("office");
  const stats = getTrackStats(yearsBuildingSoftware(new Date()));
  const [activeApp, setActiveApp] = useState<MonitorAppId>("about");
  const [playYoutube, setPlayYoutube] = useState(false);
  const currentApp = MONITOR_APPS.find((a) => a.id === activeApp) ?? MONITOR_APPS[0];
  const tint = useHintTint("screen", reduced);

  return (
    <div className={styles.frame}>
      <div
        className={`${styles.surface} ${styles.osRoot}`}
        data-night={night ? "true" : "false"}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className={styles.osMenuBar}>
          <div className={styles.osMenuLeft}>
            <span className={styles.osBrandDot} aria-hidden="true" />
            <span>Mr. Kannah OS</span>
            <span>·</span>
            <span>{currentApp.label}</span>
          </div>
          <div className={styles.osMenuRight}>
            <button type="button" className={styles.osExitBtn} onClick={() => onRequestZone("overview")}>
              Step back
            </button>
          </div>
        </div>

        <div className={styles.osStatsBar}>
          {stats.map((st) => (
            <button
              key={st.label}
              type="button"
              className={styles.osStatCard}
              onClick={() => {
                if (st.targetZone && st.targetZone !== "apps") onRequestZone(st.targetZone);
                else setActiveApp("about");
              }}
            >
              <span className={styles.osStatVal}>{st.value}</span>
              <span className={styles.osStatLabel}>{st.label}</span>
            </button>
          ))}
        </div>

        <div className={styles.osWorkspace}>
          <nav className={styles.osDock} aria-label="Computer applications">
            {MONITOR_APPS.map((app) => (
              <button
                key={app.id}
                type="button"
                className={`${styles.osDockBtn} ${app.id === currentApp.id ? styles.osDockBtnActive : ""}`}
                aria-current={app.id === currentApp.id ? "true" : undefined}
                onClick={() => {
                  setPlayYoutube(false);
                  setActiveApp(app.id);
                }}
              >
                <span className={styles.osAppDot} aria-hidden="true" />
                <span>{app.shortLabel}</span>
              </button>
            ))}
          </nav>

          <section className={styles.osWindow} aria-label={currentApp.label}>
            <header className={styles.osWinBar}>
              <div className={styles.osTraffic} aria-hidden="true">
                <span className={styles.osDotRed} />
                <span className={styles.osDotYellow} />
                <span className={styles.osDotGreen} />
              </div>
              <span className={styles.osWinTitle}>{currentApp.label}</span>
              <span aria-hidden="true" />
            </header>

            <div className={styles.osWinBody}>
              {currentApp.id === "about" ? (
                <>
                  <div className={styles.osChapters}>
                    {ABOUT_CHAPTERS.map((ch) => (
                      <article key={ch.title} className={styles.osChapterCard}>
                        <div className={styles.osChapterWhen}>{ch.when}</div>
                        <h3 className={styles.osChapterTitle}>{ch.title}</h3>
                        <p className={styles.osChapterText}>{ch.summary}</p>
                      </article>
                    ))}
                  </div>
                  <div className={styles.osActionRow}>
                    <a href="/about" className={styles.osLinkBtn}>
                      Read full /about story →
                    </a>
                    <button type="button" className={styles.osLinkGhost} onClick={() => setActiveApp("calendar")}>
                      Book a 30-min call
                    </button>
                  </div>
                </>
              ) : currentApp.id === "calendar" ? (
                <div className={styles.osCalWrap}>
                  <iframe
                    src={`${bookHref}&embed=inline`}
                    title="Book a 30-minute call with Fadee Kannah"
                    className={styles.osCalFrame}
                  />
                  <div className={styles.osCalFoot}>
                    <span>Live scheduler inside studio desktop</span>
                    <a href={bookHref} target="_blank" rel="noopener noreferrer" className={styles.osLinkGhost}>
                      Open in new tab ↗
                    </a>
                  </div>
                </div>
              ) : currentApp.project ? (
                <div className={styles.osDemoSplit}>
                  <div className={styles.osMediaFrame}>
                    {currentApp.recording ? (
                      <video
                        key={currentApp.recording.src}
                        src={currentApp.recording.src}
                        poster={currentApp.recording.poster}
                        controls
                        playsInline
                        preload="metadata"
                        className={styles.osMediaEl}
                        aria-label={currentApp.recording.label}
                      />
                    ) : currentApp.youtubeId ? (
                      playYoutube ? (
                        <iframe
                          src={`https://www.youtube-nocookie.com/embed/${currentApp.youtubeId}?autoplay=1`}
                          title="MeetingHero.ai product demo"
                          className={styles.osMediaEl}
                          allow="autoplay; encrypted-media; picture-in-picture"
                          allowFullScreen
                        />
                      ) : (
                        <button
                          type="button"
                          className={styles.osPoster}
                          onClick={() => setPlayYoutube(true)}
                          aria-label="Play MeetingHero.ai demo"
                        >
                          <img src={currentApp.youtubePoster} alt="" className={styles.osMediaEl} />
                        </button>
                      )
                    ) : null}
                  </div>
                  <div>
                    <p className={styles.osAppDesc}>{currentApp.project.summary}</p>
                    <div className={styles.osStack}>
                      {currentApp.project.when.map((w) => (
                        <span key={w} className={styles.osTag}>
                          {w}
                        </span>
                      ))}
                      {currentApp.project.facts.slice(0, 3).map((f) => (
                        <span key={f.label} className={styles.osTag}>
                          {f.label}: {f.value}
                        </span>
                      ))}
                    </div>
                    <div className={styles.osActionRow}>
                      <a href={currentApp.project.path} className={styles.osLinkBtn}>
                        Open write-up →
                      </a>
                      <a href="/showcase" className={styles.osLinkGhost}>
                        All showcase
                      </a>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        </div>
      </div>
      <div
        className={styles.hintTint}
        data-hint-tint="screen"
        aria-hidden="true"
        style={{ backgroundColor: HINT_TINT_COLOR, opacity: tint * HINT_TINT_OPACITY }}
      />
    </div>
  );
}
