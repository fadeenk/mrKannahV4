# The flyable office (`/office-next`)

A visitor flies a small drone through a closed version of the `/office` room. `/office` stays as it is: the two pages
share data, credits and a few helpers, and no page state.

To change something, start with [CHANGING.md](CHANGING.md): one recipe for each kind of change, how to run, check and publish
it, and the inputs that git ignores. This file says how the parts fit and why.

| Part | Where |
| --- | --- |
| Page: linked in the menu, kept out of search results (`noindex`) | `src/pages/office-next/` |
| World: physics (`sim/`), drawing (`render/`), loading and the frame (`scene/`) | `src/components/OfficeWorld/` |
| Features, each with its own life and download | `src/components/OfficeWorld/{outside,use,sound,hunt,dragon,show,party}/` |
| What the visitor can use, by part of the world | `src/components/OfficeWorld/objects/` |
| Buttons, panels and touch controls on the page | `src/components/OfficeWorld/ui/` |
| Sizes, URLs, start position | `src/data/office-world.ts` |
| Files the page loads | `static/models/world/` |
| Scripts that make those files | this folder, on top of `design/office/v2/` |

## Rebuild the files

`run.sh` lists its steps and what each one needs. `prepare` lays out the light maps anew, so bake, encode, probes and
export must follow it. `drone` can run alone. `export` can too, while `work/prepared.blend` and `work/bake_meta.json` belong
to the light maps in `static/models/world/lm/`. `prepare` stops when two parts of the room share a place in
a light map, because each would show the light of the other (`charts.py`).

`OFFICE_WORLD_OUT=<absolute folder>` sends the finished files somewhere else, so that the page keeps its files while you
try a change of the scripts. `dev.mjs --port 3121 --world <folder>` then shows the page with them. A trial still writes
`work/` and `src/data/bookshelf.ts`, and `drone` ignores the variable.

`src/data/bookshelf.ts` is written by `parts/back_books.py` from `books/*.json`: change those files, not the data file.

## How the parts fit

- `scene/stage.ts` owns the canvas and the frame loop, `scene/world.ts` loads the world and steps it.
- A feature is a function that gets a `WorldContext` and returns a `Feature` (`scene/feature.ts`). `scene/features.ts`
  lists them. One that fails leaves the rest of the world running.
- Features, objects and the page talk through `Signals` (`sim/signals.ts`), never to each other. What changes every
  frame, such as the rain and the dragon's light, is a value that another feature may read, never write.
- Features start right after Enter, before the bonsai is in the room: wait for `world.whole` to find it. A place or an
  object that the visitor asks for before its listener has loaded waits in `Signals`.
- The thing in focus gets a quiet green light on its own meshes (`render/hint.ts`). Each object names them in `body`; a
  part of a mesh that holds other things as well also needs a box. A material made by hand takes the light with
  `outputNode = levels.hint.shown`.
- Every sound is made in code (`sound/`); there are no sound files. The cheer of the party (`sound/crowd.ts`) is drawn
  once, off the main thread, after the visitor's first goal, and played as one piece.
- `render/tiers.ts` picks the graphics for the device and its steps (`render/steps.ts`), from the full picture down. A
  desktop card draws the screen's own pixels, up to 4K. `render/governor.ts` goes down when frames come late: first light
  goes that hardly shows, then the lit air, and the size last, to three quarters per side. `render/enlarge.ts` brings a
  smaller picture to the canvas; the lowest steps of a laptop shrink the canvas too. The full picture comes back after every busy time; only a try that was too much for
  the device makes it wait longer. A device that stays too slow gets the poster (`ui/poster.tsx`).
- `render/edges.ts` smooths edges after the tone curve. The four samples of a pixel cannot: they are averaged as light, so
  one of them on a lamp makes the pixel white.
- The daylight arrives last. The page's root says `data-day="coming"`, `"here"` or `"lost"`; a visitor who asks for the
  day before that gets it when it is here.
- What comes after the first picture compiles one tree at a time (`scene/turns.ts`), what the visitor needs first. The
  part that holds the place they fly to goes before all else, also its files. `scene/arrivals.ts` knows which places
  are still empty and has the page say so (signal `awaits`). Two trees at once break each other in three r187. Only
  the clouds, a few single quads, compile beside the queue.
