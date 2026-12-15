import React, { useState, type JSX } from "react";
import Link from "@docusaurus/Link";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import { faGlobe } from "@fortawesome/free-solid-svg-icons";
import { useCalUrl } from "@site/src/components/BookCta/landing-campaign";
import {
  ArrowLeft,
  Calendar,
  Mail,
  Phone,
  QrCode,
  UserPlus,
} from "@site/src/components/Icons";
import ShareButton from "@site/src/components/ShareButton";
import {
  BOOKING,
  CARD_NAME,
  CARD_ROLE,
  EMAIL,
  PERSONAL_PROFILES,
  PHONE,
  VCARD_HREF,
  WEBSITE,
  WORK_PROFILES,
  type Profile,
} from "@site/src/data/card-contact";
import {
  ABOUT_CHAPTERS,
  MONITOR_APPS,
  OFFICE_CASE_STUDIES,
  OFFICE_ENGAGEMENTS,
  PINNED_TESTIMONIALS,
  PLAYGROUND_ITEMS,
  PORTICO_SHOTS,
  WALL_RECOGNITION,
  getTrackStats,
  type MonitorAppId,
  type OfficeZoneId,
  type PlaygroundItemId,
  type TimeMode,
} from "@site/src/data/office";
import styles from "./styles.module.css";

function BrandMark({ icon }: { icon: Profile["icon"] }): JSX.Element {
  const [width, height, , , path] = icon.icon;
  const paths = Array.isArray(path) ? path : [path];
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="1em"
      height="1em"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const HAUNT_OMENS = [
  "Roll 1 · The floorboards creak — the Haunt begins!",
  "Roll 2 · A cold breeze sweeps through the Conservatory.",
  "Roll 3 · You found the Mystic Elevator — safe for now.",
  "Roll 4 · Omen card drawn: The Crystal Ball flickers.",
  "Roll 5 · Safe passage — explore another room tile.",
  "Roll 6 · Natural 6! The house stays quiet this turn.",
] as const;

export type ClientsItemId =
  | "portico"
  | "agi"
  | "assessment"
  | "project"
  | "retainer"
  | "quote-0"
  | "quote-1"
  | "quote-2";

/* ============================================================================
   1) MONITOR OS — RENDERED FLUSH INSIDE THE 3D iMAC BEZEL
============================================================================ */
type MonitorOSProps = {
  timeMode: TimeMode;
  years: number;
  activeApp: MonitorAppId;
  onSelectApp: (app: MonitorAppId) => void;
  onSelectZone: (zone: OfficeZoneId, sub?: string) => void;
  onClose: () => void;
};

export function MonitorOS({
  timeMode,
  years,
  activeApp,
  onSelectApp,
  onSelectZone,
  onClose,
}: MonitorOSProps): JSX.Element {
  const bookHref = useCalUrl("office");
  const stats = getTrackStats(years);
  const [playYoutube, setPlayYoutube] = useState(false);

  const currentApp =
    MONITOR_APPS.find((a) => a.id === activeApp) ?? MONITOR_APPS[0];
  const isNight = timeMode === "night";

  return (
    <div
      className={`${styles.surface} ${styles.osRoot}`}
      data-night={isNight ? "true" : "false"}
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
          <button
            type="button"
            className={styles.osExitBtn}
            onClick={onClose}
          >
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
              if (st.targetZone && st.targetZone !== "apps") {
                onSelectZone(st.targetZone);
              } else {
                onSelectApp("about");
              }
            }}
          >
            <span className={styles.osStatVal}>{st.value}</span>
            <span className={styles.osStatLabel}>{st.label}</span>
          </button>
        ))}
      </div>

      <div className={styles.osWorkspace}>
        <nav className={styles.osDock} aria-label="Computer applications">
          {MONITOR_APPS.map((app) => {
            const isActive = app.id === currentApp.id;
            return (
              <button
                key={app.id}
                type="button"
                className={`${styles.osDockBtn} ${
                  isActive ? styles.osDockBtnActive : ""
                }`}
                onClick={() => {
                  setPlayYoutube(false);
                  onSelectApp(app.id);
                }}
              >
                <span className={styles.osAppDot} aria-hidden="true" />
                <span>{app.shortLabel}</span>
              </button>
            );
          })}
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
                  <Link to="/about" className={styles.osLinkBtn}>
                    Read full /about story →
                  </Link>
                  <button
                    type="button"
                    className={styles.osLinkGhost}
                    onClick={() => onSelectApp("calendar")}
                  >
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
                  loading="lazy"
                />
                <div className={styles.osCalFoot}>
                  <span>Live scheduler inside studio desktop</span>
                  <a
                    href={bookHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.osLinkGhost}
                  >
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
                        onClick={() => setPlayYoutube(true)}
                        style={{
                          position: "relative",
                          width: "100%",
                          height: "100%",
                          padding: 0,
                          border: 0,
                          cursor: "pointer",
                          background: "#0d1316",
                        }}
                        aria-label="Play MeetingHero.ai demo"
                      >
                        <img
                          src={currentApp.youtubePoster}
                          alt="MeetingHero.ai demo preview"
                          className={styles.osMediaEl}
                        />
                      </button>
                    )
                  ) : null}
                </div>

                <div>
                  <p className={styles.osAppDesc}>
                    {currentApp.project.summary}
                  </p>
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
                    <Link
                      to={currentApp.project.path}
                      className={styles.osLinkBtn}
                    >
                      Open write-up →
                    </Link>
                    <Link to="/showcase" className={styles.osLinkGhost}>
                      All showcase
                    </Link>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ============================================================================
   2) 3D HANGING LANYARD BADGE (EXACT /card LAYOUT, REAL 3D FLIP)
