# Change the flyable office

One recipe for each kind of change to `/office-next`. `README.md` in this folder says how the parts fit and why.

Work in this order: find the recipe in the table, set up a checkout (1), edit, rebuild if the recipe says so (3), check (4),
publish (5).

## Find the recipe

| You want to change | Read |
| --- | --- |
| A book | [room.md](changing/room.md), "Books on the shelf" |
| A board game | room.md, "Board games" |
| A picture, a frame or a printed card on a wall | room.md, "Pictures and frames on the walls" |
| The film on the On Air wall, on the desk display or at the Raspberry Pi | room.md, "Films" |
| The place of an object | room.md, "Move an object" |
| A name, a verb, the words in a panel or a line on the page | room.md, "Words"; before Enter, messages and the poster: [play.md](changing/play.md), "The page around the world" |
| A new object that the visitor can use, or one that goes away | room.md, "A new object" and "Remove an object" |
| A 3D model: the bonsai, the keyboard, the headphones and others | room.md, "3D models" |
| The contact badge, the clients' binders, the cards, the podcasts, the calendar | room.md, "Where contents come from" |
| The drone: skins and how they unlock, shape, colours, headlight, tail light, sound | play.md, "Drone skins" and "The drone itself" |
| Speed, boost, the start position, the first view, what the drone hits | play.md, "Flight" |
| Keys, touch buttons, places and their numbers | play.md, "Controls and places" |
| The ball, the goal, the party after five goals, the trophy | play.md, "Ball, goal and party" |
| The Dragon Balls and the dragon | play.md, "The dragon and its balls" |
| A sound | play.md, "Sounds" |
| The graphics for slow devices, the poster | play.md, "Slow devices" |
| When it is day or night, the Day/Night button | play.md, "Change when it is day and when it is night" |
| The title on the start screen, the link in the menu and its icon, the title, description and share picture of the page, credits | play.md, "The page around the world" |
| The package `three` | play.md, "Update the package `three`" |
| A landmark, the welcome sign, the great ball, the wheel, the lake | [city.md](changing/city.md), "The row of landmarks" and "Sign, ball, wheel, fountains" |
| A house, the motel, the court | city.md, "Houses" |
| Cars, streets, lamps, people | city.md, "Streets, cars, people" |
| Rain, thunder, wind | city.md, "Weather" |
| The sky, clouds, stars, the sun, mountains | city.md, "Sky, clouds, stars, mountains" |
| The moon | city.md, "The moon" |
| The balcony, the lantern, the tiny door | city.md, "The balcony" |
| The fountain show | city.md, "The fountain show" |
| How far and how fast the drone flies outdoors | city.md, "Flight outdoors" |
| `/office-next` takes the place of `/office` | section 6 below |
| Nothing yet: you look for a script, its options or the meaning of its output | [scripts.md](changing/scripts.md) |

Section 8 lists what Fadee chose. Ask before a change goes against that list.

Many numbers, names and orders stand in more than one file, and a recipe can miss a copy. Before you change one, search for the old
value in `src/components/OfficeWorld/` with its tests, and in `design/office/next/*.mjs`.

## How the recipes write a path

| A path that begins with | stands in |
| --- | --- |
| `src/`, `static/`, `docs/`, `design/`, `scripts/` | the root of the Repo |
| `v2/` | `design/office/v2/`: the scripts of the older room, which this one builds on |
| `parts/`, `textures/`, `books/`, `assets/`, `work/`, or a bare `.mjs`, `.py` or `.sh` name | `design/office/next/` |
| a code folder: `sim/`, `scene/`, `render/`, `outside/`, `objects/`, `use/`, `ui/`, `sound/`, `hunt/`, `dragon/`, `show/`, `party/` | `src/components/OfficeWorld/` |

Run every command from the root of the Repo, in bash (on Windows: git-bash).

## 1. Set up a checkout

1. Make a worktree with a branch of its own from `main`, and run `npm ci` in it.
2. Use Node 22.6 or later: the unit tests need it.
3. For the browser checks, install Playwright in a folder outside of the Repo, then name that folder:

   ```bash
   (mkdir -p <folder> && cd <folder> && npm install playwright && npx playwright install chromium)
   export PLAYWRIGHT_MODULE=<folder>/node_modules/playwright
   ```

