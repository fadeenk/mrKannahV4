# The room: recipes

`../CHANGING.md` says how to set up, what **export**, **preview** and **full rebuild** mean, and how to run a check. The paths here are
short in the way of its table.

What holds for every rebuild of the room:

- **export** reads each picture again from the disk. Three pictures are packed into the model and need the full rebuild: the DJ
  deck, the keys of the keyboard and the older bonsai.
- The preview of `back` also writes the real `src/data/bookshelf.ts`. Restore that file when you drop the change.
- The scripts in `v2/` also make the room of `/office`. That page keeps its files until somebody runs `v2/bake/run.sh`. A change for
  this page only goes into `world.py`: `_LOWER` and `HEADPHONES_TURN` there are examples.
- `v2/make_textures.py` has no steps. It downloads its sources and writes everything, also pictures in `static/office/` that `/office`
  shows. Run `git status` after it, and restore every picture that you did not want to change.

## Books on the shelf

`src/data/bookshelf.ts` and `textures/back/books.png` are generated. Change what they are made from.
In that file `rest` is the turn of a book. A book without a turn stands upright with its front cover to the room.

### Give a book a better picture

The book keeps its size.

- **Edit**: replace `textures/books/<id>_front.png` or `<id>_spine.png`. The rules for the pictures stand below.
- **Rebuild**: `python design/office/next/parts/back_textures.py books`, then **export** (1 min).
- **See**: key 7, then point at the book and press E.
- **Check**: `node design/office/next/books.mjs --backend webgpu`.

### How the two pictures must look

- Both are 1024 px high. The build takes this number from `SOURCE_PX` in `parts/back_books.py`.
- Front: width = book width / book height x 1024.
- Spine: width = book thickness / book height x 1024. Example: `atomic-habits_spine.png` is 126 x 1024.
- The spine stands upright: the top of the picture is the top of the standing book. The lettering of an English book is turned a
  quarter to the right, so it reads from the top down.
- The picture shows only the cover or only the spine: no background, no shadow, no edge of the pages.
- The build stretches a picture of another shape without a warning, because `size_mm` gives the shape on the shelf.

Where they come from:

- Front: the picture of that edition from the publisher or a shop, cut and scaled to the size above.
- Spine: a picture from the publisher or a shop. When there is none, draw it: the colours and the lettering of the cover, author and
  title in the order of the real spine. A photo of a private person is only for looking.
- Take the facts from two sources that agree on title and author, and the size from the publisher's or a shop's page of that ISBN.
- Look at the original cover beside your front, and at the source of the spine beside your spine, letter by letter.
- Keep the sources and the script that draws the spine: put them into `assets/books/<id>/` and `assets/books/make/` on the branch
  `office-inputs` (`../CHANGING.md`, section 7). The scripts that drew the present twelve are there too.

### Replace a book on the shelf

- **Edit**
  1. Write `books/<new-id>.json`. Copy `zero-to-one.json`. The build reads `title`, `author`, `size_mm`, `format`,
     `page_colour` and `cloth_colour`. A `format` that contains "hard" makes a hardcover. `page_colour` is the edge of the paper,
     and `cloth_colour` the board or the back cover where nothing is printed. The other keys record the sources: `thickness_kind` is
     "listed" or "computed" from the pages, and the `kind` of the spine is "photo" or "rebuilt".
  2. Add `<new-id>_front.png` and `<new-id>_spine.png` to `textures/books/`.
  3. In `parts/back_books.py` put the new id into `ROWS`, in the place of the old one.
  4. In the same file look for the old id in `NAMES`, `NOTES` and `MANGA`:
     - `NAMES`: title and author for the page, when the facts file has a longer wording.
     - `NOTES`: path of the notes page. With it the verb is "Read" and the panel links to the notes. Without it: "Take out".
       The notes page of the old book stays on the site.
     - `MANGA`: the binding is on the right, and the book stands in the list "Manga and art books".
  5. Delete the JSON and the two pictures of the old book.
  6. Change the credit: the entry with `kind: "book"` in `TRADEMARK_ART` (`src/data/office-credits.ts`), and the table "Books on
     the shelf" in `v2/ASSETS.md`. Each `sourceUrl` must be unique, because the page uses it as the React key.
  7. Put the new id into the tests (see "Every place that counts or names the books").
- **Rebuild**: full rebuild (about 30 min), in two halves (`../CHANGING.md`, section 3). `build` draws the sheet of all covers and
  writes `bookshelf.ts`. Then run `use/company.test.ts` and `use/framing.test.ts`: they need no new model, and `company.test.ts` is the
  one that a new book breaks.
- **See**: key 7. Press E at the shelf robot for the list. Step through the books with X. E takes a book out, and the button "Show the
  spine" turns it. `shoot.mjs --use book-<id> --ui` shows only the cover: for the spine use a script of your own (`../CHANGING.md`,
  section 4) that clicks this button.
- **Check**: `use/company.test.ts`, `objects/bodies.test.ts`, `use/framing.test.ts`, then `books.mjs` (up to 5 min for each backend).
- **Watch out**
  - The mesh, the object, its panel, its hint and the shelf list follow `bookshelf.ts`. They need no edit.
  - No test sees a book that stands inside a lamp or a bookend. Look at the shelf (`shoot.mjs --views books`).
  - Commit `bookshelf.ts` and `static/models/world/back.glb` together. `bodies.test.ts` fails when they differ.
  - The page repeats two numbers of the build. `TALL` (1.55) and 0.37 in `objects/back/library.ts` stand in `in_the_hand()` too.

### Add a book

Do the steps of "Replace a book on the shelf", with a new entry in `ROWS`.

- `ROWS` has three boards, given by their height in metres. The entries of a board go from left to right.
- `pose` is `face` (cover to the room), `stand` (spine to the room) or `lean` (spine, tilted onto the book before it).
- `x` starts at that place in metres. `gap` leaves air before the book. `y` puts a `face` book on an easel, that far behind the
  front edge.
- Keep the order of the entries equal to the order on the shelf. The tests read the page data as the reading order.
- Room is short. `UPRIGHTS` and `furnish()` in `parts/back_shelf.py` place what stands beside the books:

| Board (height) | Things beside the books, by their x |
| --- | --- |
| 1.608 | globe 2.864, bookend 3.262, brass sphere 3.505, plant 3.690, jar 3.795 |
| 1.248 | bookend 2.958, lamp 3.600, hourglass 3.782 |
| 0.888 | landing pad 2.959, bookend 3.226, robot 3.755 |

- The bookend on the right of a row moves with the last book. The other things do not move.
- All covers share one atlas. One more book makes every cover a little less sharp. The build stops when they do not fit.

### Remove a book

Take its entry out of `ROWS`, `NAMES`, `NOTES` and `MANGA`. Delete its JSON, its pictures and its credit. Change the tests.
Then do the full rebuild.

### Every place that counts or names the books

| Place | What it holds |
| --- | --- |
| `use/company.test.ts` | the count 13 (twelve books and the robot) in two tests, `books[11]` as the last book, the list of all ids in reading order, and single books by id: the thinnest spine, neighbours, books at the ends of a row |
| `books.mjs` | the list comes from the page data, but the script names `myth-of-the-goddess`, `world-mythology`, `elegant-puzzle`, `your-money-or-your-life`, `ready-player-one`, `atomic-habits`, `how-to-win-friends` and `parasyte-1` (the one before the last). One line asks for a piece of two ids: `/elegant|money/` |
| `changing/scripts.md` | "each of the twelve books" in the entry of `books.mjs` |
| `src/data/office-credits.ts`, `v2/ASSETS.md` | one entry for each book |

When a named book leaves, choose one with the same role. The roles are "thinnest spine", "two neighbours", "cover to the room".