- A visitor who leaves ends all of that: `disposeRenderer` stops the shaders in the middle, over private parts of
  three (test it after an update of three with `break.mjs --only leaveCompiling,leaveFlying`). A compile that is
  stopped never settles: code after an `await` of one does not run, and a feature that waits for one is never disposed.
  So listen to `window` or `document` only after the last `await`.
- Every file of the world comes through `scene/downloads.ts`, which tries three times. The code of a feature does too
  (`tryAgain`). The page says when a feature did not come (signal `lost`).
- The fifth goal of a visit (`PARTY_AT` in `sim/goal.ts`) brings the party, seconds long, and a trophy that stays
  (`party/`). `party/party-time.ts` holds it back while the dragon is called or flies, while the fountain show runs and
  while lightning is in the sky; lightning in turn waits for its end (`noLightning`). Its light has no lamp of
  its own: it dims the room (`levels.house`), gives the light strips another colour (`levels.strips`) and flashes where
  a goal flashes (`levels.party`). The drone's light reads `levels.mint` and stays as it is.
- The trophy stands in the gap between the goal and the riser. `LID` in `party/trophy-place.ts` keeps the ball out of
  it; its end follows `TABLE` in `parts/back_stage.py`.
- A wish for the fountain show that comes before the show waits in `show/show-wish.ts`. The
  world calls the show lost when it is neither in `features` nor in `starting` (`scene/world.ts`).
- `stretchAt` in `sim/airspace.ts` says how many times faster than in the room the drone flies at a place, and
  `sim/rail-push.ts` gives it the push over the balcony's rail. The push only strengthens what the visitor asks for, and
  a drone that the autopilot flies gets none. Tune both by flight, with `rail.mjs`.
- A part is solid (`world.part`) up to some seconds before it shows (`world.shown`). Name, light or point at a thing
  only once it shows.
- `back.glb` and `balcony.glb` stream in after Enter. Each comes from a module in `parts/`. `part.py` builds one alone
  in a few seconds, without a bake, and `?preview=back` shows it on the test server.
- The balcony has a sun of its own (`Sun_Outdoors`). The room's sun is far brighter, so that a closed room is light by
  day, and light linking keeps it off the balcony.
- The goal's bars come from `GOAL` in `world.py`, its net, its collision and the count from `GOAL` in `sim/goal.ts`.
  Change both together. `sim/nooks.ts` closes two pockets for the ball: its numbers follow `SEAT` and `TABLE` in
  `parts/back_stage.py`, and `STAGE_X` in `sim/goal.ts` follows `X0` there.

## The city outside

- Code draws all of it (`outside/`): no model, picture or map file loads for it. `layout.ts` places the row of
  landmarks, `quarter-lots.ts` the houses, `sites.ts` the two larger buildings and the air of the drone.
- The city is an invented arrangement of the Las Vegas Strip. It names no hotel, no street and no compass direction, and
  it matches no real place: keep it so in code, texts and commits.
- The view from the rail was judged as a picture: `layout.test.ts` holds each landmark to its place and height, and
  `sites.test.ts` keeps larger buildings under the feet of the landmarks.
- The first picture draws only the lots that the window shows. The rest grows in pieces after it (`pieces.ts`), and
  what draws shadows waits for `city.whole`.
- A larger building comes with five things: its shapes for `city.stand()`, its `MASSES` for the height map in `city.ts`,
  a collider for `solids`, crowns of its trees in `air-solids.ts`, and the same collider in `use/test-quarter.ts`, so
  that the tests of the way home and of being stuck know it. `closeSite` keeps the drone off its site until the
  collider is there, or the building could get up around the drone.
- Depth is reversed (near is 1, far is 0) where the browser can do it. Compare and move depths only through
  `render/depth.ts`, which knows both orders.
- The balcony itself is baked (`parts/balcony.py`); the house around it is drawn (`outside/house*.ts`). Their walls meet
  in one plane, so a change of the plaster in one needs the other.

## What the page expects from the files

- `world.glb`: what the first picture needs. Mesh names and zones as in `../v2/RUNTIME_CONTRACT.md`. The scene extras
  `dayMax`, `nightMax` and `glowMax` hold the light that a full texel stands for.
- `bonsai.glb`: a third of the room's triangles, so it follows the first picture. `parts/bonsai.py` grows it. It turns,
  so it has no light map, and the shade between its needles is in the vertex colours.
