# The scripts: options, output, limits

Look up one script here. [CHANGING.md](../CHANGING.md), section 4, says which check a change needs, section 2 shows how to take a
picture, and section 3 how to rebuild. The scripts stand in `design/office/next/`. A bare name such as `play.mjs` means
`node design/office/next/play.mjs`, from the root of the Repo.

| You look for | Section |
| --- | --- |
| The test server, `openWorld` | "Servers and helpers" |
| A picture, the frame rate, broken pixels, the culling | "Pictures" |
| A check of the flight, of objects and panels, of the page, of the city and the balcony | "The flight", "Objects and panels", "The page", "The city and the balcony" |
| Time and size of the start | "Speed and size" |
| A step of the rebuild, a picture for a model | "Blender and textures" |

**How an entry is written.** `--size 1280x720` stands with its default. `--shots <folder>` has no default. "Any server" means `dev.mjs`,
or the production build with `--base`.

## What all checks share

| Option or variable | Meaning |
| --- | --- |
| `--base http://localhost:3120` | The server. The default is another port in `weigh.mjs` (3000), `moon.mjs` and `busy.mjs` (3140) |
| `--backend webgpu` | `webgpu` or `webgl2`. `shoot.mjs` and `start.mjs` take a list, and their default is both. `close.mjs` always draws both. `ball-mean.mjs` always takes WebGPU |
| `--shots <folder>` | Writes pictures there. Without it a check writes none |
| `PLAYWRIGHT_MODULE` | The folder of an installed Playwright. Without it the scripts look for `playwright` in `node_modules`, and the Repo does not have it there |
| `OFFICE_BROWSERS` | How many browsers may draw at once, over all runs on the computer. The default is 3: with more the graphics card runs out of memory |

- **Exit code 1**: a check failed, the console of the page has an error or a warning, or the script stopped. An entry says where this is
  different. Most checks print one line for each check, `pass` or `FAIL`, with the measured value in brackets.
- An option that a script does not know stops it. Only `close.mjs` ignores it without a word.
- `open-world.mjs` blocks the analytics and plays the mouse lock inside the page, for every check.
- A run that stops after 60 s while it waits for `[data-backend="webgpu"]` got WebGL2 from the browser, or no world at all.
- The browser starts with `--use-angle=d3d11`, which only Windows has.
- `books.mjs`, `pixels.mjs`, `ball-mean.mjs` and `clock.mjs` read TypeScript files, so they need Node 22.18 or later. With an older Node 22 put
  `NODE_OPTIONS=--experimental-strip-types` before the command.

## Servers and helpers

### `dev.mjs`

`dev.mjs --port 3120 --world <folder>`

Serves `/office-next` alone, without Docusaurus. It builds again after each edit; reload the page to see it. Each port has a build of
its own, so several servers can run side by side.

- `--world`: takes the files of `/models/world/` from this folder where it has them, and the others from `static/`.
- `/preview/` serves `work/preview/`, where `part.py` writes.
- It does not check types. The modules in `dev/stubs/` take the place of the layout, the links, the title and the colour mode, so
  the real page (`npm start`, `npm run build`) stays the reference.
- The test page has three globals that the real page lacks: `officeObjects` (every object), `officeThree` (three.js and TSL) and `officePage`
  (`leave()` and `visit()`: away from the page and back without a new load). A check that uses one needs this server.

### `open-world.mjs`

A module, not a command. `openWorld({...})` opens the page with `?debug`, waits until Enter works, and returns `browser`, `page`,
`problems` (errors and warnings of the console) and `readyMs`. `wholeWorld(page)` waits until the second light and all parts show.

