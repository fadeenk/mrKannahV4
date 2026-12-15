# `/office` Interactive 3D Studio Office — Plan & Visual References

This document captures the approved design plan, interaction spec, visual quality bar, and concept reference renders for the interactive 3D studio office at `/office`.

> **Publishing note:** This directory (`design/office/`) is tracked in git for future design and visual-polish reference and is **not** published by Docusaurus (`docs/` publishes at `/blog` and `static/` publishes verbatim).

---

## Visual Quality Target & Reference Images

The 3D scene should match the warm, tactile, architectural studio-diorama aesthetic in the concept renders below (soft daylight falloff from the left window, subtle wall/floor ambient occlusion, beveled architectural furniture, lush bonsai silhouette, and crisp dark night atmosphere with mint accents), while applying all locked-in layout deltas listed in the next section.

| Reference | Target aesthetic | Locked-in deltas vs. concept image |
| --- | --- | --- |
| [office-daylight-concept.jpg](./references/office-daylight-concept.jpg) | Isometric cutaway room, warm oak planks, plaster walls, tall 6-pane window, bonsai, uncluttered proportions | **Remove chair**; make desk **matte grey** (keep thin forest-green inlay); put **soccer ball** on oak floor where chair was; replace desk lamp with **corner vertical LED light bar**; add **2-tier Playground credenza** under window; keep **5 wall frames** (no SDSU MESA). |
| [office-night-concept.jpg](./references/office-night-concept.jpg) | Dark backdrop, dark night window, subtle mint (`#25c2a0`) monitor backlight | Replace warm amber desk lamp with **mint-green (`#25c2a0`) corner LED light bar** so the corner wash harmonizes with the monitor backlight instead of clashing. |
| [zone-monitor-concept.jpg](./references/zone-monitor-concept.jpg) | Crisp desktop OS inside monitor with top track-record strip, left app dock, demo clips, and embedded Cal.com calendar window | Add **`$30M` CourseKey exit to private equity** to make a 4-stat strip (`18+`, `$100M+`, `$30M`, `2`), and add an **`About`** desktop app pulling Fadee's story chapters from `/about`. |
| [zone-patents-wall-concept.jpg](./references/zone-patents-wall-concept.jpg) | 5 crisp black frames (2 vertical patents + 3 smaller recognitions), oak wall clock, green-topped wall calendar | Map real site assets from `static/img/showcase/` onto all 5 frames (`US10551496B2`, `US10212542B2`, TechAlley, TechCrunch, Cool Companies). Exclude 2014 SDSU MESA. |
| [zone-lanyard-concept.jpg](./references/zone-lanyard-concept.jpg) | Frosted glass badge hanging from woven forest-green lanyard strap + silver clip | Match the **exact layout of `/card`** (`src/pages/card.tsx`): round `fadee-card-480.webp` portrait, Besley name, role, `"I ship the work that keeps slipping."`, Phone & Email glass rows, `Save contact` (solid), `Book a free 30-min call` (outline), `Share` + `QR code` flip (2D `scaleX` turn to `/img/qr.jpg`), work tiles (`LinkedIn`, `GitHub`, `mrkannah.com`), and personal marks (`Instagram`, `Facebook`). |
| [zone-consulting-concept.jpg](./references/zone-consulting-concept.jpg) | Tactile white folders with forest-green spine tabs + felt pinboard rail with 3 pinned testimonial cards | **2 thick folders** hold the deep client case studies (**Portico** & **American Growth Insurance**); **3 engagement models** sit upright in a **slotted oak tabletop stand** beside the folders (`Delivery Assessment` with green `Start here` tab, `Fixed-Scope Project`, `Embedded Delivery Partner`). |

![Daylight room aesthetic reference](./references/office-daylight-concept.jpg)

![Night lighting aesthetic reference](./references/office-night-concept.jpg)

![Monitor desktop aesthetic reference](./references/zone-monitor-concept.jpg)

![Patents wall, clock, and calendar reference](./references/zone-patents-wall-concept.jpg)

![Lanyard glass badge reference](./references/zone-lanyard-concept.jpg)

![Folders and pinned testimonials reference](./references/zone-consulting-concept.jpg)

---

## Locked-In Product & Interaction Spec

### Route, Indexing & Chrome

- **Route:** `/office` (`src/pages/office.tsx`), kept unlisted and `noindex, nofollow` (`<NoIndex />` + excluded in `docusaurus.config.ts` `sitemap.ignorePatterns`, no navbar link) until approved for linking or promotion to `/`.
- **Chromeless shell:** Hides the Docusaurus navbar (`:global(html):has(.root) :global(.navbar)`) and runs `noFooter`, matching `/card`.
- **Floating overlay chrome:**
  - **Top-left:** `Mr. Kannah` floating pill (links to `/`) + clickable time-of-day indicator pill (`Daylight` / `Golden Hour` / `Night · Mint LED`).
  - **Top-right:** `Plain view` / `3D view` floating pill + solid `Book a call` pill (`useCalUrl("office")`).
  - **Bottom center:** Visitor-focused floating zone switcher pill bar (horizontally scrollable on narrow phones):
    - **`Overview`** — full cutaway diorama with gentle fine-pointer parallax and clickable 3D hotspots (Option A style).
    - **`Clients`** — Portico & American Growth Insurance case-study folders (verbatim approved wording from `src/components/CaseStudy/registry.ts` + redacted Portico screenshots), 3-card slotted oak Ways to Work stand (`Delivery Assessment`, `Fixed-Scope Project`, `Embedded Delivery Partner` + Fractional CTO note), and 3 pinned testimonials (`Luke Sophinos`, `Anthony Bull`, `Cathy Pucher`).
    - **`Apps`** — interactive desktop monitor: 4-stat Track Record bar (`years+` live from June 2008, `$100M+`, `$30M` CourseKey exit to private equity, `2` US patents), **About** app (`/about` chapters), shipped project demo players (**VideoArchiver**, **AI Assistant**, **iFolio**, **Agent Platform**, **MeetingHero**), and live **Cal.com** booking embed inside an app window.
    - **`Showcase`** — 5 framed recognition pieces with real `static/img/showcase/` textures & verified source links, plus the live analog **wall clock** and **wall calendar**.
    - **`Contact`** — hanging frosted-glass lanyard badge mirroring `/card` verbatim, with working vCard save, tracked booking link, Share, QR flip, and link to `/card`.
    - **`Playground`** — off-the-clock props:
      - **Soccer ball** on the oak floor where the chair used to be (clicks/taps kick, roll, and bounce it around the room).
      - **DJ controller deck & studio headphones** on the upper tier of the under-window grey credenza (plays `/img/showcase/dj-app.mp4`; **never** link the DJ app source repo per `PRODUCT.md`).
      - **Arduino / Raspberry Pi** on an acrylic stand (links to Wireless Arduino LED Piano video & `/about#early-code`).
      - **4-Star Dragon Ball** translucent glossy amber orb with 4 suspended red stars (clicks trigger golden ki aura shimmer).
      - **Betrayal at House on the Hill** board game box + haunted room tiles + interactive 6-sided haunt die on the lower cubby shelf (clicks tumble the 3D die and show a haunt roll omen).

