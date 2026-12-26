# AGENTS.md

Docusaurus portfolio site (React 19, TypeScript) for a technology consultant. Projects in `static/` are served as-is; none of this applies to them.

## Read before UI work

- `PRODUCT.md` and `DESIGN.md`: product context and the design system, including its Do's and Don'ts. `.impeccable/` holds the design sidecar and per-surface direction contracts.
- `docs/superpowers/`: specs and plans, local only and gitignored. `docs/` publishes at `/blog`, so `docusaurus.config.ts` also excludes `superpowers/**`.
- Before you edit copy, a case study, a showcase page or media, read `PRODUCT.md` "Copy and Proof Rules": the two case studies carry client-approved wording.
- Before you change anything on `/office-next` (its room, objects, drone, city, sounds or 3D files), rebuild it, or let it replace `/office`, read `design/office/next/CHANGING.md`: one recipe for each kind of change.
- Client proof appears in `src/pages/case-studies/`, `src/components/ProofShowcase`, `LogosCarousel` and the homepage.

## Conventions

- Components: `src/components/<PascalCase>/index.tsx`, a default-export function returning `JSX.Element` (`import type { JSX } from "react"`), props type above it, styles in `styles.module.css`. Other files are kebab-case.
- Shared primitives are Infima and `src/css/custom.css` classes (`section`, `card--elevated`, `button--primary`). Component styling goes in CSS modules.
- Imports use `@site/src/...`, `@theme/...`, `@docusaurus/...`, ordered external, Docusaurus, local.
- External links carry `target="_blank" rel="noopener noreferrer"`.
- Reviewers apply `CODING_STANDARDS.md`.

## Verify

- `npm run typecheck`, `npm run test:office` (needs Node 22.6 or later), then `npm run build && npm run check:build`. CI runs the same.
- Check the browser console on the production build (`npm run serve`) as well as `npm start`: React #418 hydration errors surfaced only there.
- Browser automation against `npm run serve` or `npm run build`: the production build sends gtag hits from any host, including `localhost`, to the real GA4 property. Route-block requests to `google-analytics`, `googletagmanager`, `analytics.google` and `doubleclick`. After an unblocked run, tell Fadee to exclude the `localhost` hostname in GA4.
- Dark-mode screenshots: the colour mode lives in `localStorage["theme-2f2"]`, a key namespaced from the site URL (check the inline script of a built page). Seeding `"theme"` or emulating `prefers-color-scheme: dark` leaves the page light. Playwright: `ctx.addInitScript(t => localStorage.setItem("theme-2f2", t), "dark")`.
- Full-page screenshots taller than about 16,000 device px wrap onto themselves. Capture per section or at DPR 1.