4. For a rebuild, name Blender 5.3 and get the inputs that `main` does not hold (section 7, two commands). A change that needs no rebuild
   needs neither.

   ```bash
   export BLENDER="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
   ```

Python means the command `python` with Pillow and numpy. `encode` and `export` need `toktx` and `ktx` of KTX-Software 4.4.2 on
the `PATH`, or their folder in `KTX_BIN`. `drone` and `export` also need the network, because `npx` fetches gltf-transform.

## 2. See it

```bash
node design/office/next/dev.mjs --port 3120     # then open http://localhost:3120/office-next
```

- This small server shows only this page and rebuilds after each edit. Reload the page to see the edit.
- Click Enter. Number keys fly to the places: 1 Clients, 2 Apps, 3 Showcase, 4 Contact, 5 Playground, 6 On Air, 7 Books, 8 Balcony.
  E uses the thing in reach. X and Z step to the next and the previous thing. N switches day and night; without it the light follows your clock. F is the headlight. R goes
  back to the start. H shows all keys.
- `?debug` puts the world on `window.officeWorld` in the console. `README.md`, "Rules that the code cannot show", lists the other
  words for the address.
- A picture of a place: `node design/office/next/shoot.mjs --views desk,books --mode night,day --backend webgpu`. The names of the
  views stand in `VIEWS` in that file.
- A picture of one object in use, with its panel: `shoot.mjs --use <id> --mode night,day --backend webgpu --wait 1500 --ui`. The id of
  a book is `book-` and its own id. The file has the name of the view, not of the object, so the next object overwrites it: copy
  it first.
- A picture from any point: `shoot.mjs --at name:x,y,z,yaw,pitch`. All pictures go to `design/office/next/review/browser/`.
- `shoot.mjs` and every check take `--base http://localhost:<port>` for a server on another port.

**Axes.** The page counts in metres: X runs from the desk wall into the room, Y is up. The window wall is at Z = 0, the room lies at
negative Z and the city at positive Z. Heading 0 looks at the bookshelf, `PI / 2` at the desk wall, `PI` out of the window and
`-PI / 2` at the On Air wall. Blender has other axes: a point `(x, y, z)` in Python is `(x, z, -y)` in TypeScript.

**The whole site**: `npm run build`, then `npm run serve`. The production build sends hits to the real analytics property, also from
`localhost`. The checks in this folder block them. A script of your own must block `google-analytics`, `googletagmanager`,
`analytics.google` and `doubleclick`.

**On a phone.** `dev.mjs` listens on every address of the PC, so a phone in the same network opens
`http://<address of the PC>:3120/office-next`. Browsers give WebGPU only to `https` and to `localhost`, so this shows the WebGL2
version. For WebGPU the phone needs an `https` address, or, for an Android phone on a USB cable, `adb reverse tcp:3120 tcp:3120`
and then `http://localhost:3120/office-next` (this way with the cable is not tried yet).

**A port that is taken.** `npm run serve` stops at once when `tailscale serve` already publishes the same port. Turn that link off,
start the server, then turn the link on again. Or take another port: `npx docusaurus serve --port 3140 --no-open`.

## 3. Rebuild

Most changes need no rebuild: code draws the city, the drone's skins, the party, the panels and every sound. A recipe says **none**
then. The files in `static/models/world/` are generated from Blender scripts. The recipes use these names for the four ways to
make them again:

| Name | Command | Time on Fadee's PC | For |
| --- | --- | --- | --- |
| **export** | `bash design/office/next/run.sh export` | 1 min | Only the pixels of a picture changed, at the same place and in the same shape. Needs the saved room (below) |
| **full rebuild** | `bash design/office/next/run.sh build prepare bake encode probes export` | 23 to 38 min | A shape, a place, a size, a new thing, a lamp: anything that the baked light sees |
| **preview** | `bash design/office/next/run.sh build`, then `"$BLENDER" -b design/office/next/work/built.blend --python-exit-code 1 --python design/office/next/part.py -- back` | 1 min, then some seconds | A first look at the parts `back` (bookshelf, On Air corner) and `balcony`, at `/office-next?preview=back`. No baked light: judge shape and place only. A picture of it: `shoot.mjs --query preview=back --views books`. That run ends with a warning about `uv1` and exit code 1, which means only that the light maps are missing |
| **drone** | `bash design/office/next/run.sh drone` | 30 s | The drone's model |