### Booking & Tracking Rules

- **Wall calendar** → opens a crisp booking summary modal and opens the tracked `useCalUrl("office")` (`cal.com/kannah/30min?...&utm_source=...`) link in a new tab (`target="_blank" rel="noopener noreferrer"`).
- **Inside the monitor (`Calendar` app)** → embeds the live tracked Cal.com scheduler inside the app window (`${bookHref}&embed=inline`) with a fallback new-tab link.
- Every `cal.com/kannah/30min` link on `/office` is built via `useCalUrl("office")` so `npm run check:build` passes.

### Time-of-Day Lighting

- Initializes on client mount to the visitor's real local time (`06:00–16:59` Daylight, `17:00–19:59` Golden Hour, `20:00–05:59` Night). SSR uses deterministic defaults to prevent React #418 hydration errors.
- Clicking the **corner LED light bar**, the **wall clock**, or the top-left time pill cycles `Daylight → Golden Hour → Night · Mint LED`.

### Mobile, Performance & Accessibility

- Responsive portrait camera pull-back so the full cutaway room fits cleanly on narrow phones (`390×844` and similar) without side cropping.
- Coarse-pointer optimization: DPR capped at `1.5`, `1024` shadow maps, generous `>= 44px` tap targets, bottom-sheet drawers on `< 768px`, and scrollable pill bars.
- Automatic **2D Plain view** (`src/components/OfficePlainView/`) when `prefers-reduced-motion: reduce` is enabled or WebGL is unavailable, plus manual `Plain view` / `3D view` toggle at any time.

---

## Implementation Map (Blender 5.3 Cycles Baked `.glb` Pipeline)

The entire architectural studio is modeled and lit in **Blender 5.3 Cycles** (`design/office/build_studio.py` → `design/office/studio.blend`), path-traced with **AgX - Punchy** color management into matched Day & Night lightmaps (`static/models/office-baked-day.webp` + `static/models/office-baked-night.webp`), exported as a Draco-compressed `.glb` (`static/models/office-studio.glb`) with separate razor-sharp graphic-art meshes (`iMac_Screen`, 5 wall frames, calendar, lanyard, Betrayal cover) and interactive dynamic meshes (`SoccerBall`, live `Clock_*Hand`, `DragonBall_Orb`, `HauntDie`), and rendered in real-time Three.js with zero runtime bloom:

- `design/office/gen_textures.py` & `design/office/build_studio.py` — reproducible Blender Cycles studio generator, preview renderer, and Draco GLB baker.
- `static/models/office-studio.glb`, `office-baked-{day,night}.webp`, `office-monitor-{day,night}.webp` + `static/draco/` — baked 3D studio assets and local Three.js Draco decoder.
- `src/data/office.ts` — zone definitions, dynamic track-record stats, engagements, About chapters, monitor apps, 5 wall frames, and Playground items.
- `src/components/OfficeScene/index.tsx` & `styles.module.css` — Dual-pass WebGL + `CSS3DRenderer` Cycles-baked viewer with smooth Day ↔ Golden Hour ↔ Night crossfade shader, real 3D camera glides, pointer parallax, constrained drag-orbit, live analog wall clock hands, rolling/bouncing 3D soccer ball physics, Dragon Ball radial golden ki halo, tumbling Haunt Die, lifting 3D engagement cards & folder cover, raycasted picking, and Option A 3D-projected hotspots.
- `src/components/OfficeDiegetic/index.tsx` & `styles.module.css` — true diegetic 3D in-world UI rendered directly onto physical 3D objects via React portals into `CSS3DObject`s (Computer OS flush inside the 3D iMac bezel, exact `/card` lanyard badge with real 3D Y-axis QR flip, lifted 3D folders/engagement cards/pinned quotes, Showcase wall museum plaques, interactive Wall Calendar page, and Playground prop callouts).
- `src/components/OfficePlainView/` — accessible 2D directory view (automatic fallback for `prefers-reduced-motion` or non-WebGL devices).
- `src/pages/office.tsx` & `src/pages/office.module.css` — chromeless `/office` page shell.

### Optional Future Roadmap

1. **Promotion to `/`:** Once `/office` passes visual and performance sign-off, remove `<NoIndex />`, remove `/office` from `sitemap.ignorePatterns`, and decide whether to link it in the navbar or promote it to `/`.
