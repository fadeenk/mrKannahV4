import React, { type JSX } from "react";
import Link from "@docusaurus/Link";
import { useCalUrl } from "@site/src/components/BookCta/landing-campaign";
import { ArrowRight, Calendar, Mail, Phone, UserPlus } from "@site/src/components/Icons";
import {
  CARD_NAME,
  CARD_ROLE,
  EMAIL,
  PERSONAL_PROFILES,
  PHONE,
  VCARD_HREF,
  WORK_PROFILES,
} from "@site/src/data/card-contact";
import {
  ABOUT_CHAPTERS,
  MONITOR_APPS,
  OFFICE_CASE_STUDIES,
  OFFICE_ENGAGEMENTS,
  PINNED_TESTIMONIALS,
  PLAYGROUND_ITEMS,
  WALL_RECOGNITION,
  getTrackStats,
} from "@site/src/data/office";
import styles from "./styles.module.css";

type OfficePlainViewProps = {
  years: number;
  webglUnavailable: boolean;
  onSwitchTo3d: () => void;
};

export default function OfficePlainView({
  years,
  webglUnavailable,
  onSwitchTo3d,
}: OfficePlainViewProps): JSX.Element {
  const bookHref = useCalUrl("office");
  const stats = getTrackStats(years);
  const showcaseApps = MONITOR_APPS.filter((a) => a.project);

  return (
    <div className={styles.wrap}>
      <div className={styles.container}>
        <header className={styles.hero}>
          <div>
            <p className={styles.eyebrow}>Plain View · Studio Directory</p>
            <h1 className={styles.title}>{CARD_NAME}</h1>
            <p className={styles.lede}>
              {CARD_ROLE}. Everything inside the 3D office, laid out cleanly for
              fast reading and mobile browsing.
            </p>
          </div>
          <div className={styles.heroActions}>
            <a
              href={bookHref}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.btnSolid}
            >
              <Calendar className={styles.icon} />
              <span>Book a free 30-min call</span>
            </a>
            {!webglUnavailable ? (
              <button
                type="button"
                className={styles.btnQuiet}
                onClick={onSwitchTo3d}
              >
                Open 3D studio view
              </button>
            ) : null}
          </div>
        </header>

        {/* Track Record */}
        <section className={styles.section} aria-label="Track record">
          <div className={styles.statsGrid}>
            {stats.map((st) => (
              <div key={st.label} className={styles.statCard}>
                <span className={styles.statNum}>{st.value}</span>
                <span className={styles.statLabel}>{st.label}</span>
                {st.note ? <span className={styles.statNote}>{st.note}</span> : null}
              </div>
            ))}
          </div>
        </section>

        {/* Clients: Case Studies & Engagements */}
        <section className={styles.section} id="plain-clients">
          <h2 className={styles.sectionTitle}>Clients &amp; Case Studies</h2>
          <div className={styles.twoCol}>
            {OFFICE_CASE_STUDIES.map((study) => (
              <article key={study.slug} className={styles.card}>
                <span className={styles.tag}>{study.engagement}</span>
                <h3 className={styles.cardTitle}>{study.client}</h3>
                <p className={styles.metricLine}>
                  <strong>{study.numeral}</strong> {study.numeralLabel}
                </p>
                <p className={styles.copy}>{study.outcome}</p>
                <Link to={study.path} className={styles.link}>
                  Read case study <ArrowRight className={styles.icon} />
                </Link>
              </article>
            ))}
          </div>

          <h3 className={styles.subTitle}>Ways to Work Together</h3>
          <div className={styles.threeCol}>
            {OFFICE_ENGAGEMENTS.map((offer) => (
              <article
                key={offer.id}
                className={`${styles.card} ${offer.highlight ? styles.cardHighlight : ""}`}
              >
                {offer.highlight ? <span className={styles.pill}>Start here</span> : null}
                <h4 className={styles.cardTitle}>{offer.title}</h4>
                <p className={styles.meta}>{offer.meta}</p>
                <p className={styles.copy}>{offer.blurb}</p>
                <p className={styles.copy}>
                  <strong>You get:</strong> {offer.get}
                </p>
                <p className={styles.copy}>
                  <strong>You need:</strong> {offer.need}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Apps & About */}
        <section className={styles.section} id="plain-apps">
          <h2 className={styles.sectionTitle}>Apps &amp; Background</h2>
          <div className={styles.twoCol}>
            {showcaseApps.map((app) =>
              app.project ? (
                <article key={app.id} className={styles.card}>
                  <span className={styles.meta}>{app.project.when.join(" · ")}</span>
                  <h3 className={styles.cardTitle}>{app.project.rowTitle}</h3>
                  <p className={styles.copy}>{app.project.summary}</p>
                  <Link to={app.project.path} className={styles.link}>
                    View write-up <ArrowRight className={styles.icon} />
                  </Link>
                </article>
              ) : null,
            )}
          </div>

          <h3 className={styles.subTitle}>About Fadee</h3>
          <div className={styles.twoCol}>
            {ABOUT_CHAPTERS.map((ch) => (
              <article key={ch.title} className={styles.card}>
                <span className={styles.meta}>{ch.when}</span>
                <h4 className={styles.cardTitle}>{ch.title}</h4>
                <p className={styles.copy}>{ch.summary}</p>
              </article>
            ))}
          </div>
          <p className={styles.afterLink}>
            <Link to="/about" className={styles.link}>
              Read full story on /about <ArrowRight className={styles.icon} />
            </Link>
          </p>
        </section>

        {/* Showcase Wall (5 Frames) */}
        <section className={styles.section} id="plain-showcase">
          <h2 className={styles.sectionTitle}>Patents &amp; Recognition</h2>
          <div className={styles.twoCol}>
            {WALL_RECOGNITION.map((item) => (
              <article key={item.title} className={styles.card}>
                <span className={styles.meta}>{item.year}</span>
                <h3 className={styles.cardTitle}>{item.title}</h3>
                <p className={styles.copy}>{item.detail}</p>
                {item.source ? (
                  <a
                    href={item.source.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.link}
                  >
                    {item.source.label} <ArrowRight className={styles.icon} />
                  </a>
                ) : null}
              </article>
            ))}
          </div>
        </section>

        {/* Testimonials */}
        <section className={styles.section} id="plain-testimonials">
          <h2 className={styles.sectionTitle}>What People Say</h2>
          <div className={styles.threeCol}>
            {PINNED_TESTIMONIALS.map((t) => (
              <blockquote key={t.name} className={styles.card}>
                <p className={styles.copy}>“{t.description}”</p>
                <footer className={styles.quoteFoot}>
                  <strong>{t.name}</strong> · {t.title}
                </footer>
              </blockquote>
            ))}
          </div>
        </section>

        {/* Playground */}
        <section className={styles.section} id="plain-playground">
          <h2 className={styles.sectionTitle}>Playground · Off the Clock</h2>
          <div className={styles.threeCol}>
            {PLAYGROUND_ITEMS.map((item) => (
              <article key={item.id} className={styles.card}>
                <span className={styles.meta}>{item.category}</span>
                <h3 className={styles.cardTitle}>{item.title}</h3>
                <p className={styles.copy}>{item.description}</p>
                {item.externalLink ? (
                  <a
                    href={item.externalLink.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.link}
                  >
                    {item.externalLink.label} <ArrowRight className={styles.icon} />
                  </a>
                ) : null}
                {item.internalLink ? (
                  <Link to={item.internalLink.to} className={styles.link}>
                    {item.internalLink.label} <ArrowRight className={styles.icon} />
                  </Link>
                ) : null}
              </article>
            ))}
          </div>
        </section>

        {/* Contact */}
        <section className={styles.section} id="plain-contact">
          <h2 className={styles.sectionTitle}>Contact</h2>
          <div className={styles.contactBox}>
            <div className={styles.contactLinks}>
              <a href={PHONE.href} className={styles.contactItem}>
                <Phone className={styles.icon} /> {PHONE.display}
              </a>
              <a href={EMAIL.href} className={styles.contactItem}>
                <Mail className={styles.icon} /> {EMAIL.display}
              </a>
              <a href={VCARD_HREF} className={styles.contactItem}>
                <UserPlus className={styles.icon} /> Save contact (.vcf)
              </a>
              <Link to="/card" className={styles.contactItem}>
                Open digital card (/card)
              </Link>
            </div>
            <div className={styles.socialRow}>
              {[...WORK_PROFILES, ...PERSONAL_PROFILES].map((p) => (
                <a
                  key={p.label}
                  href={p.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.socialChip}
                >
                  {p.label}
                </a>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