The full rebuild, step by step: build 1 min, prepare 3 to 6 min, bake 15 to 26 min, encode 2 to 3 min, probes 40 s, export 1 min. Start it in
the background with its output in a file. It uses the whole graphics card, so run one at a time, and no browser check beside it.
When it stops half way, start again at the step that failed. After `prepare` always run all the steps behind it, because it
lays out the light maps anew.

### The saved room

`export` opens `work/prepared.blend` and `work/bake_meta.json`. They must belong to the light maps in `static/models/world/lm/`. The
pair that belongs to the published ones is saved in `assets/room/`, so a new picture costs a minute and no bake:

```bash
mkdir -p design/office/next/work
cp design/office/next/assets/room/{prepared.blend,bake_meta.json} design/office/next/work/
```

Run `export` once before your edit. `git status` must then show no change in `static/models/world/world.glb`. A change there means
that the saved room does not belong to these light maps: do the full rebuild. `back.glb` differs
nearly each time, and only in one picture, the sheet of the books (`art_ArtBooks`): its compression is not repeatable. Restore
the file when you changed nothing in it.

### Do a full rebuild in two halves

A fault that shows after half an hour costs the half hour again. So first run what takes a minute:

1. `bash design/office/next/run.sh build`. It also writes `src/data/bookshelf.ts`. It needs Python with Pillow, because it may draw the
   sheet of the books again.
2. The preview of the part that you changed, and `npm run test:office`. Most tests read only the TypeScript side, so they find a wrong
   number now. `objects/bodies.test.ts` compares the two sides: for a thing that moved it passes only after the rebuild.
3. When both are right: `bash design/office/next/run.sh prepare bake encode probes export`.

One full rebuild covers all the recipes of a change. It ends with the export, so new pictures come along too.

### After a full rebuild

1. `npm run test:office`. When `scene/start-bytes.test.ts` fails, put the number from its message into `START_BYTES` in
   `src/data/office-world.ts`.
2. `node design/office/next/hint.mjs --light day`, then `--light night`: no line ends with `BAD`. When a bad line also has a `noise`, the
   picture changed by itself between two shots: run that object alone again with `--ids <id>`. `arkus_video` does this now and then
   on WebGL2 by night, also in the published world.
3. Look at the changed place by day and by night, and at the start: `shoot.mjs --views start,room,<place> --mode night,day`. For the
   bookshelf and the On Air corner add the view `far`: `room` does not show that half.
4. When the change shows in the four pictures of the poster (`static/office/still-*.webp`), make them again: play.md, "Make the pictures
   of the poster again". They look at the desk, the wall behind it, the window and the low shelf. The bookshelf and the On Air
   corner are not in them. This holds for a change without a rebuild too. A thing of a few pixels there does not count.
5. Commit all of `static/models/world/` together with `src/data/bookshelf.ts` and the pictures in `textures/`.
6. When the change is accepted, save the new room, then put `assets/room/` on the branch `office-inputs` (section 7, "Save new inputs"),
   because a worktree goes away with its ignored files:

   ```bash
   "$BLENDER" -b design/office/next/work/prepared.blend --python-expr "import bpy; bpy.ops.file.make_paths_relative(); bpy.ops.wm.save_mainfile(compress=True)"
   mkdir -p design/office/next/assets/room
   cp design/office/next/work/{prepared.blend,bake_meta.json} design/office/next/assets/room/
   ```

   The first line matters: a fresh file names some pictures by their full path, and in another checkout it would silently read the
   old ones.

### A trial that leaves the page's files alone

```bash
BAKE_SAMPLES=32 OFFICE_WORLD_OUT=<full path of a folder> bash design/office/next/run.sh build prepare bake encode probes export
node design/office/next/dev.mjs --port 3121 --world <the same folder>
```

It takes about 18 minutes, so it saves files and not much time. It still overwrites `work/` and `src/data/bookshelf.ts`: after it,
copy the saved room back and restore that file. `run.sh drone` ignores `OFFICE_WORLD_OUT` and always writes to `static/`.

## 4. Check

1. `npm run typecheck` and `npm run test:office` (15 s). One test alone:
   `node --test --experimental-strip-types --no-warnings <file>`.
2. The checks that the recipe names. A bare `.mjs` name means `node design/office/next/<name>`, with the server of section 2
   running. [scripts.md](changing/scripts.md) says what each one looks at, its options and how to read its output.