- `lm/<atlas>_<day|night|glow>.ktx2`: day and night hold the square root of the light, glow the cube root. Glow keeps
  the LED bar in red, the monitor's backlight in green and the monitor's own light in blue.
- `lm/*_lo.ktx2`: night and glow at quarter size. The visit starts on them, and the full maps replace them. The day
  loads last, at full size.
- `probes.bin`: light in the open air, for the drone, the ball and metals. Nine float32 (origin, step, counts), then
  RGB bytes for day, night and glow, six directions per point.
- `drone.glb`: nose along -Z, four `ROTOR_*` nodes with `spin`, and `LAMP` where the headlight sits.

## Rules that the code cannot show

- Materials are node materials. `WebGPURenderer` rejects `ShaderMaterial` and `onBeforeCompile`, and every effect
  must run on both backends from one source.
- A material made after the start never stops the flight: what wears it shows a moment later, once it is compiled
  (`compileAside` in `render/renderer.ts`, over a private part of three: test it after an update of three). To give a
  thing that already shows another material, wait for `world.compile` first, or the thing goes out for that moment.
- The camera's matrices belong to a flat picture, and outdoors the visitor sees it bent (`render/lens.ts`). A place in
  the window goes through `camera.toFlat` before `unproject` or a ray, and a projected point through `camera.toWindow`
  before it is a place in the window. Indoors both change nothing, so a mistake shows only on the balcony. The size of
  the view is `camera.lens`, not `camera.fov`.
- Cars outside the view are not drawn (`outside/car-sight.ts`). The camera that counts is the one of the frame, also in
  the show and at the tiny door.
- The time to compile a shader grows much faster than its length, and before Enter everybody waits for the slowest one.
  Give each kind of surface a draw of its own (`outside/by-kind.ts`), take a dear sum such as the sky once for all
  branches, and let what the opening view does not show get up after the first picture (`outside/raise.ts`).
  `start.mjs` finds a shader that is too long.
- Two texture slots of a shader that hold the same texture while it is built become one slot for good. A slot that
  waits for its picture needs a stand-in of its own.
- One pixel that is infinite or not a number turns the whole picture black, because the bloom spreads it. At the rim
  of a far triangle the card reads positions far outside of it: limit what goes into `exp()`, and keep the base of
  `pow()` at zero or more. A square is `pow2()`: for `pow(x, 2)` with a negative `x` some graphics drivers give no
  number, and a check on this computer does not show it. The cameras that capture the room's reflections are mirrored,
  so the scale of their projection is negative (`render/pixel-size.ts`): one broken pixel there makes the room black
  and shows in no view. `pixels.mjs` looks for such pixels in views and in the capture; run it after a change of a
  shader. On WebGPU about one random view in 1,000 still has such a pixel: `sceneAt` in `render/pipeline.ts` makes it
  black before the bloom, so keep that.
- No light flashes more than three times in a second. `party/party-light.test.ts` counts the flashes, together with the
  one of the goal: measure a new light there too.
- The mirrors of the room hold its last picture, so nothing is captured while the party is on (`scene/world.ts`).
- A thing that comes later and casts the lamp's shadow needs a plain mesh on `SHADOW_LAYER` for it. A material with
  nodes of its own gets a shadow shader of its own, and that is built in the middle of the flight.
- `?renderer=webgl` forces WebGL2. `?debug` puts the world on `window.officeWorld`. `?features=use,hunt` loads only
  those features. `?tier=desktop|laptop|phone|weak` and `?quality=airSteps:0,samples:1` try other graphics.
  `?poster=slow|unsupported|load|stopped` shows the page without the world.
- What several objects share, such as the shelf's life or the books, ends with the world: a reaction made from it
  has no `dispose`. `Reactions` calls that when one object breaks, and it would end the others too.
- The browser keeps four facts for the next visit, and no other: the sound (`office-sound`), that the dragon came
  (`office-dragon`), that the visitor scored five goals in one visit (`office-goals`) and the drone's coat
  (`office-coat`). A fifth one is Fadee's decision.
- What stays in view at the bottom of an object's panel goes into `PanelFoot` (`ui/panel-kit.tsx`). A `sticky` element
  stops above the padding of the scrolling text, and the text shows below it.
