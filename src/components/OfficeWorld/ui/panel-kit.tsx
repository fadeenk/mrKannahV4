import React, { createContext, useContext, type JSX, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "@docusaurus/Link";
import useBaseUrl from "@docusaurus/useBaseUrl";
import styles from "./panel-kit.module.css";

type Children = { children: ReactNode };

export function PanelTitle({ children, note }: Children & { note?: ReactNode }): JSX.Element {
  return (
    <header className={styles.title}>
      <h2 id="object-panel-title">{children}</h2>
      {note ? <p>{note}</p> : null}
    </header>
  );
}

export function PanelHeading({ children }: Children): JSX.Element {
  return <h3 className={styles.heading}>{children}</h3>;
}

export function PanelText({ children }: Children): JSX.Element {
  return <p className={styles.text}>{children}</p>;
}

export function PanelFacts({ facts }: { facts: readonly { label: string; value: ReactNode }[] }): JSX.Element {
  return (
    <dl className={styles.facts}>
      {facts.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PanelList({ children }: Children): JSX.Element {
  return <ul className={styles.list}>{children}</ul>;
}

export function PanelQuote({ children, by }: Children & { by: ReactNode }): JSX.Element {
  return (
    <figure className={styles.quote}>
      <blockquote>{children}</blockquote>
      <figcaption>{by}</figcaption>
    </figure>
  );
}

export function PanelActions({ children }: Children): JSX.Element {
  return <div className={styles.actions}>{children}</div>;
}

export const PanelBar = createContext<HTMLElement | null>(null);

export function PanelFoot({ children }: Children): JSX.Element | null {
  const bar = useContext(PanelBar);
  return bar && createPortal(children, bar);
}

type PanelLinkProps = Children & { strong?: boolean } & ({ to: string; href?: never } | { href: string; to?: never });

export function PanelLink({ to, href, strong = false, children }: PanelLinkProps): JSX.Element {
  const look = strong ? styles.strong : styles.button;
  if (to) {
    return (
      <Link to={to} className={look}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={look}>
      {children}
    </a>
  );
}

type PanelButtonProps = Children & { onClick: () => void; strong?: boolean; pressed?: boolean };

export function PanelButton({ onClick, strong = false, pressed, children }: PanelButtonProps): JSX.Element {
  return (
    <button type="button" className={strong ? styles.strong : styles.button} aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}

export function PanelImage({ src, alt }: { src: string; alt: string }): JSX.Element {
  return <img className={styles.media} src={useBaseUrl(src)} alt={alt} loading="lazy" decoding="async" />;
}

export function PanelVideo({ src, poster, label }: { src: string; poster?: string; label: string }): JSX.Element {
  return (
    <video
      className={styles.media}
      src={useBaseUrl(src)}
      poster={useBaseUrl(poster ?? "") || undefined}
      aria-label={label}
      controls
      muted
      playsInline
      preload="none"
    />
  );
}