The test "the width of the thinnest spine decides, and the edge between two neighbours does not flicker" needs two neighbours with less
than 1 mm of air between them. No other pair stands so close. With a book of another thickness or binding the air can grow to 2 mm, and
the test fails. Then give the right one of the two `"gap": 0` in `ROWS`.

---

## Board games on the shelf under the window

The boxes are in `world.glb`. The scripts in `v2/` build them.

### Change the art of a box

- **Edit**: the box pictures are `v2/textures/TsuroBox.png`, `ExitCabinBox.png`, `ExitPharaohBox.png`, `ExitAdventBox.png`,
  `betrayal_lid.png` and `betrayal_side.png`. `v2/make_textures.py` makes them from the publisher's photos (`tsuro_atlas`,
  `exit_atlas`, `exit_advent_atlas`, `betrayal`). Change the source there. Keep the layout of the atlas: `TSORU_UV`, `EXIT_UV`
  and `EXIT_ADVENT_UV` in `v2/props.py` cut the lid and the side out of it. For a new address delete the old photo in
  `v2/assets/betrayal/`, `v2/assets/exit/` or `v2/assets/tsuro/` first: the script downloads only what is missing.
- **Rebuild**: `python design/office/v2/make_textures.py`, then **export** (1 min).
- **See**: key 5, then look at the lower shelf.
- **Check**: `shoot.mjs --views shelf`.
- **Watch out**: `make_textures.py` writes far more than this picture (see the top of this file).

### Change the text of a game

- **Edit**: the name beside the drone is the second argument of `game(...)` in `objects/play/index.ts`. The list in the panel is
  `FAVORITE_BOARD_GAMES` in `src/data/office.ts`, which `/office` shows too. The panel itself is `objects/play/games-panel.tsx`.
- **Rebuild**: none.
- **See**: key 5, point at a box, press E. Every box throws the haunt die and opens the same panel.
- **Check**: `npm run typecheck`.

### Move a box

- **Edit**
  1. The place is in `v2/layout.py`: `BOARDGAME` (Betrayal), `TSORU`, `EXIT_CABIN`, `EXIT_PHARAOH`, `EXIT_ADVENT`, `DIE`.
  2. Follow with `at`, `half` and the view of the box in `objects/play/index.ts`.
  3. For Betrayal, Tsuro, the die or the room tiles also change the numbers of the next list.
- The numbers that belong together:
  - `BEDROOM`, `LARDER` and `STACK` in `parts/room_tiles.py` place the tiles. `ROOM_TILES` in `objects/play/room-tiles.ts` repeats
    them, so that the die bounces off the tiles. `TILES` in `v2/layout.py` counts only for `/office`.
  - `objects/play/room-tiles.test.ts` has copies of the Tsuro box, the die's place and the shelf's floor.
  - The last test of `use/company.test.ts` has copies of the Tsuro box and the die.
- **Rebuild**: full rebuild (about 30 min). It stops with an error when the tiles touch a box, the die or the shelf (`layout_errors()`).
- **See**: key 5.
- **Check**: `room-tiles.test.ts`, `bodies.test.ts`, `framing.test.ts`, `company.test.ts`.
- **Watch out**: a used box tips by about 5 degrees (`TIP`, `TIP_BACK` in `objects/play/games.ts`). At 7 degrees Betrayal touches Tsuro, and
  no test sees it. Boxes that stand nearer to each other can tip less.

### Add a board game to the shelf under the window

Both halves of the lower shelf are full. Take a box out first, or make room for the new one.
Copy the lines of `exit_cabin` at each step.

- **Edit**
  1. Choose an id with at most one underscore. The page removes only the first one when it looks for the mesh.
  2. `v2/make_textures.py`: make the atlas picture `v2/textures/<Name>Box.png`.
  3. `v2/layout.py`: add its place.
  4. `v2/props.py`: call `game_box(...)` with the object name `Game_<Name>`. `exit_cubby()` is the example.
  5. `v2/bake/prepare.py`: add `"Game_<Name>": "<id>"` to `HL_KEYS`. Add `("HIT_<id>", ("Game_<Name>",), <yaw>)` to the list in
     `add_hits()`. The first gives the box a mesh of its own. The second gives the page its middle and its size.
  6. For `/office`: the lists in `v2/bake/check.py` (`SHELF_ITEMS`, `HL_KEYS`, `HL_ZONES`, `HL_EXACT`, `GAME_MATS`), and `hit_zone()` in
     `v2/export_glb.py`. `TEX_PX` in that file gives the picture of the box its size: 256 px without an entry.
  7. `objects/play/places.ts`: add the id to `GAME_IDS`.
  8. `objects/play/games.ts`: add the id to the list of boxes in the constructor of `Games`.
  9. `objects/play/index.ts`: add `game("<id>", "<name>", at, half, /_HL<id without underscore>_/, view)`.
  10. `src/data/office.ts`: add the name to `FAVORITE_BOARD_GAMES`.
  11. Credit: an entry with `kind: "game"` in `TRADEMARK_ART` (`src/data/office-credits.ts`), and "Third-party art" in `v2/ASSETS.md`.
- **Rebuild**: `make_textures.py`, then the full rebuild (about 30 min).
- **See**: key 5.
- **Check**: `bodies.test.ts`, `framing.test.ts`, `start-bytes.test.ts`, `hint.mjs --ids <id>`.
- **Watch out**
  - `kind: "game"` shows the credit on the credits pages of `/office` and `/office-next`. `kind: "tile"` shows it only on the second.
  - A box within reach of the die also needs a block in `readTable()` in `games.ts`. Without it the die rolls through the box.

To remove a game, undo each of these steps. Then do the full rebuild.

---

## Pictures and frames on the walls

Four frames hang over the desk: `patent_sound`, `patent_meeting`, `techcrunch`, `coolcompanies`. Two hang in the On Air corner:
`techalley` and `startup_week`. Read `PRODUCT.md`, "Copy and Proof Rules", before you change a text or a picture.

### Change the text of a frame

- **Edit**
  - Panel text of the four frames and of `techalley`: the entry in `RECOGNITION` in `src/data/showcase.ts`. The site's own pages
    and `/office` show the same entry.
  - Panel text of `startup_week`: `objects/back/talk-panel.tsx`. Its words are the words of the talk's own page in `docs/Talks/`.
  - Name beside the drone: `frame(...)` in `objects/play/index.ts`, or `name` in `objects/back/stage.ts`.
- **Rebuild**: none.
- **See**: key 3 or key 6, then E.
- **Check**: `npm run typecheck`.

### Change the picture in a frame over the desk

- **Edit**
  1. Put the new file into `static/img/showcase/`.
  2. Name it in four places: `art` in `FRAMES` (`v2/layout.py`), `PICTURES` (`objects/play/content.ts`), `image.src` in `RECOGNITION`
     (`src/data/showcase.ts`), and `src/components/OfficeScene/diegetic/showcase-frames.ts` for `/office`. With the old file name this
     step falls away.
  3. `/showcase` shows a small copy: make a new `recognition-...-thumb` picture beside the file, and correct `thumb`, `width` and `height` (the
     size of the small one) and `alt` in the same entry of `RECOGNITION`.
  4. After the rebuild copy `v2/textures/frame_<id>.png` to `static/office/showcase/frame-<id>.png`: `/office` shows that copy, and no
     script writes it.
- **Rebuild**: `python design/office/v2/make_textures.py`, then **export** (1 min). The first command sets the picture on its mat and
  writes `v2/textures/frame_<id>.png`. Restore the other pictures that it writes.