============================================================================ */
type LanyardBadge3DProps = {
  onClose: () => void;
};

export function LanyardBadge3D({ onClose }: LanyardBadge3DProps): JSX.Element {
  const { siteConfig } = useDocusaurusContext();
  const bookHref = useCalUrl("office");
  const [flipped, setFlipped] = useState(false);

  const cardUrl = `${siteConfig.url.replace(/\/$/, "")}/card`;

  return (
    <div
      className={`${styles.surface} ${styles.lanyardScene}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        className={`${styles.lanyardCard} ${
          flipped ? styles.lanyardCardFlipped : ""
        }`}
      >
        {/* FRONT FACE — exact /card layout */}
        <div className={styles.lanyardFace} aria-hidden={flipped}>
          <div className={styles.lanyardSlot} aria-hidden="true" />
          <button
            type="button"
            className={styles.lanyardClose}
            onClick={onClose}
            aria-label="Step back from lanyard"
          >
            ×
          </button>

          <img
            src="/img/fadee-card-480.webp"
            alt={CARD_NAME}
            className={styles.lanyardPhoto}
          />
          <h2 className={styles.lanyardName}>{CARD_NAME}</h2>
          <p className={styles.lanyardRole}>{CARD_ROLE}</p>
          <p className={styles.lanyardTagline}>
            I ship the work that keeps slipping.
          </p>

          <div className={styles.lanyardRows}>
            <a href={PHONE.href} className={styles.lanyardRow}>
              <span className={styles.lanyardRowIcon}>
                <Phone />
              </span>
              <span className={styles.lanyardRowMeta}>
                <span className={styles.lanyardRowLabel}>Phone</span>
                <span className={styles.lanyardRowValue}>{PHONE.display}</span>
              </span>
            </a>
            <a href={EMAIL.href} className={styles.lanyardRow}>
              <span className={styles.lanyardRowIcon}>
                <Mail />
              </span>
              <span className={styles.lanyardRowMeta}>
                <span className={styles.lanyardRowLabel}>Email</span>
                <span className={styles.lanyardRowValue}>{EMAIL.display}</span>
              </span>
            </a>
          </div>

          <a
            href={VCARD_HREF}
            download="Fadee-Kannah.vcf"
            className={styles.lanyardBtnSolid}
          >
            <UserPlus />
            <span>Save contact</span>
          </a>

          <a
            href={bookHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.lanyardBtnOutline}
          >
            <Calendar />
            <span>{BOOKING.label}</span>
          </a>

          <div className={styles.lanyardSplit}>
            <ShareButton
              url={cardUrl}
              title={`${CARD_NAME} — ${CARD_ROLE}`}
              className={styles.lanyardMiniBtn}
            />
            <button
              type="button"
              className={styles.lanyardMiniBtn}
              onClick={() => setFlipped(true)}
            >
              <QrCode />
              <span>QR code</span>
            </button>
          </div>

          <div className={styles.lanyardSocialBar}>
            <div className={styles.lanyardSocialGroup}>
              {WORK_PROFILES.map((p) => (
                <a
                  key={p.label}
                  href={p.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={p.label}
                  className={styles.lanyardTile}
                >
                  <BrandMark icon={p.icon} />
                </a>
              ))}
              <Link
                to={WEBSITE.href}
                aria-label={WEBSITE.display}
                className={styles.lanyardTile}
              >
                <BrandMark icon={faGlobe} />
              </Link>
            </div>

            <div className={styles.lanyardSocialGroup}>
              {PERSONAL_PROFILES.map((p) => (
                <a
                  key={p.label}
                  href={p.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={p.label}
                  className={styles.lanyardPersonal}
                >
                  <BrandMark icon={p.icon} />
                </a>
              ))}
            </div>
          </div>

          <Link to="/card" className={styles.lanyardFootLink}>
            Open full /card page →
          </Link>
        </div>

        {/* BACK FACE — real 3D physical QR side */}
        <div
          className={`${styles.lanyardFace} ${styles.lanyardBack}`}
          aria-hidden={!flipped}
        >
          <div className={styles.lanyardSlot} aria-hidden="true" />
          <div className={styles.lanyardQrBox}>
            <img
              src="/img/qr.jpg"
              alt="QR code for mrkannah.com/card"
              className={styles.lanyardQrImg}
            />
          </div>
          <p className={styles.lanyardQrCaption}>
            Scan to open mrkannah.com/card
          </p>
          <button
            type="button"
            className={styles.lanyardBtnOutline}
            style={{ width: "auto", padding: "0 18px" }}
            onClick={() => setFlipped(false)}
          >
            <ArrowLeft />
            <span>Flip badge back</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   3) CLIENTS 3D OBJECTS — REAL LIFTED DOSSIERS, ENGAGEMENT CARDS & QUOTES
============================================================================ */
type ClientsObject3DProps = {
  item: ClientsItemId;
  onSelectItem: (item: ClientsItemId) => void;
  onPutBack: () => void;
};

export function ClientsObject3D({
  item,
  onSelectItem,
  onPutBack,
}: ClientsObject3DProps): JSX.Element | null {
  const bookHref = useCalUrl("office");

  // Case-study folders (Portico & AGI — verbatim approved wording)
  if (item === "portico" || item === "agi") {
    const slug =
      item === "portico"
        ? "portico-embedded-retainer"
        : "american-growth-insurance";
    const study = OFFICE_CASE_STUDIES.find((c) => c.slug === slug);
    if (!study) return null;

    return (
      <article
        className={`${styles.surface} ${styles.tactileCard} ${styles.tactileDossier}`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className={styles.cardTab}>{study.client} Dossier</span>
        <button
          type="button"
          className={styles.cardCloseBtn}
          onClick={onPutBack}
        >
          Put back
        </button>

        <div className={styles.cardEyebrow}>{study.engagement}</div>
        <h3 className={styles.cardTitle}>
          {study.numeral} — {study.numeralLabel}
        </h3>
        <p className={styles.cardCopy}>{study.outcome}</p>

        {study.slug === "portico-embedded-retainer" ? (
          <div className={styles.dossierShots}>
            {PORTICO_SHOTS.map((shot) => (
              <img
                key={shot.src}
                src={shot.src}
                alt={shot.alt}
                className={styles.dossierShot}
                loading="lazy"
              />
            ))}
          </div>
        ) : null}

        <div className={styles.osActionRow}>
          <Link to={study.path} className={styles.osLinkBtn}>
            Read full {study.client} case study →
          </Link>
          <button
            type="button"
            className={styles.osLinkGhost}
            onClick={() =>
              onSelectItem(item === "portico" ? "agi" : "portico")
            }
          >
            {item === "portico" ? "Open AGI folder" : "Open Portico folder"}
          </button>
        </div>
      </article>
    );
  }

  // Engagement cards lifted out of the slotted oak stand
  if (item === "assessment" || item === "project" || item === "retainer") {
    const offer = OFFICE_ENGAGEMENTS.find((e) => e.id === item);
    if (!offer) return null;

    return (
      <article
        className={`${styles.surface} ${styles.tactileCard}`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {offer.highlight ? (
          <span className={styles.cardTab}>Start here</span>
        ) : null}
        <button
          type="button"
          className={styles.cardCloseBtn}
          onClick={onPutBack}
        >
          Return to stand
        </button>

        <div className={styles.cardEyebrow}>Ways to Work</div>
        <h3 className={styles.cardTitle}>{offer.title}</h3>
        <p className={styles.cardMeta}>{offer.meta}</p>
        <p className={styles.cardCopy}>{offer.blurb}</p>

        <div className={styles.cardKv}>
          <div>
            <strong>You get:</strong> {offer.get}
          </div>
          <div>
            <strong>You need:</strong> {offer.need}
          </div>
          <div>
            <strong>{offer.extraLabel}:</strong> {offer.extra}
          </div>
        </div>

        {offer.proof ? (
          <p className={styles.cardCopy} style={{ fontSize: "12px" }}>
            Proof:{" "}
            <Link to={offer.proof.href}>{offer.proof.client}</Link> —{" "}
            {offer.proof.note}
          </p>
        ) : null}

        <div className={styles.osActionRow}>
          <a
            href={bookHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.osLinkBtn}
          >
            Book a free 30-min call ↗
          </a>
        </div>

        <p className={styles.cardNote}>
          <strong>Need a technical leader?</strong> I also work as a fractional
          CTO on architecture, roadmap, and growing your team.
        </p>
      </article>
    );
  }

  // Pinned client quote cards pulled off the felt pinboard rail
  const quoteIdx =
    item === "quote-0" ? 0 : item === "quote-1" ? 1 : 2;
  const quote = PINNED_TESTIMONIALS[quoteIdx];
  if (!quote) return null;

  const prevQuote = `quote-${(quoteIdx + PINNED_TESTIMONIALS.length - 1) % PINNED_TESTIMONIALS.length}` as ClientsItemId;
  const nextQuote = `quote-${(quoteIdx + 1) % PINNED_TESTIMONIALS.length}` as ClientsItemId;

  return (
    <blockquote
      className={`${styles.surface} ${styles.tactileCard} ${styles.tactileQuote}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className={styles.quotePin} aria-hidden="true" />
      <button
        type="button"
        className={styles.cardCloseBtn}
        onClick={onPutBack}
      >
        Pin back
      </button>

      <p className={styles.quoteBlock}>“{quote.description}”</p>
      <footer className={styles.quoteAuthorRow}>
        <div>
          <div className={styles.quoteAuthorName}>{quote.name}</div>
          <div className={styles.quoteAuthorRole}>{quote.title}</div>
        </div>
        <div className={styles.navArrowRow}>
          <button
            type="button"
            className={styles.navArrowBtn}
            onClick={() => onSelectItem(prevQuote)}
            aria-label="Previous client quote"
          >
            ‹
          </button>
          <button
            type="button"
            className={styles.navArrowBtn}
            onClick={() => onSelectItem(nextQuote)}
            aria-label="Next client quote"
          >
            ›
          </button>
        </div>
      </footer>
    </blockquote>
  );
}

/* ============================================================================
   4) SHOWCASE MUSEUM PLAQUE (MOUNTED ON THE PLASTER WALL BESIDE FRAMES)
============================================================================ */
type ShowcasePlaque3DProps = {
  frameIdx: number;
  timeMode: TimeMode;
  onSelectFrame: (idx: number) => void;
  onClose: () => void;
};

export function ShowcasePlaque3D({
  frameIdx,
  timeMode,
  onSelectFrame,
  onClose,
}: ShowcasePlaque3DProps): JSX.Element | null {
  const item = WALL_RECOGNITION[frameIdx];
  if (!item) return null;

  const prevIdx =
    (frameIdx + WALL_RECOGNITION.length - 1) % WALL_RECOGNITION.length;
  const nextIdx = (frameIdx + 1) % WALL_RECOGNITION.length;

  return (
    <article
      className={`${styles.surface} ${styles.plaque}`}
      data-night={timeMode === "night" ? "true" : "false"}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={styles.cardCloseBtn}
        onClick={onClose}
      >
        Back
      </button>
      <div className={styles.cardEyebrow}>
        {item.year} · Frame {frameIdx + 1} of {WALL_RECOGNITION.length}
      </div>
      <h3 className={styles.plaqueTitle}>{item.title}</h3>
      <p className={styles.plaqueText}>{item.detail}</p>
      <div className={styles.osActionRow}>
        {item.source ? (
          <a
            href={item.source.href}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.osLinkBtn}
          >
            {item.source.label} ↗
          </a>
        ) : null}
        <div className={styles.navArrowRow}>
          <button
            type="button"
            className={styles.navArrowBtn}
            onClick={() => onSelectFrame(prevIdx)}
            aria-label="Previous frame"
          >
            ‹
          </button>
          <button
            type="button"
            className={styles.navArrowBtn}
            onClick={() => onSelectFrame(nextIdx)}
            aria-label="Next frame"
          >
            ›
          </button>
        </div>
      </div>
    </article>
  );
}