3. Give a check `--backend webgpu`, then `--backend webgl2`: many visitors have only the second. `close.mjs` and `ball-mean.mjs` do
   not take it.
4. Before you publish: `npm run build && npm run check:build` (2 min).

The recipes name the checks of the changed thing itself. These look at what a change can break beside it:

| You changed | Run as well |
| --- | --- |
| An entry, a name or a place in the bar, a line on the page, a button | `words.mjs layout` and `words.mjs stops`, each also with `--touch`; for a new line `words.mjs said` |
| Something solid, or something that moves, in the room | `play.mjs` and `touch.mjs` |
| A material, a shader or a light | `pixels.mjs` |
| What loads before Enter | `start.mjs --light day,night`, and `weigh.mjs` with `--light day`, then with `--light night` |
| When it is day or night, a button on the page | `clock.mjs`, also with `--size 412x915`, and `clock.mjs --part office` on the production build |
| A part that loads later, or one that can fail | `break.mjs` |

- `moon.mjs` and `busy.mjs` look for port 3140. Give them `--base http://localhost:3120`.
- `break.mjs`, `hint.mjs`, `coat.mjs --part lost,leave` and `door.mjs --input late` need `dev.mjs`. The others also run on the
  production build, with `--base`.
- `shoot.mjs --fps` measures the frame rate. Nothing else may use the graphics card then.
- The page may load about 10 MB before Enter and 60 MB in all. `weigh.mjs` prints both sums from the production build and fails for
  nothing: compare them by hand. The last local sums were 10.10 MB and 51.10 MB by day, 10.07 MB and 51.05 MB by night.
- A change that no check can judge, such as a sound or a look, needs a person.

### A script of your own

For an object that no check uses, write one into `design/office/next/work/`, as `.mjs`: `npm run typecheck` reads each `.ts` file
there, although git ignores the folder. Always open the page with `openWorld`: it blocks the
analytics, and it puts a stand-in in the place of the mouse lock. Without the stand-in a hidden browser holds the real mouse of a
Windows PC.

```js
import { openWorld, wholeWorld } from "../open-world.mjs";

const { browser, page, problems } = await openWorld({
  base: "http://localhost:3120",
  backend: "webgpu",
  viewport: { width: 1600, height: 900 },
});
await page.getByRole("button", { name: "Enter" }).click();
await wholeWorld(page);
await page.evaluate(() => {
  window.used = [];
  window.officeWorld.state.signals.on("used", (id) => window.used.push(id));
  window.officeWorld.place([0.95, 1.1, -1.4], Math.PI / 2, -0.1);
});
await page.waitForTimeout(1500);
await page.keyboard.press("e");
await page.waitForTimeout(1500);
console.log(await page.evaluate(() => window.used), problems);
await page.screenshot({ path: "design/office/next/review/browser/mine.png" });
await browser.close();
```

`place` takes the position, the heading and the pitch of the drone. This one looks at the desk display and prints
`[ 'monitor' ] []`. The empty list holds the errors of the console. To use an object without aiming at it, call
`window.officeWorld.state.signals.emit("askUse", "<id>")` in place of the key. Between two pictures of a moving thing wait for
`requestAnimationFrame`, or its shadow lags behind.

## 5. Publish and take back

1. Look at the files that you add: no full path of a PC and no personal data in a picture's metadata. The Repo is public. Names of
   files keep their upper and lower case: the server that builds the site tells them apart, Windows does not.
2. Merge into `main` and push it by name: `git push origin main:main`. Never use `--all` or `--mirror`: they would publish the branch
   `office-inputs` (section 7). The workflow "Deploy to GitHub Pages" checks, builds and publishes in about 7 minutes. It does not
   run `npm run test:office`: run it before you push.
3. Open the live page in a private window: Enter works, the change shows, and the console has no error.

Browsers keep the files of the world for 10 minutes, and their names stay the same. A visitor who comes back in that time after a full
rebuild can see new shapes with old light. A reload after the 10 minutes shows the right one.

**Take back**: `git revert <commit>` and push. A commit that holds the code, the files in `static/models/world/` and
`src/data/bookshelf.ts` together comes back in one step. Bring back the old `assets/room/` too: the branch `office-inputs` has it in its
history.

## 6. Make this page replace `/office`