- **See**: key 3.
- **Check**: use the frame once. `recognitionIn()` throws when no entry of `RECOGNITION` ends with the name in `PICTURES`.
- **Watch out**: `WALL_RECOGNITION` in `src/data/office.ts` leaves out the entry of 2014. A frame for it would find nothing.

### Change a picture in the On Air corner

The frame there takes the exact shape of the picture. There is no spare mat.

- **TechAlley cover**: replace `static/img/showcase/recognition-techalley-2022.jpg`. The build reads this file directly.
  Same shape (1100 x 1424): `run.sh export`. Another shape: change `MAGAZINE` in `parts/back_stage.py`, then see "Move a frame".
  `/showcase` and `/office` show it too: steps 3 and 4 of the recipe above, after `python design/office/v2/make_textures.py`.
- **Startup Week card**: replace `docs/Talks/San Diego Start Up Week 2019/cover.png`. Then run
  `python design/office/next/parts/back_textures.py card`. It writes the picture of the panel
  (`static/img/showcase/talk-startup-week-2019.webp`) and the print of the frame (`textures/onair/startup-week-print.png`).
  Same shape (1800 x 945): `run.sh export`. Another shape: set `CARD_PX` in `back_textures.py` to the new ratio before you run
  `card`, or the picture of the panel comes out squeezed, and no check sees it. Then change the ratio `CARD` in `back_stage.py`
  and see "Move a frame". (`CARD` in `back_textures.py` is the path of the picture.)
- **Check**: `objects/back/layout.test.ts` compares the frame of the talk with the shape of `cover.png`.
- **Watch out**: `PRINT_WHITE` in `back_textures.py` makes the white of the print darker than white. Keep it, or the drone's lamp
  burns the card out.

### Move a frame over the desk

- **Edit**
  1. `FRAMES` in `v2/layout.py` holds the middle (`y`, `z`), the size (`w`, `h`) and the mat (`margin`).
  2. `_LOWER` in `world.py` moves `techcrunch` and `coolcompanies` for this world only. Change those two there.
  3. Follow with the numbers of `frame(...)` in `objects/play/index.ts`: `[0.02, z, -y]` and `[w, h]`.
- **Rebuild**: full rebuild (about 30 min).
- **See**: key 3.
- **Check**: `bodies.test.ts`, `framing.test.ts`.
- **Watch out**: one hidden Dragon Ball has its spare place on a frame of this wall (`HIDING_PLACES` in `hunt/places.ts`).

### Move a frame in the On Air corner

- **Edit**: `hanging()` in `parts/back_stage.py` computes the screen and both frames from `MIDDLE`, `TOP`, `WIDE`, `GAP`, `BAR`,
  `MAT`, `FILM`, `CARD` and `MAGAZINE`. Change those. Then write the results into `SCREEN`, `TALK` and `COVER` in
  `objects/back/layout.ts`: `at` is `[x, z, -y]`, `half` is half of depth, height and width. Move the hover place in `STAGE_VIEWS` by the same
  distance as its frame.
- When `MIDDLE` moves, the sign and the lamp's aim move with it: correct `SIGN` and `LAMP_AIM` in `layout.ts` too. No test sees
  `LAMP_AIM`. With the old one the beam in the air points beside the pool of light.
- **To swap the two frames**: no constant says which one hangs on which side. Turn the signs at `MIDDLE` in what `hanging()` returns.
- **Rebuild**: full rebuild (about 30 min). Look first with the preview.
- **See**: key 6.
- **Check**: `layout.test.ts` (even gaps, the talk on the left and the cover on the right, the sign over the middle and clear of the
  block), then `bodies.test.ts` and `framing.test.ts`. After a swap change the sides in `layout.test.ts`.
- **Watch out**
  - `layout.test.ts` reads only the TypeScript side. `bodies.test.ts` compares that side with the model.
  - The view of the film is tilted up, so that a phone still shows the ON AIR sign under its top buttons. The sign hangs so high that
    the line beside the drone covers none of its letters on arrival. Look at both in a tall, narrow window too.
  - A frame's mat ends where the frame begins. A mat that goes on under the frame shows a dark edge.

### Add or remove a frame over the desk

- **Edit**
  1. `v2/layout.py`: the entry in `FRAMES`.
  2. `objects/play/places.ts`: `FRAME_IDS`.
  3. `objects/play/content.ts`: `PICTURES`.
  4. `objects/play/frame-panels.tsx`: one exported component for each frame.
  5. `objects/play/index.ts`: the line `frame(...)`.
  6. `src/data/showcase.ts`: an entry in `RECOGNITION` with an `image`.
  7. `LAYOUTS` in `src/components/OfficeScene/diegetic/showcase-frames.ts`, and the picture in `static/office/showcase/`, for `/office`.
- **Rebuild**: `make_textures.py`, then the full rebuild (about 30 min).
- **See**: key 3, then E at the frame.
- **Check**: `bodies.test.ts`, `framing.test.ts`, `hint.mjs --ids <id>`.
- **Watch out**
  - `patent_sound` is the `object` of the place Showcase in `objects/places.ts`. If you remove it, name another one there.
  - `/office` reads the same `FRAMES`. `world.py` drops `techalley` from them for this world. Use the same line to drop another.
  - An id may have at most one underscore, as for the games.

---

## Films

### Replace the film on the On Air wall

The wall shows a still. E opens the panel beside the view, and the film plays there from YouTube.
It starts at once, but not for a visitor who asked for less motion. It starts without sound when the visitor's sound is off.

- **Edit**
  1. `objects/back/video-panel.tsx`: `VIDEO` (the YouTube id), `TITLE`, the `note` (channel and date) and the sentence with the length.
     A film that the site already shows has its id, title and date in `src/data/showcase.ts`: import them from there.
  2. `textures/onair/video-still.jpg`: the new still, 1280 x 720. YouTube has it at `https://i.ytimg.com/vi/<id>/maxresdefault.jpg`, and
     the films of the site have theirs in `static/img/showcase/`.
  3. `video()` in `parts/back_textures.py`: the short title, the channel and the length, which it draws onto the still.
  4. `objects/back/stage.ts`, entry `arkus_video`: `name`. Keep the `id`.
  5. `objects/places.ts`, place `onair`: `about`, when the text no longer fits.
  6. Credit: the entry with `kind: "video"` in `TRADEMARK_ART`, and "Video still in the On Air corner" and "Video links" in
     `v2/ASSETS.md`. For a film of Fadee's own, take out that entry and its paragraph in `src/components/OfficeCredits/index.tsx`: it
     says that the still belongs to somebody else.
  7. Search the old title and the old id in `src/` and `design/`. The guide names them too.
- **Rebuild**: `python design/office/next/parts/back_textures.py prints`, then **export** (1 min).
- **See**: key 6, then E. While the panel is open, the ON AIR sign burns and the still gets brighter.
- **Check**: `shoot.mjs --use arkus_video --ui`, then play the film by hand with the sound on. A script can look too: the player is
  an `iframe`, and the `currentTime` of the `video` in it must grow (`../CHANGING.md`, "A script of your own").
- **Watch out**
  - `video()` paints over the top and the bottom 86 px of the still (`STILL_BAR`) and writes its words there. The present still has
    black bars in those places. A still without bars loses that part of its picture: let `video()` choose which 548 rows show.
  - The build does not notice a new still. Only the command above makes the new print.
  - `FILMS` in `sound/index.ts` holds the id `arkus_video`, so that the room goes quiet for the film. A new id must go in.
  - Keep `<Film>` as the last thing in the panel, because its player holds a dozen stops for the Tab key. `Film`
    (`objects/play/film.tsx`) keeps the choice of sound that it began with: with `soundWanted()` at each render, key M would give the
    player a new address, and the film would start again.
  - Title, channel, date and length come from the film's own page. Invent nothing. For MeetingHero.ai the title and the date of the
    site win over YouTube's (`PRODUCT.md`, "Copy and Proof Rules").