| Option of `openWorld` | Meaning |
| --- | --- |
| `base`, `backend`, `viewport`, `dpr` | server, renderer, window, pixels per point |
| `query` | words added to the address: `features=use`, `preview=back` |
| `context` | goes to Playwright's `newContext`: touch, less motion |
| `clock` | the local time at which the visit starts, `"2026-12-21T16:50"`. Without it the visit starts at night. `window.setClock("...")` moves the clock later. Only `Date` changes: timers run as they are |
| `coat` | what the drone wears since the last visit. Every skin is open then |
| `firstLight` | holds back all that follows the first picture |
| `lateLight` | gives each light map so many ms later, as on a slow line: then the shaders are ready before the light |
| `uncapped` | no limit of the frame rate |
| `before` | a function that gets the empty page, for routes and scripts of your own |
| `ready: false` | does not wait for Enter |

### `free-mouse.mjs`

A module. `keepMouseFree(page)` puts the stand-in for the mouse lock into a page or a browser context. `openWorld` calls it. A script that
starts a browser of its own calls it before it goes to a page.

### `room-mirror.mjs`

A module. `roomMirror(page, night)` captures what the room mirrors. For each of the six sides it says how many pixels are broken and how
bright the side is. `pixels.mjs` and `coat.mjs` use it.

## Pictures

### `shoot.mjs`

`shoot.mjs --views start --mode night --backend webgpu,webgl2 --size 1600x900 --dpr 1 --wait 900 --query "" --at <spot> --use <id> --ui --first --fps`

Flies to places and takes a picture of each, or measures the frame rate. Any server.

| Option | Meaning |
| --- | --- |
| `--views` | a list of names from `VIEWS` in the script. `corner` flies there with keys, to a place where the headlight is close to two walls |
| `--at name:x,y,z,yaw,pitch` | any other spot, in metres and radians, in place of `--views`. It can stand several times |
| `--mode night,day` | the light |
| `--use <id>` | asks for an object before the picture |
| `--wait` | ms between the arrival and the picture |
| `--ui` | keeps the buttons and panels, and also writes `<backend>_enter.png` |
| `--first` | the start of a visit: the small light maps, without the bonsai, the bookshelf part and the balcony. It has one light, the first in `--mode` |
| `--fps` | writes no picture. It lifts the limit of the frame rate and prints the median and the slow frames (`p95`), then the size of the canvas and the graphics card |

Writes `review/browser/<backend>_<mode>_<view>.png`, with `_first` at the end for `--first`. Exit code 1 means a problem in the console: the
script does not judge a picture.

### `stills.sh`

`PLAYWRIGHT_MODULE=<folder> FFMPEG=ffmpeg SHOOT=design/office/next/shoot.mjs bash design/office/next/stills.sh http://localhost:3120`

Makes the four pictures of the poster, `static/office/still-<night|day>-<wide|tall>.webp`, on WebGPU with the graphics of a desktop.
[play.md](play.md), "Make the pictures of the poster again", says when. Any server.

- `FFMPEG` needs libwebp.
- In the wide picture the text of the poster stands on the left, in the tall one below the drone. So the camera places leave room there,
  and the tall picture loses the ceiling.
- The script goes on when `shoot.mjs` fails, and then takes the pictures of an older run from `review/browser/`. Read its whole output.

### `pixels.mjs`

`pixels.mjs --views 600 --seed 1 --light <night|day>`

Draws random views and looks for pixels that are infinite or not a number, before the bloom spreads them. Then it looks at the six sides of
the room's mirror. The views stand in the room, on the balcony, in each box of the open air and on the way of the show's eye while the
fountains play, half of them in rain. Any server.

- `--views` counts for each light. Without `--light` it does night and day. The same `--seed` gives the same views.
- `BROKEN` fails. `bright` is a value over 2,000: it is listed and does not fail. The line names the place of the camera and the mesh that the
  pixel belongs to. At most 14 lines for each light show.

### `window.mjs`

`window.mjs --shots <folder>`

Looks through the window from 16 places on both sides. Each picture must be the same with and without the culling of
`scene/into-window.ts` and `outside/through-window.ts`. It does this by night and by day, on arrival and after some flights in and out.
Any server.

- A line fails when 0.05 % of the pixels differ. It names the meshes that are missing.
- The sky moves between two pictures. A pixel counts only when it lies outside the range of the pictures before and after it.