/* ============================================================================
   5) WALL CALENDAR PAGE (FLUSH ON THE 3D WALL CALENDAR)
============================================================================ */
type WallCalendar3DProps = {
  onOpenInMonitor: () => void;
  onClose: () => void;
};

export function WallCalendar3D({
  onOpenInMonitor,
  onClose,
}: WallCalendar3DProps): JSX.Element {
  const bookHref = useCalUrl("office");

  return (
    <div
      className={`${styles.surface} ${styles.wallCal}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className={styles.wallCalHeader}>
        <h2 className={styles.wallCalTitle}>Book a 30-min call</h2>
        <button
          type="button"
          className={styles.cardCloseBtn}
          style={{ position: "static" }}
          onClick={onClose}
        >
          Close
        </button>
      </header>
      <div className={styles.wallCalBody}>
        <div>
          <p className={styles.cardCopy} style={{ fontSize: "14.5px" }}>
            Tell me what keeps slipping, what you’re shipping next, or where
            your team needs senior hands-on help.
          </p>
          <ul className={styles.wallCalList}>
            <li>30 minutes directly with Fadee — no sales handoff</li>
            <li>Assessment, Fixed-Scope Project, or Embedded Retainer</li>
            <li>Clear next steps either way; proposal in 48h if a fit</li>
          </ul>
        </div>
        <div className={styles.wallCalActions}>
          <a
            href={bookHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.wallCalCta}
          >
            Open cal.com/kannah/30min ↗
          </a>
          <button
            type="button"
            className={styles.lanyardMiniBtn}
            onClick={onOpenInMonitor}
          >
            Or embed inside desk monitor
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   6) PLAYGROUND DIEGETIC CALLOUT (FLOATS ABOVE EACH 3D PROP ON CREDENZA)
============================================================================ */
type PlaygroundCallout3DProps = {
  itemId: PlaygroundItemId;
  timeMode: TimeMode;
  onKickBall: () => void;
  onPulseDragonBall: () => void;
  onRollHauntDie: () => number;
  onClose: () => void;
};

export function PlaygroundCallout3D({
  itemId,
  timeMode,
  onKickBall,
  onPulseDragonBall,
  onRollHauntDie,
  onClose,
}: PlaygroundCallout3DProps): JSX.Element | null {
  const [lastRoll, setLastRoll] = useState<number | null>(null);
  const item = PLAYGROUND_ITEMS.find((p) => p.id === itemId);
  if (!item) return null;

  return (
    <article
      className={`${styles.surface} ${styles.propCard}`}
      data-night={timeMode === "night" ? "true" : "false"}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={styles.cardCloseBtn}
        onClick={onClose}
      >
        Done
      </button>
      <div className={styles.cardEyebrow}>{item.category}</div>
      <h3 className={styles.plaqueTitle}>{item.title}</h3>

      {item.videoSrc ? (
        <video
          key={item.videoSrc}
          src={item.videoSrc}
          poster={item.videoPoster}
          controls
          playsInline
          preload="metadata"
          className={styles.propVideo}
        />
      ) : null}

      <p className={styles.plaqueText}>{item.description}</p>

      <div className={styles.osActionRow}>
        {item.id === "soccer" ? (
          <button
            type="button"
            className={styles.propActionBtn}
            onClick={onKickBall}
          >
            Kick the ball
          </button>
        ) : null}
        {item.id === "dragonball" ? (
          <button
            type="button"
            className={styles.propActionBtn}
            onClick={onPulseDragonBall}
          >
            Power up aura
          </button>
        ) : null}
        {item.id === "betrayal" ? (
          <>
            <button
              type="button"
              className={styles.propActionBtn}
              onClick={() => setLastRoll(onRollHauntDie())}
            >
              Roll haunt dice
            </button>
            {lastRoll !== null ? (
              <span className={styles.propRollReadout}>
                {HAUNT_OMENS[lastRoll - 1]}
              </span>
            ) : null}
          </>
        ) : null}
        {item.externalLink ? (
          <a
            href={item.externalLink.href}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.osLinkBtn}
          >
            {item.externalLink.label} ↗
          </a>
        ) : null}
        {item.internalLink ? (
          <Link to={item.internalLink.to} className={styles.osLinkGhost}>
            {item.internalLink.label}
          </Link>
        ) : null}
      </div>
    </article>
  );
}