### Change what the desk display shows

- **Edit**
  - The apps and their films are `MONITOR_APPS` in `src/data/office.ts`. It takes them from `PROJECTS` and the recordings in
    `src/data/showcase.ts`. `/office` and the showcase pages use the same data.
  - A film from `static/` (`recording`: `src`, `poster`, `label`): the display in the world shows the same frames as the panel.
    `Recording` in `objects/desk/screen-panel.tsx` hands its player over through `recording.ts`, and `screen.ts` copies the frames.
  - A film from YouTube (`youtubeId`, `youtubePoster`): the browser does not let the page copy its frames, so the display keeps the
    poster. The panel tells the sound through `film-plays.ts`, and the DJ deck goes quiet.
  - `objects/desk/screen-art.ts` draws the page around the film. It repeats the look of
    `src/components/OfficeScene/diegetic/display-os.tsx`, the display of `/office`. Change both.
- **Rebuild**: none.
- **See**: key 2, then E, then choose an app.
- **Check**: `npm run typecheck`, then look at the display by day and by night.
- **Watch out**
  - `YouTube` in `screen-panel.tsx` has the name MeetingHero.ai written into its `title` and `aria-label`.
  - At rest the display shows two pictures of `/office`'s live page: `static/office/screen-day.webp` and `screen-night.webp`. They
    count in `START_BYTES`. They are screenshots of `display-os.tsx` in a window of 1280 x 720 at 1.5 pixels per point, so
    1920 x 1080 px. No script in the Repo makes them.

### Change the film of the Raspberry Pi

- **Edit**: the link in `PLAYGROUND_ITEMS`, item `arduino`, in `src/data/office.ts`. The panel reads the YouTube id from that link.
  Also change `VIDEO_TITLE` in `objects/play/pi-panel.tsx`, and "Video links" in `v2/ASSETS.md`.
- **Rebuild**: none.
- **See**: key 5, then the Raspberry Pi.

---

## Move an object

- **Edit**: change the Python side, then every TypeScript number in its row below. The general rule:
  - `at` and `half` of the object: a tight box that starts just above what the object stands on. A bigger one takes the focus from its
    neighbours.
  - `body.box`, when the object has one.
  - `view`: where the drone hovers while the panel is open.
- **Rebuild**: full rebuild (about 30 min). For the part `back` or `balcony` look first with the preview.
- **See**: the number key of its place.
- **Check**:
  - `bodies.test.ts`: the meshes touch the box, with a tolerance of 3 cm.
  - `framing.test.ts`: the drone has air at `view`, and the object is in the window.
  - `never-stuck.test.ts` and `hunt/places.test.ts`.
  - `hint.mjs --ids <id>` in the browser.

The tables below record the numbers that stand in Blender and in the page. Move each one by the same distance as the object. Then
search the old numbers in `src/components/OfficeWorld/` too: the tests see only some of them.

### What moves together: the On Air corner

Python side: `parts/back_stage.py`.

| Python | TypeScript that must follow |
| --- | --- |
| `MIDDLE`, `TOP`, `WIDE`, `GAP`, `BAR`, `MAT`, picture shapes | `SCREEN`, `TALK`, `COVER`, `STAGE_VIEWS` in `objects/back/layout.ts`, for `MIDDLE` also `SIGN` and `LAMP_AIM`; `BORDER` in `layout.test.ts` is `BAR + MAT` |
| `SIGN` | `SIGN` in `layout.ts` |
| `LIGHT`, `AIM`, `LENS` | `LAMP_AT`, `LAMP_AIM`, `LENS` in `layout.ts`; `body.box` of `stage_light` in `objects/back/stage.ts` |
| `SPREAD` (64, the full angle) | `OUTER` (32, the half angle) in `objects/back/stage-light.ts` |
| `RADIO` | `podcasts` in `stage.ts`: `at`, `half`, `body.box`; `STAGE_VIEWS.radio` |
| `TABLE` | the radio stands on it; `TABLE_X` in `party/trophy-place.ts`; `NOOKS` in `sim/nooks.ts`; hidden ball 3 in `hunt/places.ts` |
| `SEAT` | `NOOKS` in `sim/nooks.ts` |
| `X0` (edge of the riser) | `STAGE_X` in `sim/goal.ts` |
| `Stage_Key` in `lamps()`: `power` (62 W), `colour` | `ON_THINGS` x `IDLE` in `objects/back/stage-light.ts` (1.9 x 0.4), about 82 W for each 1.0 of the product, and `WARM`, the same colour. The light maps hold the lamp at `IDLE`, and the page adds only what is above it: with other numbers the wall jumps when the visitor turns the lamp up |

`stage-light.ts` finds what it lights by material names (`LampStage`, `LampOpal`, `LampStrip`, `LampTally`, `Art_OnAirScreen`,
`Art_OnAir`, `Art_RadioDial`) and inside a fixed box around the corner. A renamed material or a thing outside the box stays dark.
It tells the letters of the ON AIR sign from the glass by their blue: in `sign()` of `parts/back_textures.py` keep the blue of the glass
under 60 and the blue of the letters over 170, of 255. After an edit there run `python design/office/next/parts/back_textures.py sign`:
`build` draws only the sheet of the books again.

### What moves together: the bookshelf

Python side: `furnish()` in `parts/back_shelf.py`.

| Thing | TypeScript that must follow |
| --- | --- |
| Robot | `bookshelf` in `objects/back/shelf.ts`; `robot` in `use/company.test.ts` |
| Landing pad | `PLATE_AT` in `objects/back/landing-plan.ts`; `BAY` in `objects/back/landing-ring.ts` |
| Colours of the robot | `PAINT` in `objects/balcony/tiny-shapes.ts` |
| Books | nothing: `bookshelf.ts` follows by itself |
| Plant (`fig_tree`) | the second entry of `NOOKS` in `sim/nooks.ts`, which keeps the ball out of the gap behind it. No test sees a mistake there |

A new material on the robot also needs its name in the `DYN_robot` line of `MOVERS` in `parts/back.py`.

### What moves together: the desk, its wall and the low shelf

Python side: `v2/layout.py`. `/office` reads it too. To move a thing only here, change it in `world.py`, as `_LOWER` does. For the bonsai
that is not enough: `SPOT` in `parts/bonsai.py` reads the place before `world.py` changes it, so correct `SPOT` too.