### `close.mjs`

`close.mjs --base http://localhost:3120 --shots <folder>`

Looks at the window frame, the plaster, the stone and the wood from as near as the eye gets, on both renderers. A surface whose pixels are not
blended breaks into squares. Any server.

- A hard step is a difference of more than 12 of 255 between two neighbours in a row. A line fails when the two renderers differ by more
  than 0.12 % of all neighbours.
- The window stays at 900 x 720 with `tier=desktop`. A larger one can get a smaller picture on a busy computer, and the count changes.

## The flight

### `play.mjs`

`play.mjs --query ""`

Plays with real keys and a real mouse: keys before Enter, flight, the held mouse and a drag, the walls of the room, the ball, a goal, the
headlight and the tail light, the places of the seven Dragon Balls, day and night. Any server. The light maps come 4 s late here, as on a
slow line.

### `touch.mjs`

`touch.mjs --device "Pixel 7" --query ""`

Flies with several fingers at once: the stick, the look, the buttons, taps on the ball, a turn of the phone. Nothing may scroll, zoom or
select, and every target has 44 px. Any server.

- `--device` takes each name that Playwright knows, such as `"Pixel 7 landscape"`.
- `--device laptop` has a mouse and a touch screen. It makes only its own short checks.

### `rail.mjs`

`rail.mjs --part out,hover,back,gap,wall,edges,mute,calm --log <file.json> --shots <folder>`

Flies over the balcony's rail and through the open air, and reads place and speed in every frame. Any server.

| Part | What it flies |
| --- | --- |
| `out` | over the rail, without and with boost: one push each, seen and heard |
| `hover` | to and fro on the line of the rail: no row of pushes |
| `back` | into the room at full speed |
| `gap` | between two houses |
| `wall`, `edges` | straight at a wall, and at each edge of the air |
| `mute` | the push with the sound off |
| `calm` | less motion: the same speed, and the camera stays |

`--log` keeps every frame. `--shots` makes one strip of nine pictures of the push, only in the part `out`.

## Objects and panels

### `hint.mjs`

`hint.mjs --light night --ids <id,id> --to design/office/next/work/hint --query "" --changes`

Measures the green light on the objects and writes sheets of each one, at rest and with the light. [room.md](room.md), "The tests that look
at it", says how to read a line. Needs `dev.mjs`, also with `--ids`.

- `--light` is `night`, `day` or `rain`. Without `--ids` it takes every object.
- Up to four objects get large pictures. More of them share a sheet.
- `--changes` writes one more picture for each object: each change 16 times as strong, and changes beside the object in red.
- A line is also `BAD` when fewer than 60 pixels of the object show. Up to 60 changed pixels beside the object are allowed, more for a
  large one: the mask misses the tips of the bonsai's needles, and the smoothing of the edges follows a line that meets the object.

### `books.mjs`

`books.mjs --input <mouse|free|keys|touch> --shots <folder>`

Chooses, opens and closes each of the twelve books, from the arrival view and from a hover before its row. `mouse` is the held mouse, `free`
the free one. Without `--input` all four run side by side, and each prints its lines when it ends. Any server.

### `badge.mjs`

`badge.mjs --size 1280x720 --shots <folder>`

The pine must leave the whole contact badge free in the views Contact and Apps. The tree counts as the solid that its needles sweep in a
full turn. The check fails when a line from the camera to the badge has less than 4 mm of air. Any server.

### `badge-steps.mjs`

`badge-steps.mjs --by E,click,prompt,panel,places,tap,tapPrompt --size 1280x720 --calm --shots <folder>`

Each use of the contact badge is the right step: front, QR code, front. Then Escape hangs it up. Any server.

- `--by`: the key, a click on the badge, a click on the prompt, the button of the panel, the bar of places, a tap on the badge, a tap on the
  prompt. The two taps always have a phone's window.
- `--calm` asks for less motion.

### `pad.mjs`

`pad.mjs --query ""`

The landing pad: the flight, the ring, the seven colours by their measured light, the take-off, and the stronger boost to the end of its 30
seconds. Any server.