- The coat of the last visit is on the drone before the first picture compiles (`scene/first-coat.ts`), because the
  drone must not change while the visitor looks. So a skin's shader is one that everybody who wears it waits for:
  `start.mjs --coat <id>` shows what a skin costs.
- Import from `src/components/OfficeScene/` only modules without `@react-three/*`: those bring a second renderer.

## Check it

```bash
node design/office/next/dev.mjs                      # a small server for this page only, on port 3120
npm run test:office                                  # physics, without a browser
export PLAYWRIGHT_MODULE=<folder of an installed playwright>
node design/office/next/play.mjs --backend webgpu    # keys and mouse; then webgl2
node design/office/next/touch.mjs --backend webgpu   # fingers on a phone; --device laptop: a mouse and a touch screen
node design/office/next/busy.mjs --backend webgpu     # a busy computer gets the full picture back
node design/office/next/break.mjs --backend webgpu    # only on dev.mjs: a bad line, a lost graphics device, a thing that throws
node design/office/next/moon.mjs --backend webgpu     # the moon keeps its size, alone and beside the city, from the middle to the edge
node design/office/next/pixels.mjs --backend webgpu   # random views wherever the eye gets, and the room's mirror: no pixel is infinite or not a number
node design/office/next/start.mjs                     # seconds until Enter, and the longest shaders that it waits for
node design/office/next/weigh.mjs                     # MB before Enter and in all, from the production build (npm run serve)
node design/office/next/ball-mean.mjs                  # mean light of each picture on the great ball, for ball-program.ts
node design/office/next/window.mjs --backend webgpu   # through the window: nothing that shows is left out
node design/office/next/close.mjs                      # frame, plaster, stone and wood from near: as smooth on WebGPU as on WebGL2
node design/office/next/balcony.mjs                   # each thing on the balcony: the drone and the camera hover outside, and the Strip is free
node design/office/next/words.mjs layout               # the page's lines: nothing covers them, at any size; then --touch
node design/office/next/words.mjs stops                # the lines and the label at each stop, over a list of any length; then --touch
node design/office/next/words.mjs corner               # the buttons at the top at their fullest cover nothing; then --touch
node design/office/next/words.mjs welcome              # before Enter, in low windows: every word can be reached; then --touch
node design/office/next/words.mjs said                 # what a screen reader hears, and the key hints beside a line
node design/office/next/words.mjs empty --backend webgl2  # a place that is still empty: its word, no label too early, a part that fails
node design/office/next/books.mjs --backend webgpu    # each of the twelve books: aimed at, opened, closed
node design/office/next/hint.mjs --light day          # the green light on every object, in steps of 255, with sheets; then night, rain
node design/office/next/badge.mjs                      # the pine leaves the whole contact badge free, at every angle
node design/office/next/badge-steps.mjs                # front, QR code, front: by key, click, tap and button
node design/office/next/show.mjs --backend webgpu     # the fountain show: asked for too early, its start, every way out, the focus, a phone, less motion
node design/office/next/pad.mjs --backend webgpu      # the landing pad on the bookshelf
node design/office/next/pad-bar.mjs                   # its Take off bar: at the bottom at any size, and no coat under it
node design/office/next/skins.mjs --hand keys         # the skins that the dragon and five goals unlock
node design/office/next/coat.mjs --backend webgpu     # the coat of the last visit, from the first picture on
node design/office/next/door.mjs --backend webgpu     # the tiny door on the balcony
node design/office/next/party.mjs --backend webgpu    # the party for the fifth goal and the trophy; --light day, and --part one at a time
node design/office/next/rail.mjs --backend webgpu     # the push over the rail, and the speed outside: gaps, walls, edges, the way back in
node design/office/next/shoot.mjs --views start,under --mode night,day
node design/office/next/shoot.mjs --fps --backend webgpu
```

A real mouse capture holds the computer's own mouse on Windows, so `open-world.mjs` plays it inside the page
(`free-mouse.mjs`). The browser's own capture needs a look by hand.

Measure the frame rate with nothing else on the GPU.

"Target crashed" with code -1073741819 at the end of a run is a run that `timeout` stopped (exit code 124, which a pipe
hides). Give the check more time.

After a change of the room's look, make the poster's stills again: `stills.sh` (it says what it needs).