| Python | TypeScript that must follow |
| --- | --- |
| `BINDERS`, `CARD_STAND`, `PINBOARD` | the numbers of `binder(...)`, `engagement(...)`, `quote(...)` in `objects/desk/index.ts` |
| `MONITOR` | `monitor` and `SCREEN_VIEW` in `objects/desk/index.ts`; `COMPUTER` in `sound/room-tone.ts`; the place `apps` in `objects/places.ts` |
| `LANYARD`, `PEG_RAIL` | `HOOK`, `STRAP`, `DROP` in `objects/desk/badge-swing.ts`; `badge` and `BADGE_VIEW` in `objects/desk/index.ts` |
| `CALENDAR` | `wall_calendar` in `objects/play/index.ts` |
| `CLOCK` | `wall_clock` in `objects/play/index.ts`; `CLOCK` in `sound/room-tone.ts` |
| `DJ` | `deck` in `objects/play/index.ts`; `DECK` in `sound/deck.ts`; in `objects/play/deck.ts` the places of platters, pads, meters and buttons, from `PLATTERS` to `TOP`, and the heights in the calls of `flat(...)` below them |
| `PI` | `pi` in `objects/play/index.ts`; the two status lights in `objects/play/pi.ts`: `POWER_AT`, `ACTIVITY_AT`, and `FACE` when the board turns |
| `DRAGONBALL` | `dragonball` in `objects/play/index.ts`; `RISER` in `objects/play/dragon-ball.ts` is the top of the oak riser; `ON_SHELF` in `hunt/places.test.ts` |
| `BONSAI`, `BONSAI_BASE` | `bonsai` in `objects/play/index.ts`; `PLINTH`, `PLINTH_RADIUS` in `objects/play/bonsai.ts`; `MIDDLE` in `scene/leaves.ts` |
| `DESK`, `CREDENZA` | `TABLE_TOPS` in `src/data/office-world.ts` (the light, and the slope that keeps the ball out of a gap) |
| `WINDOW` | `WINDOW`, `WINDOW_GAP` in `src/data/office-world.ts` |
| `SASH_UP` in `world.py`: how far the lower sash is up | `max` of `WINDOW_GAP` and the second box of `AIRSPACE` in `src/data/office-world.ts`. No test compares them: under a lower sash the drone flies through the wood |
| `DEPTH` in `world.py`: the length of the closed room | `ROOM` in `src/data/office-world.ts`; 4.49 in `sim/nooks.ts` and `hunt/places.test.ts`; `WALL_X` (4.489) in `parts/back_stage.py` |
| the size of a binder, a card, a pinned card or the badge in `v2/build_office.py` | the sizes of the pages that the code draws on them, in `objects/desk/`: `SIZE` and `PAGE` in `binder.ts`, `COVER_MM` and `PAGE_MM` in `binder-art.ts`, `ENGAGEMENT_MM`, `TAB_MM` and `PIN_MM` in `card-art.ts`, `TAB` in `card.ts`, `BADGE_MM` in `badge-art.ts`, the `size` of the cards in `index.ts`. `SLIDE` in `binder.ts` stays longer than a binder is deep, or it touches its neighbour when it turns |

`parts/room_backs.py` models the back of the display and the cables with fixed numbers. Correct them when the display or a
thing with a cable moves. Change the cables only there: it takes away the four that `add_cables` in `world.py` makes. The numbers in
`_monitor_lamp` are fitted, so that the wall behind the display gets the light of v2's lamp in spite of the new shell. Fit them again
when the shell changes.

### Watch out

- Six Dragon Balls hide at fixed points (`HIDING_PLACES` in `hunt/places.ts`). Each drops from its point onto what stands
  below. When you move furniture, look where the ball lies now. No test sees a ball that hangs out of its hiding place.
- Things with less than 0.15 m of air between them become one group for X and Z (`TOGETHER` in `use/company.ts`).
  A moved object can join a group or leave one.
- `VIEWS` in `shoot.mjs` and the places in `objects/places.ts` are fixed points too.
- The house, the goal and the trophy have pairs of their own (`README.md`, "How the parts fit").

---

## Words

`PRODUCT.md`, "Copy and Proof Rules", comes first. A change of words needs no rebuild, with one exception: the
title, author, verb and list of a book.

### The name and the verb of an object

- **Edit**: `name` and `verb` in the entry of the object.

| Objects | File |
| --- | --- |
| Binders, cards, quotes, monitor, badge | `objects/desk/index.ts` |
| Low shelf, frames over the desk, calendar, clock, bonsai, ball | `objects/play/index.ts` |
| On Air corner | `objects/back/stage.ts` |
| Robot and books | `objects/back/shelf.ts`; titles, notes and lists come from `ROWS`, `NAMES`, `NOTES`, `MANGA` in `parts/back_books.py` |
| Landing pad | `objects/back/landing-object.ts` |
| Balcony | `objects/balcony/index.ts` |

- Two verbs change with the state: the badge (`BADGE_STEP` in `objects/desk/badge-side.ts`) and the deck (`verb` reads `deckPlays`).
- For the title or the author of a book, run `python design/office/next/parts/back_textures.py books` after the edit, then the preview
  of `back` (2 min). It writes `src/data/bookshelf.ts` without a bake.
- One name serves four places: the line beside the drone, the button in the bar, the screen reader and the name of the dialog.
  The bar joins verb and name, so "Watch" and "Advance with Arkus" must read well together.
- **See**: the number key of the place, then the line beside the drone and the bar at the bottom.
- **Check**: `words.mjs layout` and `words.mjs stops`, each also with `--touch`.
- **Watch out**: `badge-steps.mjs` looks for "Contact badge" and the words of `BADGE_STEP`.

### The words in a panel

- **Edit**: the entry's `Panel` names the file. Build the text from the parts in `ui/panel-kit.tsx`.
- Look first where the text comes from. Many panels only show shared data: `src/data/office.ts`, `src/data/showcase.ts`,
  `src/components/CaseStudy/registry`, `src/data/card-contact.ts`, `src/data/podcasts.json`. A change there reaches other pages.
- What must stay in view at the bottom goes into `PanelFoot`.
- **See**: use the object. Look also in a narrow window, where the panel lies over the view.
- **Check**: `npm run typecheck`, `shoot.mjs --use <id> --ui`.
- **Watch out**: the size of the panel stands in several places, because the drone takes its place before the panel is there to measure.
  Change them together: `27rem`, `48vw`, `760px` and `56svh` in `ui/object-panel.module.css`, `--panel` in `styles.module.css`, `SHEET`,
  `WIDTH_REM` and `SHEET_SHARE` in `ui/object-panel.tsx`, the media query in `ui/places-bar.module.css`, and `coveredIn` in
  `use/framing.test.ts`.

### The lines on the page

| Line | Where |
| --- | --- |
| Welcome, the line about the mouse, the lines about the day, the night and what did not load | `src/components/OfficeWorld/index.tsx` (`LATER_LIGHT`, `THINGS_LOST` and the text in the JSX) |
| List of keys (H) and of finger moves | `KEYS` and `FINGERS` in `ui/key-hints.tsx` |
| Label of a place, what a screen reader hears on arrival, the name while it loads | `label`, `about`, `comes.name` in `objects/places.ts` |
| What a screen reader hears about the things of a place | `ui/places-bar.tsx` |
| The line beside the drone | `ui/prompt.tsx` |
| Loading and failure of a place | `ui/loading-news.tsx` |
| Fountain show | `ui/show-news.tsx` |
| A panel that did not load | `ui/object-panel.tsx` |
| What a screen reader hears at the landing pad | `ui/landing-news.tsx` |
| The word of a goal, the message about a new skin | [play.md](play.md), "Change the party" and "Change how a skin unlocks" |
| The page without the world | `ui/poster.tsx` |

- **See**: `?poster=slow`, `unsupported`, `load` or `stopped` shows the poster's texts.
- **Check**: `words.mjs layout`, `stops`, `corner`, `welcome`, `said` and `empty`. [scripts.md](scripts.md) says what each of them looks at.
- **Watch out**
  - `words.mjs` looks for some texts word by word, such as "The daylight did not load" and "On Air corner did not load".
    Search for the old words in `design/office/next/*.mjs` before you change them.
  - `key-hints.tsx` says "1–8". The range must follow the number of `PLACES`.
  - `words.mjs` depends on two times in `index.tsx`: `layout` measures all its windows while one line shows (`NEWS_MS`, 9 s), and `said`
    waits 9.4 s for the key hints to go (`HINT_MS`, 9 s).

---

## A new object that the visitor can use

Decide first how to make it:

| | Made in code | Modelled in Blender |
| --- | --- | --- |
| Rebuild | none | full rebuild |
| Light | the light of the air around it (probes); no light map | baked light, real contact shadow |
| Shadow on what it stands on | you draw it: `TrophyShadow` in `party/trophy.ts` | baked |
| Solid | only if you add it | by itself |
| Best for | small things that move or shine | furniture, prints, things that rest |