### `pad-bar.mjs`

`pad-bar.mjs --device phone,sideways,desktop --shots <folder>`

The bar with "Take off" stays at the bottom of the panel, over the full width, and each coat scrolls and takes the focus clear of it. A
locked skin says in view why it stays off. It looks at 14 windows, some with the notch and the home bar of a phone, first with every skin
locked and then with all open. The numbers are the edges of the boxes in page pixels. Any server.

### `skins.mjs`

`skins.mjs --hand mouse --calm --refuse --shots <folder>`

The skins are locked at first. Five goals open the soccer skin and the seven Dragon Balls the six others. They stay open on the next visit.

- `--hand`: `mouse`, `keys`, `touch`, or `voice` (software that presses a control by its name).
- `--calm` asks for less motion. `--refuse` is a browser that stores nothing.
- Any server. On the production build it prints `skip` for the two skins that do not load.
- The run stops itself after 150 s with `STOPPED: too long`.

### `coat.mjs`

`coat.mjs --part color,skin,refused,full,lost,leave --skin galaxy --shots <folder>`

The coat of the last visit is on the drone from the first picture on. It reads every frame, and the pixels of the first one.

| Part | What happens |
| --- | --- |
| `color`, `skin` | chooses a coat and loads the page again |
| `refused` | coats that this browser may not wear, unknown ones, a blocked storage |
| `full` | a full storage |
| `lost` | the file of the skin does not come, or never ends. Needs `dev.mjs` |
| `leave` | the visitor leaves and comes back while the file is on its way. Needs `dev.mjs` |
| `mirror` | each skin at the start leaves the room's mirror whole: the drone hangs right at the eye that captures it. It runs only when you name it, and only here `--skin` takes a list |

### `party.mjs`

`party.mjs --part play,solid,waits,sound,calm,touch,again --light night --shots <folder>`

The party for the fifth goal and the trophy, with a real ball in the net. Each part is a visit of its own, about 40 s long. Any server.

| Part | What it looks at |
| --- | --- |
| `play` | five goals, the flashes in each second, the pace of the frames, the light afterwards, no second party |
| `solid` | the drone and the ball fly into the trophy and get away |
| `waits` | the dragon and the fountain show go first |
| `sound` | the crowd follows the sound switch. Nothing plays through the speakers |
| `calm` | a visitor who asked for less motion |
| `touch` | two phone windows: the word covers no button, not the drone and not the line of news |
| `again` | the next visit starts without the trophy |

## The page

### `clock.mjs`

`clock.mjs --part poster,first,dusk,hands,dragon,buttons --size 1280x720 --shots <folder>`

Day and night by a clock that the script sets, and the focus of the buttons. Any server.

| Part | What it looks at |
| --- | --- |
| `poster` | noon, midnight, a minute before and after dusk and dawn in June and December, two time zones in the south, and a poster that stays open over dusk |
| `first` | the start screen and the world by day and by night: only the small light maps of that light come first, no frame shows the other one, and the start screen keeps its brightness while the other light arrives |
| `dusk` | a page that stays open over dusk and dawn, and a press of the button that holds through both |
| `hands` | the clock runs through the second of dusk: the hands of the wall clock never leave the real time |
| `dragon` | dusk and dawn pass while the dragon flies |
| `buttons` | after a click or a tap on each button, a place and a thing in its list, Space climbs and presses nothing |
| `office` | `/office` by day, over dusk and after a press. It runs only when you name it, and needs the production build |

### `words.mjs`

`words.mjs <part ...> --touch --shots <folder>`

The lines that the page writes over the view. Name at least one part: without one, or with a name that it does not
know, the script checks nothing and ends with 0. Any server.