Both offices stay, and both are in search results (Fadee, December 2026). These steps are for the day when Fadee asks again for one
office at `/office`. Do them in one commit. They were tried in full while `/office-next` was still out of search results. Steps 2
and 4 changed after that.

1. Move the page: `src/pages/office-next/index.tsx` and its CSS module go to `src/pages/office/`. Delete `src/pages/office.tsx` and
   `src/pages/office.module.css`.
2. In the moved page set `creditsHref="/office/credits"` and the picture `/img/og/office.png`. Ask Fadee for the title and the
   description: search engines show them.
3. In `src/components/OfficeCredits/index.tsx` the credits of the flyable office become the only ones: `flies` is always true.
4. Forward the old address. `git show 8ac38170:src/components/ForwardTo/index.tsx` is a component that did this before, and keeps the
   query. `src/pages/office-next/index.tsx` returns `<ForwardTo to="/office" />`, and `src/pages/office-next/credits.tsx` returns
   `<ForwardTo to="/office/credits" />`. It carries a `noindex` tag, and such a page leaves the sitemap by itself. In
   `scripts/check-build.mjs` move `/office-next` from `officesInSearch` to `officesOutOfSearch`, and let the rule about a sentence read
   `office/index.html`.
5. The menu needs one link to `/office`, not two. Ask Fadee which icon it gets, 🏢 or the drone, and take the other item out of
   `docusaurus.config.ts`. When the drone goes, delete `static/img/drone.svg` and `.navbar__drone` in `src/css/custom.css` too.
   Follow in `DESIGN.md`, "Navigation".
6. `design/office/next/dev/main.tsx` imports the page: change the path there.

Check: `npm run typecheck`, `npm run build && npm run check:build`. Then open `/office-next?utm_source=x` on the production build. It must
land on `/office?utm_source=x` and show Enter. Then start `dev.mjs` and run `play.mjs`.

Afterwards:

- The share picture `static/img/og/office.png` shows the old room. In `scripts/og-cards.mjs` give the card `office` the `scene` of the
  card `office-next`, and make it again.
- The code of the old page can go in a second commit: `src/components/OfficeScene/`, `static/models/office/`, the list of its files
  in `scripts/check-build.mjs`, and the packages `@react-three/*` and `postprocessing`. Keep what the flyable office still
  imports: `baked-material`, `scene-boundary`, `clock-light`, `diegetic/spring`, `diegetic/playground-die` and
  `diegetic/wall-time-calendar`. Also keep `src/data/office-scene.ts`, `static/office/`, `static/basis/` and `design/office/v2/`. This second part is not tried.

**Back again**: `git revert` of that commit.

## 7. Inputs that `main` does not hold

A rebuild needs downloads and saved files that are too large for `main`, or that nobody may pass on. They stand on the branch
`office-inputs`, at the same paths. This branch exists only in the Repo on Fadee's PC, and a fresh clone does not have it.

**Never push `office-inputs`.** The Repo is public, and the branch holds pictures of others. A plain `git push` from it fails on purpose
(`branch.office-inputs.pushRemote`), but a push that names it still works. So push `main` alone, by its name.

This gets what a full rebuild and an export need, about 170 MB, and puts the saved room in its place. Run it from the root of any worktree:

```bash
git archive office-inputs design/office/v2/assets design/office/next/assets/{room,bonsai-pine_bark,bonsai-Moss002} | tar -x
mkdir -p design/office/next/work && cp design/office/next/assets/room/* design/office/next/work/
```

Get another folder of the tables in the same way when its recipe needs it. The whole branch has 950 MB. Take the files out with
`git archive`, not with `git checkout office-inputs -- <folder>`: that would also put them into the next commit of `main`.

The branch also holds what a rebuild of the older `/office` starts from: `built.blend`, `prepared.blend`, `bake_meta.json` and the baked
light in `design/office/v2/bake/work/`.

### Save new inputs

```bash
git worktree add <a new folder outside of the Repo> office-inputs
mkdir -p <that folder>/design/office/next/assets/room && cp design/office/next/assets/room/* <that folder>/design/office/next/assets/room/
git -C <that folder> add design && git -C <that folder> commit -m "chore(office): <what is new>"
git worktree remove <that folder>
```

Leave out saved web pages, keys and tokens. Pages of a shop hold the session and the internet address of the visitor.