### Where to put it

- `v2/layout.py` has the place of everything in the room, also of what the visitor cannot use (Python axes). The registry has only
  the usable things.
- The top of the desk is at Y 0.73. From the window to the far end stand: the binders (Z -0.33), the cards (-0.72), the keyboard with
  the monitor behind it (-1.40), the mouse (-1.72), the headphones (-2.00) and the bonsai (-2.35). There is a free spot near
  Z -0.95.
- By day the sun lies on a part of the room, and that light is baked. A thing made in code gets neither this sun nor a baked shadow, so
  it looks wrong in the sunny patch: put it beside the patch.
- Think of the neighbours. Things with less than 0.15 m of air between them are a group (`use/choose.ts`). While one of them lies
  within 5 degrees of the middle of the view, a thing on its own wins only when the middle of the view touches it, from nearer than
  1.8 times its `reach` (0.81 m by default). When the view points at neither, the nearer and more central thing wins. So a small
  thing just outside a group, with the group behind it,
  easily loses the focus to the group. Put it into the group (closer than 0.15 m), or where no group lies behind it. No unit test
  sees this: fly to it with the keys and look whose name shows.
- X and Z step through a group. `PASSED_BY` in `use/neighbours.ts` keeps a thing out of these steps.

### Every place that must know an object

| Place | What to do | When |
| --- | --- | --- |
| The registry | an entry in `objects/desk/index.ts`, `objects/play/index.ts`, `objects/back/stage.ts`, `objects/back/shelf.ts` or `objects/balcony/index.ts`; `objects/registry.ts` joins the lists. The file does not say where the thing stands: choose the one whose helpers you need, for example `reactAs` in `objects/play/index.ts` | always |
| `place` | the id in `objects/places.ts` of the place whose view shows it; the bar then lists the object there by itself | always |
| `part` | `"back"` or `"balcony"` when the mesh is in that file; none for `world.glb` | when it is in a part |
| `mesh` | the name of the mesh that code adds later; until it stands in the scene nobody can use the object | made in code |
| `body` | which meshes show the green hint | always |
| `view` | the hover place while the panel is open. The drone flies in the lower middle of the picture, so look down (pitch about -0.4 to -0.65) until the thing is above the drone | when it has a panel; also good without |
| `reach` | only when a nearer thing takes the focus; the default is 0.45 m | sometimes |
| `Panel` | text beside the view, with `React.lazy` | optional |
| `react` | what E does in the world, with a dynamic `import` | optional, but one of `Panel` and `react` must do something |
| `steps` | `true` when E has a next step while the panel is open, as on the badge. `held` of the reaction then gives the box where the thing is held up, for the prompt and for a click | seldom |
| `allAround` | `true` when the thing is the whole view, as the city is. The prompt then stands in the middle, and the drone hovers at `view` without backing off. On the balcony `clearOfHouse` can still move it toward the rail | seldom |
| Collision | `world.solids.add(...)`; then add one to the number of late solids (`- 3`) in the case `buildings` of `break.mjs` | made in code |
| Sound | nothing: focus and use have a sound; a sound of its own needs a signal in `sim/signals.ts` and a line in `sound/index.ts` | optional |
| Credits | `src/data/office-credits.ts` and `v2/ASSETS.md` | art or a model of somebody else |

What `Panel`, `react` and `body` are for:

- `Panel` gets `night`, `calm`, `act` and `onClose`. `act("word")` calls `act` of the reaction.
- `react` returns a `Reaction` (`objects/types.ts`). `use` runs at each E. `close` runs when the panel closes. `update` runs in every frame.
- Give `dispose` only when the reaction owns what it frees. What several objects share ends with the world and has no `dispose`.
- `body.own` matches meshes that are only this object. `body.shared` with `body.box` cuts the object out of a mesh that holds other
  things too. Use `gain` a little above 1 when lamp light in the air makes the hint weak.

### The tests that look at it

| Test | What it asks |
| --- | --- |
| `objects/bodies.test.ts` | more than 40 objects in all; each has a body that exists in the model files; no mesh is `own` of two objects; the meshes touch the box; no mesh inside the box is forgotten |
| `use/framing.test.ts` | from `view` the drone and the object are in the window, in 11 sizes, and the drone has air |
| `use/company.test.ts` | only when it stands on the bookshelf: the count and the order |
| `scene/start-bytes.test.ts` | only when it is in `world.glb` |
| `break.mjs --only buildings` | only when it is solid and made in code: how many solids come after the start |

In the browser: `hint.mjs --ids <id> --light day`, then `--light night`. The three numbers with a plus are the mean change of red,
green and blue, in steps of 255. A line is `BAD` when green is not between 5.5 and 12.5, when red is less than 2 below green, when
blue is above green, or when many pixels beside the object change (`beside`). A pure paint, such as a yellow with a blue of 0, jumps
in that part: give each part of the linear colour at least 0.05. The script also writes near pictures without the drone to
`design/office/next/work/hint/`: look at them.

Then use the object with keys, mouse and finger, by hand or with a script (`../CHANGING.md`, "A script of your own"). `touch.mjs` is
the example for fingers.

### Made in code

Two examples to copy. In the room: the Dragon Ball on the low shelf (`dragonball`, `objects/play/dragon-ball.ts`), for the class, its
place in `PlayLife` and `reactAs`; its mesh comes from the model file, yours from code. For the mesh and its box from one set of
numbers: the brass button of the fountain show (`show`), which stands outdoors. The parts of the button:

| Where | What its lines are for |
| --- | --- |
| `objects/balcony/index.ts`, entry `show` | `mesh: "ShowButton"` keeps it out of reach until the button stands in the scene. `body.own` matches the same name. No `Panel`: E only starts the show. |
| `objects/balcony/show-button-place.ts` | One set of numbers for the mesh and for the box. It follows `RAIL`, so both move with the rail. |
| `objects/balcony/show-button.ts` | The mesh. `mesh.name` is the name in the registry. `dispose` takes it out and frees it. |
| `objects/balcony/reactions.ts`, `startShow` | The reaction: one signal. |
| `show/index.ts`, `prepare()` | It waits for the balcony, compiles the mesh and adds it to `world.scene`. |

Steps for a thing in the room:

1. Write a class with `update` and `dispose`, and `use` if E does something in the world (type `Thing` in `objects/play/nodes.ts`).
2. Take the material from `world.surfaces.live()`. It has the light of the room and the green hint. On the balcony use
   `OutdoorSurface`, as the button does.
3. Name the mesh. Add it to `world.scene` itself, not to a group: `mesh` in the registry is looked up among the scene's children only.
4. Add the class to `PlayLife` in `objects/play/life.ts` with `this.add("<id>", () => new MyThing(world))`.
5. Add the entry to `objects/play/index.ts` with `mesh`, `body: { own: /^MyThing$/ }` and `react: reactAs("<id>")`.
6. Add the id to `MADE_BY_CODE` in `bodies.test.ts`, because the test does not find the mesh in the model files.
7. If the drone or the ball can touch it, make it solid:
   `world.solids.add(new Collider(geometry, bounce), "all")`. The geometry is in world space. The call returns the function that
   takes it out again. `standSolid` in `party/trophy-place.ts` is the example. Keep the solid inside `at` and `half` (2.5 cm of tolerance),
   or the thing hides itself from the visitor.
8. Add the same collider to `wholeWorld()` in `use/test-quarter.ts`, so that the flight tests know it.