| Part | What it looks at | `--touch` |
| --- | --- | --- |
| `layout` | each line in many windows, with nothing open, with a list and with a panel: it touches nothing and stays in the window | yes |
| `stops` | at each stop, with its own list and with a list twice as long: one line, two lines with the keys, and the label | yes |
| `corner` | the buttons at the top at their fullest, by night and by day | yes |
| `welcome` | low windows before Enter: each word can be reached | yes |
| `said` | what a screen reader hears, and the key hints beside a line | no: it stops |
| `empty` | 6, 8 and 7 right after Enter: the word is there at once and stays until the part shows, no label comes before its object, and a part that fails says so | no effect |

- `--shots` works in the four parts that take `--touch`. `layout` writes the line of the fifth goal in each window, the
  line about the dragon's skin in two windows, and the others only when they fail.
- `meets nothing, because it is not there` means that the line was missing, not that it was free.
- `layout` measures all windows while the line of the fifth goal shows, which is 9 s. On a busy computer, or with more windows, the last ones
  fail with that sentence.

### `break.mjs`

`break.mjs --only <case,case>`

What a visitor meets when something goes wrong. Without `--only` all cases run. Needs `dev.mjs`. Only the four cases with `leave` in their name
fail for an error in the console.

| Case | What goes wrong |
| --- | --- |
| `leave`, `leaveCompiling`, `leaveFlying`, `leaveAgain` | the visitor leaves while the files load, while the shaders compile, soon after Enter, three times in a row. Nothing may go on after that, and the memory may not grow |
| `retry`, `decoder`, `use` | a file, the decoder of the light maps, or the code of a feature drops two times. `use` also takes it away for good |
| `offline`, `code`, `pictures`, `day` | the world's file, its code, the pictures of the monitor, or one light map of the balcony never comes |
| `late`, `lateTwice`, `lateClick`, `lateTap`, `lateClock`, `lateShow`, `lateNever` | the visitor asks for the other light before it is here, by night and by day. In `lateShow` a show begins meanwhile |
| `lost`, `frame`, `feature`, `buildings` | the graphics device is lost; a frame, a feature, a listener or an object throws; two buildings do not compile |
| `refused` | the browser gives neither the mouse nor sound |
| `focus` | where the keyboard's focus goes after a panel |

## The city and the balcony

### `balcony.mjs`

`balcony.mjs --sizes 1280x1250,1600x900,2560x1300,412x915,915x412,3840x950 --shots <folder>`

At each thing on the balcony the drone and the camera hover outside, clear of the house. It asks for the city view from five starts, and for
the lantern, the tiny door and the show's button from the stop. Any server.

- A window that is less than 480 px high or wide is a phone. Each window has a browser of its own.
- `room` is the free air around the camera and must be over 0.04 m. A camera that is pressed against a wall has 0.025 m.
- For the city view nothing may stand within 1.2 m in the part of the picture that the panel leaves free.

### `door.mjs`

`door.mjs --input <keys|mouse|touch|calm|pad|away|late> --query <words> --shots <folder>`

Knocks at the tiny door and follows the visit: the leaf, the camera, the lamp and the drone. Without `--input` all seven run side by side.
Any server.

- `calm` asks for less motion. `pad` lands on the landing pad first, which has a camera of its own too. `away` knocks in passing.
- `late` gives the code of the door late. On the production build it prints `skip`.
- `--query preview=balcony` shows the balcony that `part.py` built alone.

### `show.mjs`

`show.mjs --part <early|start|ways|focus|shapes|phone> --memory`

The fountain show, as a visitor starts and leaves it. `--part` takes one name. Without it all six run, about a minute each. Any server.

| Part | What it looks at |
| --- | --- |
| `early` | a press before the water exists, also while the other light is on its way, and a show that does not load |
| `start` | the press, the way there, the end by itself. No frame after the press may last over 50 ms |
| `ways` | each way out, then ten more starts. `--memory` prints what the graphics card holds after each way out |
| `focus` | a start in the bar of places, by mouse and by keyboard |
| `shapes` | the panel, the dragon, a click, less motion |
| `phone` | a tap, and the whole lake in an upright window |

### `moon.mjs`

`moon.mjs --base http://localhost:3140 --windows wide,large,upright,side --shots <folder>`