### For every `build` and `export`

| Folder | Size | What it is, author, licence | Get it again |
| --- | --- | --- | --- |
| `v2/assets/polyhaven/` | 44 MB | wood, plaster, linen, the wall clock, two skies: Poly Haven, CC0 | `python design/office/v2/fetch_assets.py` |
| `v2/assets/sketchfab/` | 66 MB | keyboard, mouse, headphones, DJ deck, die, Raspberry Pi, gamepad, soccer ball, Dragon Ball, the older bonsai: one author each, CC BY 4.0, named in `v2/ASSETS.md` | `python design/office/v2/fetch_sketchfab.py <file with a Sketchfab API token>`. Only Fadee has a token. Keep that file outside of the Repo |
| `assets/bonsai-pine_bark/` | 7 MB | bark: Poly Haven, CC0 | by hand from https://polyhaven.com/a/pine_bark (1k, JPG), as `diff.jpg`, `disp.jpg` and `ao.jpg` |
| `assets/bonsai-Moss002/` | 14 MB | moss: ambientCG, CC0 | by hand from https://ambientcg.com/view?id=Moss002, with the same three names |

`build` does not stop when a Sketchfab model is missing: it puts a plain stand-in there. Look for `STANDIN_` in the names of the
scene's objects, or compare the pictures.

### For some recipes

| Folder | Size | What it is, licence | Get it again | Needed for |
| --- | --- | --- | --- | --- |
| `assets/room/` | 38 MB | the saved room of the published light maps, made by `prepare` and `encode` | a full rebuild | export |
| `assets/books/` | 84 MB | covers, spines and logos from publishers and shops, rights with the publishers | `books/<id>.json` and `v2/ASSETS.md` name the sources | drawing one of the twelve present books again |
| `assets/books/make/` | under 1 MB | the scripts that drew the 24 pictures in `textures/books/` from the folder above, own work | nowhere else | the same: `python design/office/next/assets/books/make/<a, b or c>/build.py <id>` |
| `assets/natural-earth-110m/` | 1 MB | outline of the land: Natural Earth, public domain | link in `v2/ASSETS.md` | the globe: `back_textures.py globe`, or without a name of a step |
| `assets/nasa-svs-4720/` | 123 MB | colour and height of the moon: NASA media guidelines | https://svs.gsfc.nasa.gov/4720. Save `lroc_color_16bit_srgb_4k.tif` as `lroc_color_4k.tif`, and `ldem_16.tif` | the picture of the moon |
| `assets/betrayal-tiles/wizards-rules-pdf/`, `cmyk/`, `svg/` | 125 MB | rules of the board game with its room tiles: Avalon Hill, all rights reserved | `parts/room_tiles.py` downloads and cuts them. It needs `pdfimages` and `pdftocairo` (poppler) on the `PATH`, and the colour profile `RSWOP.icm` of Windows | the room tiles beside the die |
| `v2/assets/betrayal/`, `exit/`, `tsuro/` | 1 MB | photos of the game boxes, rights with the publishers | `v2/make_textures.py` downloads them | the art of a game box |

### Reference only

No script reads these. They are for looking and must never ship.

| Folder | Size | What it is | Source |
| --- | --- | --- | --- |
| `assets/strip/` | 110 MB | photos of the Las Vegas Strip, mostly Wikimedia Commons, one licence each | lists of sources, licences and the research on rights: `assets/strip/notes/` |
| `assets/betrayal-tiles/`, the other folders | 60 MB | photos and pages of the same game | not written down |
| `assets/nasa-svs-4851/` | 120 MB | star map: NASA | https://svs.gsfc.nasa.gov/4851 |
| `assets/balcony/`, `balcony-thumbs/` | 7 MB | bricks that were not chosen: Poly Haven, CC0 | https://polyhaven.com/a/brick_wall_001, `factory_brick` |
| `assets/youtube-QhwqGWq72rc/` | 2 MB | the still of the On Air film, rights with the channel | the same picture is in git as `textures/onair/video-still.jpg` |

Git ignores the folders `work/`, `review/browser/` and `review/looks/`. They hold only what the scripts make again. Delete them
when you need the space, after "After a full rebuild", step 6.

## 8. What Fadee chose

Ask before you change one of these. The recipes say how to change them.