- **Rebuild**: none.
- **Watch out**
  - A solid that appears around the drone or the ball traps it. `placeIsFree` in `trophy-place.ts` shows the check. A thing that moves
    asks the same question before each move: the drone, the ball or the camera may hang right over it.
  - A material with nodes of its own needs `outputNode = levels.hint.shown`, or the hint does not show.
  - For a shadow in the drone's lamp the thing needs a plain mesh on `SHADOW_LAYER`. `caster()` in `party/trophy.ts` is
    the example.
  - Light that is only added (`AdditiveBlending`) does not show by day before a bright wall. Give it a share that covers what is behind
    it: `cover` of `lampMesh` in `objects/play/lamps.ts`, or the blending of the aura in `objects/play/dragon-ball.ts`.
  - Unit tests load a file with `loadFile` (`objects/load-registry.ts`), where React is a stand-in without `useState` and `useEffect`.
    A file that needs them, such as one with `stepSpring`, gets them added to `REACT` there.
  - A feature that is no object at all goes into `FEATURES` in `scene/features.ts` instead.

### Modelled in Blender

Copy the framed card of the talk, object `startup_week`. It is the smallest one with a model, a panel and a movement:

| Where | What its lines are for |
| --- | --- |
| `parts/back_stage.py`, `materials()` | `m["talk"] = B.printed("Art_StartupWeek", ...)`: the print. The name of a material must be unique, because the size of its picture depends on the name. |
| the same file, `build()` | `frame(k, "Talk", TALK, k.m["talk"])` makes the meshes in the area `Talk`. Objects are named `<area>_<material>`. |
| the same file, `MOVERS` | `DYN_frame_startupweek` joins the meshes of that area into one thing that can move. |
| `ART_PX` in `world.py` | the size of the print in the file, 1024 px. The default is 512. |
| `objects/back/layout.ts` | `TALK` (box) and `STAGE_VIEWS.talk` (hover place). |
| `objects/back/stage.ts` | the entry. `body.own` is the `DYN_` name. |
| `objects/back/stage-frame.ts` | the reaction. It finds the node by its `DYN_` name. |
| `objects/back/talk-panel.tsx` | the panel. |

The lantern on the balcony is the example for a thing that does not move: it has no mesh of its own, only `body.shared` with a box.

Steps for the part `back`:

1. Write a function that builds the thing with the shapes of `Kit` (`parts/back_kit.py`).
2. Call it in `furnish()` (`back_shelf.py`) or in `build()` (`back_stage.py`).
3. If it moves, give it its own `k.area` and a line in `MOVERS`. If not, it shares meshes with everything of the same material.
   Then use `body.shared` with `body.box`.
4. If it shines, add its material to `EMITTERS`. The strength of that material is only how the thing itself looks: the bake switches it
   off. The light that it throws is a lamp of its own, in `lamps()` of `back_shelf.py` or `back_stage.py`, or in `light()` of
   `balcony.py`. Change both.
5. For a mover, choose its light in `world.py`: a name that starts with a prefix in `RESTING` gets a light map. `UNBAKED` keeps a
   thing out of the bake, when it hangs, turns or shines. `NO_SHADOW` is for a mover that bares what lies behind it.
6. Look at it with the preview. Then write the entry, the panel and the reaction.

- **Rebuild**: full rebuild (about 30 min).
- **Watch out**
  - Everything in a model file is solid by itself, also a mover at its resting place. Exceptions: names that match `NO_COLLISION` in
    `scene/room-model.ts`, the ball and the hands of the clock. `use/test-room.ts` has a copy of `NO_COLLISION`.
  - A mover that leaves its place leaves its solid shape behind.
  - A mover with a light map keeps the baked light of its resting place until code calls `surfaces.loosen(node, amount)`: 0 at rest, 1 away
    from it. A thing that comes back turned, such as the die, stays at 1.
  - Blender goes through the whole scene again for each object that it bakes or exports. `merge` in `parts/back_kit.py` and `join_atlases`
    in `world.py` join them first: a thousand small objects beside them cost minutes.
  - The start of a picture's name decides its format in the model file (`compress` in `v2/export_glb.py`): `art_` gets the fine, larger one,
    `tile_` and `tex_` the small one, and any other name stays a PNG. A material `Art_...` gives `art_`. Black print on white paper stays
    sharp in the small one, so `world.py` renames the two patents to `tex_`.
  - The export cuts each side of a picture down to a power of two: 1000 px become 512. Make a print in such a size, also when that squeezes
    it, as `CARD_PRINT_PX` in `parts/back_textures.py` does: the frame has the right shape and pulls it straight.
  - A thing for the desk or the low shelf belongs in `v2/props.py` or `v2/build_office.py`, and `/office` gets it too. It needs an
    entry in `HL_KEYS` or `MOVERS` as in "Add a board game". A thing only for this world goes into `world.py`.

### Move an object

See "Move an object" above. For a thing made in code, change only its own numbers. It needs no rebuild.

### Remove an object

- **Edit**
  1. Take the entry out of its list in `objects/`.
  2. Take out its reaction, its panel and its line in `PlayLife` (`objects/play/life.ts`), and its id in `FRAME_IDS` or `GAME_IDS`.
  3. If a place names it as `object` in `objects/places.ts`, name another object there.
  4. Take its id out of `MADE_BY_CODE` in `bodies.test.ts`, and its credit out of the credits.
  5. Take the call out of the Blender script, or the class out of the feature that adds it.
- **Rebuild**: full rebuild (about 30 min) for a modelled thing.
- **Check**: `npm run test:office`, `npm run typecheck`.
- **Watch out**
  - If only the entry goes, the thing stays in the room, solid and silent.
  - Some ids have a meaning in other files. Search the id in `src/components/OfficeWorld/` and in `design/office/next/*.mjs`. Examples: `dragonball`
    (hunt and dragon), `pi` and `arkus_video` (sound), `deck` and `wall_clock` (`break.mjs`), `bookshelf`, `landing_pad`, `badge`.
  - A hidden Dragon Ball can lie on it or behind it ("Move an object").

---

## 3D models

### Change the bonsai

A script grows the tree. There is no model file to swap.

- **Edit**: `parts/bonsai.py` holds size and place (`SIZE`, `HOVER`, `WIDEST`, `FRONT`, `SPOT`) and the form of the tree (`pine()`).
  `bonsai_grow.py` makes the wood, `bonsai_leaves.py` the needles, `bonsai_pot.py` the pot with its bark, soil and clay.
- **Rebuild**: the tree alone takes about half a minute and needs no room and no bake:

```bash
"$BLENDER" -b --factory-startup --python-exit-code 1 --python design/office/next/parts/bonsai.py -- --out <folder>
cp <folder>/bonsai.glb static/models/world/bonsai.glb
```

- **See**: key 4. E turns the tree.
- **Check**: `node design/office/next/badge.mjs`, `bodies.test.ts`, `hint.mjs --ids bonsai`.
- **Watch out**
  - The tree stands between the camera and the contact badge in the views Contact (4) and Apps (2). It turns, so every branch comes
    past. `badge.mjs` tests all angles and asks for 4 mm of free air around each line to the badge.
  - `WIDEST` keeps the tree off the wall and the badge. The script only prints a `WARNING` when the tree is wider.
  - The shade of the old tree stays in the light maps of the desk until the next full rebuild.
  - The script needs `assets/bonsai-pine_bark/` and `assets/bonsai-Moss002/`, each with `diff.jpg`, `disp.jpg` and `ao.jpg`.
  - `run.sh export` grows the tree again from the script and overwrites `bonsai.glb`.
  - `scene/leaves.ts` moves the needles by the material name `BonsaiNeedles`. Keep that name.
  - The box of `bonsai` in `objects/play/index.ts` follows `SIZE` and `WIDEST`.
  - `pine()` has a frame of its own: metres, the feet of the pot at z = 0, the front toward -Y. `place()` then scales the whole tree to
    `SIZE`, so a higher top makes the pot, the trunk and the needles smaller. `WIDEST` counts after the scaling.
  - Credits: `WORLD_CC0_CREDITS` and `MOSS_CREDIT`. `/office` keeps another tree, which its credit marks with `onlyInOffice`.