Turns the view and measures the moon in finished pictures, alone and beside the great ball. Neither may change by a tenth over the middle
80 % of the width. Any server.

- The four windows are 1600x900, 1920x975, 824x1830 and 1830x824.
- `rays` says at how many places the script found the rim. Under 40 the line fails: something cuts the disc off, and its size means nothing.

### `ball-mean.mjs`

`ball-mean.mjs --base http://localhost:3120`

Prints the mean light of each picture on the great ball, as the table for `MEANS` in `outside/ball-program.ts`. It checks nothing: read the
line `problems` at the end, because the exit code stays 0. Any server.

## Speed and size

### `start.mjs`

`start.mjs --rounds 3 --most 70000 --coat white --light night --backend webgpu,webgl2`

The seconds until Enter, and the five longest shaders that the visitor waits for. Any server.

- `--coat white,galaxy`: what the drone wears since the last visit, one after the other. A skin compiles with the first picture.
- `--light day,night`: the light of the clock at the start, one after the other.
- Exit code 1 means a fragment shader of more than `--most` characters. Only WebGL2 shows the text of a shader, so a run with `--backend webgpu`
  alone checks none. An error in the console does not count.
- Only surfaces count. A shader that fills the whole picture is not in the list.
- The seconds depend on the computer. Compare them only with another version on the same quiet one.

### `weigh.mjs`

`weigh.mjs --base http://localhost:3000 --coat white --light <night|day>`

Adds up what the server sends before Enter and in all, by kind. It needs the production build, because `dev.mjs` sends the code as it is. It
fails for nothing: section 4 of `CHANGING.md` has the limits. With another `--coat` the file of that skin counts before Enter.

### `busy.mjs`

`busy.mjs --base http://localhost:3140 --tier desktop --held 45`

Holds up each frame by `--held` ms for 6 s, two times. The full picture must be back within 25 s each time. Any server.

- It prints a line each time the drawn picture changes: the width of the canvas, the part of it that is drawn, and the `ease`.
- `the picture never got smaller` means that the busy time changed nothing, so the run says nothing about the way back.
- Only the desktop tier can pass (play.md, "Change the graphics of a kind of device").

## Blender and textures

`$BLENDER` is the variable of `CHANGING.md`, section 1. Python means the command `python` with Pillow and numpy.

### `run.sh`

`BAKE_SAMPLES=256 bash design/office/next/run.sh <step ...>`

Runs the steps that you name, and all of them in this order without a name. It stops at the first one that fails. Without `BLENDER` it takes
Blender 5.3 from its usual folder in Program Files. `BAKE_SAMPLES` is the number of samples for each light map; `encode` takes the noise
out. `OFFICE_WORLD_OUT=<absolute folder>` sends the finished files there, except those of `drone`.

| Step | Reads | Writes |
| --- | --- | --- |
| `drone` | nothing | `drone.glb` |
| `build` | `assets/` and `textures/` of `v2/` and of this folder, `books/` | `work/built.blend`, `src/data/bookshelf.ts`. When a source of it is newer also `textures/back/books.png`, which needs Python with Pillow. The other pictures of `back_textures.py` need their own command |
| `prepare` | `work/built.blend` | `work/prepared.blend`, `work/bake_meta.json` |
| `bake` | both | `work/exr/` |
| `encode` | `work/exr/`, `work/bake_meta.json` | `lm/*.ktx2`, and the limits of the light into `work/bake_meta.json` |
| `probes` | `work/prepared.blend`, and those limits | `probes.bin` |
| `export` | `work/prepared.blend`, and those limits | `world.glb`, `back.glb`, `balcony.glb`, `bonsai.glb` |

### `world.py`

`run.sh` calls it for each step. By hand it can do a part of one:

`"$BLENDER" -b <blend file> --python-exit-code 1 --python design/office/next/world.py -- <step and options>`