- **Place**: the balcony stands at a made-up place, and the city is an invented arrangement of the Las Vegas Strip. No name of a hotel,
  a street or a direction, no logo and no hint at a real address stands in code, texts, credits or commits.
- **Moon**: one very large moon, about 283 px wide in a picture 1080 px high, that keeps its size.
- **Weather**: a visit by night starts in the rain. Then the sky clears and the moon comes out. By day few clouds, each of them whole.
- **Welcome sign**: its own words and the mark of its maker. No landmark, sign or ball becomes a logo, an icon, a headline or goods.
- **Great ball**: own pictures only. No face, no eye, no sports ball, no advert, no grey ball with one curved line.
- **Iron tower**: it glitters at night, for 10 seconds in every 47, and stands in steady lamps between. No turning beam.
- **Neon**: invented shapes without letters.
- **Music**: the fountain show, the DJ deck and the dragon play own music, in F, and the water has its own dance.
- **Sound**: on by default. The page remembers the switch.
- **Skins**: once unlocked they stay unlocked in that browser. The dragon opens six, five goals open the soccer skin.
- **Day and night**: on both pages the light follows the visitor's own clock and date, and changes at dusk and at dawn. A press of the button
  counts for the rest of that visit. `/office-next` shows the right light from its first picture on. No location, and nothing stored.
- **Party**: once in a visit, after the fifth goal. It never covers a control.
- **Light**: nothing flashes more than three times in a second.
- **Phones**: speed and heat stay as they are. The download stays at about 10 MB before Enter and 60 MB in all.
- **Memory**: the browser keeps four facts (`README.md`). A fifth one is Fadee's decision, and so is any count of visitors.
- **Books**: the standard US edition. The page gives no opinion and no quote about a book. It links to Fadee's own notes.
- **QR code** on the contact badge: it stays as it is.
- **Credits**: each work of somebody else has its credit on the page. A new one needs its entry in `src/data/office-credits.ts` and in
  `v2/ASSETS.md`.
- **Title**: "Fly the office studio", on the start screen and as the name of the link in the menu. The icon of that link is the drone.
- **Name**: "office studio", never "studio office", in each text that one sees or hears. The link to `/office` is "3D Office Studio".
- **Both offices** stay, `/office` as it is, and both are in search results. The two credits pages stay out of them.

## 9. When something looks wrong

| What you see | Why |
| --- | --- |
| Light and shadow lie beside the furniture, or whole walls are too bright | The room in `work/` and the light maps do not belong together. See "The saved room" |
| `export` stops with "Image '…' failed to load" | `v2/assets/polyhaven/` is missing |
| A script stops at `ne_110m_land.geojson` | `back_textures.py` ran without the name of a step, so it also draws the globe. Name the step, or copy `assets/natural-earth-110m/` |
| A plain grey thing stands where a model was | The Sketchfab model is missing, and the build made a stand-in |
| Blender ended well, but nothing changed | A command without `--python-exit-code 1` before `--python` hides an error of the script |
| A dark shape stays on the wall when a thing moves away | The mover needs a place in `NO_SHADOW` in `world.py` |
| A new model is black in the baked light | Its faces point inward: turn the order of its points around |
| The picture went black | One pixel is infinite or not a number: run `pixels.mjs` (`README.md`, "Rules that the code cannot show") |
| The picture stops for a moment when a thing appears | Its material was not compiled aside, or it brings a new light or shadow (`README.md`) |
| An object shows no green hint | A material made by hand lacks `outputNode = levels.hint.shown`, or `body` names no mesh |
| Two flat faces flicker | They lie too close. In the city keep 6 cm, on the towers of the row 3.2 m |
| A check fails only sometimes | The PC was busy: checks wait fixed times. Run the failed line alone before you look for a fault |
| "Target crashed", code -1073741819 | `timeout` stopped the run in git-bash. Give it more time |
| `dev.mjs` builds again in the middle of a check | A unit test or `tsc` read the source files. Run them before or after |
| A check waits for another browser | At most three browsers draw at once, or as many as `OFFICE_BROWSERS` says. A stopped run frees its place by itself. `break.mjs` keeps one open while it starts the next: with `OFFICE_BROWSERS=1` it waits forever |
| `pixels.mjs` names one `BROKEN` view on WebGPU | About one view in 1,000 has such a pixel, and the page draws it black. Run it again: a new fault shows in many views, or in the same one each time |