### Swap a Sketchfab model (keyboard, mouse, headphones, DJ deck, Dragon Ball, ...)

- **Edit**
  1. `v2/fetch_sketchfab.py`: put the uid of the new model into `MODELS`. The script takes only CC BY and CC0.
  2. Delete the old `.glb` in `v2/assets/sketchfab/<prop>/`. The script skips a folder that has one.
  3. Run `python design/office/v2/fetch_sketchfab.py <file with the API token> <prop>`. Keep the token file outside the Repo.
  4. `PREMADE` in `v2/props.py`: `size` in metres along `axis`, `rot` so that the front looks into the room, `drop` for parts to leave out.
  5. `postfix()` in `v2/props.py` changes parts by the names inside the old model. Rewrite the lines of this prop for the new names.
  6. `C.TRI_BUDGET` in `world.py`: the most triangles for this prop here. `v2/bake/common.py` has the numbers of `/office`.
  7. `TEX_PX`, `METAL_TINT`, `AS_METAL` and `GLOW_LENSES` in `v2/export_glb.py`, and `X.TEX_PX` in `world.py`, go by the names of the
     materials. Write the new names there. Without an entry a picture gets 256 px, and metal looks like plastic.
  8. The DJ deck: `objects/play/deck.ts` looks for the mesh `S_playground_HLdj_Main001`, and holds the places of the platters, pads,
     meters and buttons, measured on the present model (`PLATTERS` to `TOP`). Without that mesh the deck stays still, and only the console
     says so. The Raspberry Pi: `objects/play/pi.ts` holds the places of its two lights. Measure them again on a new model.
  9. Credits: `sketchfab(...)` in `CC_BY_CREDITS` (`src/data/office-credits.ts`), and "Sketchfab models" in `v2/ASSETS.md`.
- **Rebuild**: full rebuild (about 30 min).
- **See**: key 2 for the desk, key 5 for the low shelf. Press E at the deck: the platters turn, and the lamps lie on their pads.
- **Check**: `bodies.test.ts`, `start-bytes.test.ts`, `shoot.mjs --views desk,shelf`, `weigh.mjs` for the size of the download. The console
  is empty.
- **Watch out**
  - When the download is missing, the build makes a simple stand-in and goes on. Look at the result.
  - Keyboard, mouse, headphones and gamepad have no entry in the registry: they are decoration, and solid.
  - Keyboard and mouse: materials whose names start with `Keys` keep their own look. All others become brushed metal.
  - Headphones: the stand is modelled (`headphone_stand`). The stand and the cable of the download are dropped.
  - Dragon Ball: amber, stars and stand are made in `props.py`. `objects/play/dragon-ball.ts` looks for `DYN_dragonball` and a material
    with "Amber" in its name. `ORB_RADIUS` in `hunt/places.ts` is its radius, and the six hidden balls take that size.
  - `/office` reads the same `PREMADE`. It changes at its next rebuild.

### Turn a model

- **Edit**: for this world only, turn it in `world.py`. The example is `HEADPHONES_TURN` with `turn_headphones()`, called in the
  step `build`. It turns the root `PROP_<prop>` and everything that belongs to it: here also `HP_Stand`.
- To turn it in `/office` too, change `rot` in `PREMADE` (`v2/props.py`).
- **Rebuild**: full rebuild (about 30 min). The light on it and its shadow are baked, so `export` alone is not enough.
- **See**: `shoot.mjs --views desk --mode night,day`.

---

## Where contents come from

### The business card (badge) and its QR code

- **Edit**
  - Name, role, contact lines and profiles: `src/data/card-contact.ts`. Keep `static/fadeekannah.vcf` equal to it.
  - The line under the role, the caption of the QR code, the paths of the two pictures: `src/lib/contact-actions.ts`.
  - The QR code is a picture, `static/img/qr.jpg`. No code makes it. `DESIGN.md` says that it stays as it is: ask the owner first.
  - The layout of the card: `badgeFaces()` in `objects/desk/badge-art.ts`. The panel: `badge-panel.tsx`. The steps front, QR code, front:
    `badge-side.ts`.
- **Rebuild**: none for what the visitor sees. The page draws the card itself.
- **See**: key 4, then E, then E again for the QR code.
- **Check**: `node design/office/next/badge-steps.mjs`. Scan the code on the screen with a phone.
- **Watch out**
  - `/card` and `/office` use the same data and pictures.
  - `badge_front()` in `v2/make_textures.py` has the same texts as fixed strings, for the print in `world.glb`. It shows until the page
    has drawn its own card. Change it too, then `make_textures.py` and `run.sh export`.
  - The link to the vCard has no `download` attribute, here and on `/card`. With it Safari on iOS saves a file and does not open "Add to
    Contacts".

### The clients' binders

- **Edit**
  - Pages and panel: the case study in `src/components/CaseStudy/registry`. The wording is approved by the client: read `PRODUCT.md` first.
  - Which study a binder shows: the slug in `binder(...)` in `objects/desk/index.ts`.
  - How the open pages look: `objects/desk/binder-art.ts`.
  - The closed cover and the spine: fixed strings in `v2/make_textures.py` (`binder_cover_portico`, `binder_cover_agi`, `binder_spine`).
- **Rebuild**: none for pages and panel. For cover or spine: `make_textures.py`, then **export** (1 min).
- **See**: key 1, then E.
- **Watch out**: a third binder is a new modelled object. It needs a place in `BINDERS`, the model in `v2/build_office.py`, `MOVERS` in
  `v2/bake/common.py`, `PLAIN` in `parts/room_backs.py` and the entry. Nobody has done this yet, so plan it as new work.

### The cards on the desk and the quotes on the pinboard

- Cards: `OFFICE_ENGAGEMENTS` in `src/data/office.ts`. The name beside the drone and in the bar is `title` in `engagement(...)` in
  `objects/desk/index.ts`. Quotes: `PINNED_TESTIMONIALS` in the same file, which picks three names out of
  `src/components/Testimonials`. `quote(...)` in `objects/desk/index.ts` must use the same name.
- The page redraws a card when the visitor uses it. The print at rest comes from `engagement_card()` and `pin_card()` in
  `v2/make_textures.py`. Change both, then `make_textures.py` and `run.sh export`.
- Light paper near the drone's lamp, or beside the window by day, burns out to white with its text. So what the drone holds up takes less
  light: `printShade` in `objects/desk/held.ts`, `SHADE` in `objects/play/frames.ts`. Give a new print the same.
- `stack` in `objects/desk/print.ts` places each line with two numbers that were measured on Inter and Besley: the letters rise 0.97 em in a
  line of 1.21 em. Another font needs its own.

### The podcasts list of the radio

- **Edit**: `src/data/podcasts.json`. The panel shows entries with `state: "active"`. Those with `isFavorite` come first, with their text.
- **Rebuild**: none. `/podcasts` shows the same file.
- **See**: key 6, then the radio. **Check**: `shoot.mjs --use podcasts --ui`.

### The wall calendar

- Nothing to edit each month. The page draws the current month from the visitor's clock (`objects/play/calendar.ts`).
- The drawing is `drawCalendar` in `src/components/OfficeScene/diegetic/wall-time-calendar`, shared with `/office`.
- The panel is `objects/play/calendar-panel.tsx`. Its booking link comes from `useCalUrl("office")`.
- `v2/textures/calendar.png` is only the print that shows until the page has drawn its own sheet.
- **See**: key 3, then the calendar.