| Step and options | Blend file | What it does |
| --- | --- | --- |
| `look [views] [modes] [samples]` | `work/built.blend` | quick pictures of the built room without a bake, as `review/browser/cycles_<view>_<mode>.png`. Views: `desk,under,room,window,far`. Modes: `night,day`. Samples: 48. Without options it takes all. It needs an OptiX graphics card |
| `bake --samples 256 --atlases <a,b> --modes <a,b>` | `work/prepared.blend` | some of the light maps, or all without these lists. Without `--samples` it takes 1,024. Atlases: `room,far,furniture,wall,props,movers,back,books,balcony`. Modes: `day,night,led,backlight,spill`. `encode` reads all of them, so the others must come from the same `prepare` |
| `probes [samples]` | `work/prepared.blend` | 512 samples without the option, also in `run.sh`: `BAKE_SAMPLES` does not reach it |

### Other Blender scripts

They take the place of `world.py` in the command above.

| Script and options | Blend file | What it does |
| --- | --- | --- |
| `part.py -- <back or balcony>` | `work/built.blend` | the preview of one part, `work/preview/<part>.glb` (`CHANGING.md`, section 3) |
| `parts/bonsai.py -- --out <folder>` | none: `--factory-startup` | grows the tree alone ([room.md](room.md), "Change the bonsai"). Without `--out` it writes to `work/bonsai/pine` |
| `charts.py` | `work/prepared.blend` | looks for two charts on the same place of a light map, and stops with the names of the objects. `prepare` does this by itself |

### Pictures for the models

| Command | Reads | Writes |
| --- | --- | --- |
| `python design/office/next/parts/back_textures.py [books] [card] [globe] [prints] [sign]`. Without a name: all five. The fonts come from `C:/Windows/Fonts` | `books`: `books/*.json`, `textures/books/`. `card`: `cover.png` of the talk in `docs/Talks/`. `globe`: `assets/natural-earth-110m/`. `prints`: `textures/onair/video-still.jpg` | `textures/back/books.png`, `globe.png`, `prints.png` (the still, the slate, the landing pad, the radio dial, the leaves) and `sign.png`. `card`: `static/img/showcase/talk-startup-week-2019.webp` and `textures/onair/startup-week-print.png` |
| `python design/office/next/parts/room_tiles.py`. It needs poppler and `RSWOP.icm` (`CHANGING.md`, section 7) | the rules in `assets/betrayal-tiles/`; it downloads and cuts only what is missing | `textures/tiles/room_tiles.png` |
| `python design/office/next/parts/balcony_stone.py` | nothing | the travertine in `textures/balcony/textures/travertine/` |
| `python design/office/next/parts/balcony_textures.py` | nothing | `textures/balcony/small.png` |
| `<Blender's folder>/5.3/python/bin/python.exe -I design/office/next/sky_pictures.py` | `assets/nasa-svs-4720/` | `static/models/world/sky/moon.webp` |
| `python design/office/next/montage.py <out.jpg> <columns> <width of a cell in px> <picture ...>` | the pictures | one sheet with the pictures side by side, to compare them |

## When you write or change a script

- After Enter the page holds the mouse, and the stand-in sends each click of Playwright to the world. Call `document.exitPointerLock()` before
  you click a button of the page. The stand-in also keeps the mouse when you press Escape; a real browser lets it go.
- Playwright does not press a control with `aria-disabled`. To try a locked one, click its place on the screen (`pick` in `skins.mjs`).
- To lift one of several fingers, send `touchMove` without it. `touchEnd` lifts the fingers that it lists (`lift` in `touch.mjs`).
- Wait for a change in the world, not for a time: the first pictures after Enter are slow. Measure seconds of the world with
  `levels.time`. A frame moves it by 0.05 s at most, so on a busy computer it runs slower than the clock on the wall.
- Copy the canvas in the same step that draws it, before the browser shows the frame. Later the copy can be empty.
- After a change of the weather or the light, wait two frames before you read a picture. The materials read the sky once in a frame.
- `asMask` in `hint.mjs` must not wait while the mask's materials are on. An object that gets its reaction in that moment finds the wrong
  material, or loses its own.
