# Gamestation 64

A 3D shelf of cartridges for your browser games. Each game is a folder; the site builds itself from whatever folders exist.

```bash
npm install
```

```bash
npm run dev
```

## Add a game

```bash
npm run new-game "My Game"
```

That creates `public/games/my-game/` with a `game.json`. Then:

1. Copy your game build into the folder. It must contain an `index.html`.
2. Edit `game.json` and remove the `"status": "coming-soon"` line.
3. Optional: add `label.png` for your own cartridge art.
4. `git push`. Vercel redeploys on its own.

While `npm run dev` is running, the shelf reloads whenever you add or edit a game.

### Or let Claude build one

On the local dev server the last cartridge is empty. Press start on it to open the **Cartridge Forge**: describe a game, pick options, and an Opus game director and a Sonnet engineer make it, on a small game kit with Phaser 4 under it. It works without an API key in a free demo mode. See [docs/FORGE.md](docs/FORGE.md) for setup, how it works and what it costs, and [docs/PRICING.md](docs/PRICING.md) for the plan to charge for it.

### Game folders must use relative paths

Games are served from `/games/my-game/`, not from the site root. Inside your game, load files as `./main.js` or `assets/sprite.png`, never `/main.js`.

| Built with | Setting |
| --- | --- |
| Vite | `base: './'` in `vite.config.js`, then copy `dist/*` |
| Godot, Unity, Construct | Copy the HTML5 / WebGL export as-is |
| Plain HTML | Nothing to change |

### game.json

Only `title` is required.

```json
{
  "title": "My Game",
  "tagline": "One line shown under the title.",
  "description": "Longer text, printed on the back of the cartridge.",
  "genre": "Platformer",
  "players": "1-2",
  "year": 2026,
  "controls": "Arrows to move, Space to jump.",
  "shell": "grey",
  "colors": ["#ff3d7f", "#ffb238"],
  "badge": "New",
  "order": 1
}
```

| Field | What it does |
| --- | --- |
| `shell` | Cartridge plastic. `grey`, `charcoal`, `white`, `red`, `blue`, `green`, `yellow`, `orange`, `purple`, `pink`, `gold`, `silver`, `clear-purple`, `clear-blue`, `clear-green`, `clear-red`, `clear-smoke`, or any hex colour. |
| `colors` | Two colours for the generated label, the title glow and the room light. Picked from the name if left out. |
| `badge` | Short starburst text on the generated label, such as `New`. |
| `order` | Position on the shelf, lowest first. Games without it come last, alphabetically. |
| `status` | `"coming-soon"` shows the cart but blocks launching. A folder with no `index.html` is treated the same way. |
| `labelStyle` | `"prototype"` gives a dev cartridge with a handwritten name. |
| `style` | The look: `Retro pixel`, `Neon vector`, `Cute cartoon`, `Minimal flat` or `Hand-drawn`. The Cartridge Forge sets it on the games it makes and lists games of the same look as examples on its form. |
| `url` | Launch this address instead of the folder's `index.html`, for a game hosted elsewhere. |
| `launch` | `"navigate"` opens the game as a full page instead of inside the shelf. Use it for games that refuse to run in a frame. |

Folders starting with `_` or `.` are ignored, which is handy for drafts.

### Label art

Add `label.png`, `label.jpg` or `label.webp` to the game folder. The label area is 1024 × 522 pixels; other sizes are cropped to fill. Without a file, a label is generated from the title, colours, genre and player count.

**Shiny parts.** Add `label-mask.png` (or `.jpg`, `.webp`) next to it, the same size as the label. Paint white where the label should be shiny, like foil, and black where it should stay matte; grey is in between. The shiny parts get a rainbow shimmer that moves as the cartridge tilts, and a glint that sweeps across now and then.

**Upload from the shelf.** The gear in the top right opens Settings. Pick a game, then choose a front label and a shine mask. They are kept in your browser only (so you see them, nobody else does) and **Reset** goes back to the folder's files. To give every visitor the same art, use the two files above.

### Achievements

The star coin next to **Press start** opens the achievements of the game that is selected, with how many you have earned on it. Each game has its own; the shelf has none of its own. A game with none yet says so, and the coin is hidden on the empty cartridge. Earn every achievement of a game and the coin gets a gold ring and the list says "Cartridge complete".

A game lists its achievements in `game.json`:

```json
"achievements": [
  { "id": "first-wish", "title": "First Wish", "text": "Catch your first star.", "tier": "bronze" },
  { "id": "stargazer", "title": "Stargazer", "text": "Catch 1,000 stars in all.", "tier": "gold", "goal": 1000 },
  { "id": "last-second", "title": "Last Second", "text": "Catch a star a hair above the grass.", "tier": "bronze", "secret": true }
]
```

- `tier` is `bronze` (10 points), `silver` (25) or `gold` (50). It sets the coin's colour and the points.
- `secret: true` hides the title and text until it is earned.
- `goal` makes it count up over many plays: the list shows a bar, and the shelf awards it when the count reaches the goal.

While it is played, a game tells the page that embeds it:

```js
parent.postMessage({ type: 'gs64:achievement', id: 'first-wish' }, '*');      // earned
parent.postMessage({ type: 'gs64:progress', id: 'stargazer', add: 1 }, '*');   // count up (or value: 742 to set it)
```

The shelf draws the popup over the game (so every game looks the same): an unlock drops in at the top with its coin, a goal passing 25, 50 and 75% gets a smaller note, and the last achievement of a game shows "Cartridge complete". Several at once stack.

The `id` only has to be unique inside that game, and sending it again does nothing. A game can also send `title` and `description` for an achievement it did not list. What a player has earned is kept in their browser. Games that open as a full page (`"launch": "navigate"`) cannot report them.

Where the four games report theirs:

- **Star Catcher** and **Neon Dodge**: in their `index.html`.
- **Globe Courier**: `src/gamestation.ts` in the game's own project, listening to its game events. Rebuild the game and copy `dist/` in as usual.
- **Vikersund GP**: `public/games/monsterhoppet/mods/achievements.js`. Its source is not here, so the built `assets/index-*.js` has a one-line hook: the function that scores a jump (the one returning `{ distance, touchdown, judges, windAvg, bonus, ... }`) calls `__gs64jump(result)`. A new build of the game needs that hook again. See "Vikersund GP's mods" below.

### Vikersund GP's mods

Vikersund GP is in the repository only as a built bundle, so its extra features are plain scripts in `public/games/monsterhoppet/mods/` that hook into the running game. Start with the comment at the top of `mods/vgp.js`.

| File | What it adds |
| --- | --- |
| `vgp.js` | The shared base: finds the game, storage, texts in English and Norwegian, dialogs, keys, a per-frame hook. Also takes away the start-up screen (the `#vgp-splash` block in `index.html`) once the game is up and the main menu has all its buttons. |
| `sponsors.js` | The one list of sponsors: name, logo, colours. Everything that shows a sponsor reads it. |
| `achievements.js` | Which achievements a jump earns. Kept in the browser and reported to the shelf. |
| `gate.js` | The starting gate: W / S (or the arrows) before pushing off. Each gate lower pays a gate compensation bonus, scaled to the hill size. |
| `record-replay.js` | A hill record the player can move, and a slow-motion side-camera replay when it is beaten. `?replay=1` plays it after every jump. |
| `cosmetics.js` | The locker's catalogue: bib number, skis, suit and helmet styles, and what unlocks them. |
| `jumper-kit.js` | Paints those onto the jumper. |
| `jumper-models.js` | Gives the jumper modelled shapes: skis with bindings, boots, body, gloves, helmet and goggles. See "Vikersund GP's models" below. |
| `changing-room.js` | The room the jumper stands in while the locker is open: painted walls, modelled furnishing, his skis leaning on the wall. |
| `menu.js` | The front end: a shell with the name, a profile chip (nation, achievement points, medals), a rail (start or continue the Games on Space, Olympic Games, Practice, Leaderboard, Achievements, Locker, How to play, Settings), pages for the Games and for practice, home cards and a key bar. Also the Achievements and Locker screens. The game's own menu stays in the page, hidden: its buttons are pressed from here. |
| `theme.css` | The look of the whole game, loaded last: Barlow Condensed italic capitals (the game's `--px` and the mods' `--px-font` both point at it), slanted buttons, glass panels, and the front end's layout. |
| `sponsor-boards.js` | "Presented by": the logos of the sponsors marked `presents` in `sponsors.js`, in a strip on the scorecard and one at a time on the replay. |
| `olympic-flags.js` | The Olympic mode's 20 nations (and Russia, which cannot be chosen) and their flags, drawn on a canvas, as they were in 1952 and in 1994. |
| `olympic-hills.js` | The Olympic hills as real shapes: Holmenkollbakken 1952 (K-72) and the two Lysgårdsbakken hills of 1994 (K-90, K-120). Swaps the hill under the running game and builds the world again on it; the flying hill comes back when the event ends. |
| `olympic-venue.js` | The Olympic hill: the rings on boards, a burning cauldron, Norwegian flags, mist and timber for Oslo 1952, dusk and northern lights for Lillehammer 1994. Also the medal ceremony on a podium (King Haakon VII, King Harald V or President Zelenskyy hands out the gold) and the closing ceremony. |
| `olympic-arena.js` | What stood round the hills then. Oslo 1952: the in-run on a timber scaffold tower with a lift tower, plank walls, grandstands and a bowl of terraces, a judges' tower, the royal stand. Lillehammer 1994: the second hill of the pair beside the first, and a stadium round the shared outrun. The nations' flags on the rim; no advertising, wind nets or (in 1952) floodlights. |
| `olympic-director.js` | The producer of the Olympic broadcast: camera shots with cuts through a dip to black, cinema bars, title cards and a drum-and-brass sting. It makes the opening of each event (the arena from afar, the in-run from below, the crowd and the flame, the view from the top) and gives the medal ceremony its shots (close-ups, the presenter followed in, the speech side by side, the flags from below, a crane shot to end). |
| `alpine-physics.js` | The alpine skier as a ski on snow, after `docs/SLALOM.md`: the edge carves a radius, too much edge or a pivot skids, snow friction and air drag slow him, and his weight fore and aft is pushed by the hill and held by the player (the balance bar), a fixed step of 1/120 s. No graphics, so it also runs in Node. |
| `alpine-course.js` | The alpine hills (Hafjell for 1994, Norefjell and Rødkleiva for 1952, with Rødkleiva's steep wall), their bends in plan (`hill.warp` bends the picture; the physics stays straight), the courses and their gates in sections with hairpins, flushes and delay gates, the gate rules (missed gate, straddle, fall, out of the piste), and the scripted driver that skis every course to give the times the opponents are measured by. `node scripts/vikersund-alpine/check.mjs` checks the physics and the driver against real figures. |
| `alpine-world.js` | The alpine slope on screen: groomed snow with dye lines and ruts, gates that bend and whip back, nets, pads, the start house, the finish with its clock and scoreboard, trees, spectators, snow spray and ski tracks. The jumping world is hidden meanwhile and comes back as it was. Uses the modelled parts (`assets/models/alpine-*.vgm`) when they are there, plain shapes otherwise. |
| `alpine-skier.js` | The alpine skier's figure, posed every frame from the simulation: lean, angulation, the punch at a slalom pole, the tuck, a stumble, a fall. |
| `alpine.js` | One alpine run: takes over from the jumping game and hands back after, keys (A / D or the arrows to edge, S or down to tuck, Space to pivot and push out) and touch (a steering zone on the left, two buttons on the right), the chase camera, the HUD with splits, its own sound and its own pause (Esc). In the 1952 slalom: the spectator's view at the rope (C, or a button on a phone), a replay after each run (Space skips it), the opening cut from the rope, and an old-film look (switched off in the pause card, and with reduced motion). `?alpine=gs` or `?alpine=sl` goes straight to a run (`&run=2` the second course, `&kit=sl2020` another ski, `&venue=rodkleiva` or `&venue=norefjell` the 1952 hills, `&auto=1` lets the driver ski). |
| `alpine-event.js` | Giant slalom and slalom as Olympic events: the field of invented skiers, the start order, two runs with the best 30 going on, the boards between runs, the result. |
| `olympics.js` | The Olympic mode itself (the main menu's big button and practice screen call `vgp.olympics`): the Games as one run: one nation, the events one after the other (kept between visits; any event can also be jumped alone), the rounds against invented jumpers, the boards between jumps, the medals kept in the browser. The cinematics (the opening shots, the medal ceremony, the closing ceremonies) belong to the run; an event jumped alone ends on its result board. Winning every gold in one run ends in a closing ceremony of its own: the jumper marches in at night as flag bearer, under fireworks, before the flame goes out. Each event is jumped on its own hill (`olympic-hills.js`) with the points of that hill size. Both Games also have giant slalom and slalom (`alpine-event.js`): Oslo 1952 at Norefjell (one run) and Rødkleiva, timed in tenths; Lillehammer 1994 at Hafjell. |

The bundle itself carries a few small hooks for them, each noted where it is used: the `__gs64jump(result)` call in the scoring function, `__vgpHillRecord` where the hill is built and in the menu's record tile, and `__vgpJumper = { rig, anim, shadow }` where the jumper is set up (the changing room and the jumper models use it), and `__vgpSponsors` where the hill's sponsor list is set (function `Lg`'s list: the fence banners, the tower's panels and the window stickers go through it in turn, and the fence banners run the whole landing hill), and for the Olympic hills `__vgpMakeHill(numbers)` just before the function that makes the hill (`Eu`) and `__vgpResetSim()` just before `Yp` (it forgets the hill the game keeps for its own trial jumps). For the landing (`mods/landing.js`: a landing set inside the bar's green zone is stood however hard the touchdown, and the zone narrows on long jumps) there are `__vgpLandBar` on the landing bar's numbers (`ah`) and a `__vgpLanding(touchdown, limits)` call at the top of the function that names the landing (`Lp`). A new build of the game needs those again. The alpine events need no hook of their own: they hide the jumping world, add their own and hand it back, through what `vgp.js` already offers.

**Adding a sponsor:** put the logo in `public/games/monsterhoppet/assets/` and add a line to `mods/sponsors.js`. It then appears on the fence banners, the tower and the windows. The banner picture has room for eight sponsors. Add `presents: true` to name it under "Presented by" on the scorecard and the replay. The patches on the jumper's thighs (`sponsorPatch` in `mods/jumper-kit.js`) name their sponsor by its place in the list.

### Vikersund GP's models

The jumper and the changing room's furnishing are modelled in Blender, by scripts, and read by the mods from small files in `public/games/monsterhoppet/assets/models/`.

The game builds its jumper from stretched balls and tubes. `mods/jumper-models.js` swaps the geometry of those 16 meshes for shapes modelled in Blender. The meshes, their materials and the rig stay, so the poses, the replay and the locker's painted pictures work as before. The models are two small files in `public/games/monsterhoppet/assets/models/`: `skis.vgm` (the ski with its binding) and `jumper.vgm` (hips, chest, head, goggle lens, thigh, shin, upper arm, forearm with glove, boot). About 15,000 triangles for the whole jumper, 150 kB together.

**Building them** needs Blender 4.2 or newer. It runs headless and writes all the files (the jumper's two and the changing room's `room.vgm`):

```powershell
& "C:\Program Files\Blender Foundation\Blender 4.2\blender.exe" --background --factory-startup --python scripts/vikersund-models/build.py -- --render shots
```

`--render <folder>` also saves check pictures (each part, the whole jumper standing, the changing room) to look at before opening the game; leave it out to only export. `--only skis`, `--only jumper` or `--only room` builds one file. Building again gives the same files, byte for byte. In the game, `__vgp.models.reload()` in the console reads the files again without loading the page again.

| File in `scripts/vikersund-models/` | What it holds |
| --- | --- |
| `build.py` | The entry point: builds, exports, renders the check pictures. |
| `skis.py` | The ski (the same running-surface curve as the game's own) and the binding. |
| `body.py` | Every body part, as cross-sections along the part. The rig's sizes are at the top. |
| `room.py` | The changing room's furnishing, and the light worked into its colours. |
| `vgpm.py` | The helpers: shapes from cross-sections, the export format, the check renders. |

Rules the models follow, and that a change has to keep:

- **Each part is modelled in its part group's own frame**: +x forward, +y up along the body or bone, +z to the jumper's right, in metres. A limb hangs from its joint: the joint is at the origin and the limb runs down to negative y. The joints must stay where the rig has them, and both parts that meet in a joint end in a ball round it, so every pose closes.
- **Limbs and the boot are modelled once, for the right side**, and mirrored in the game for the left.
- **A face's material says how it is coloured** (its "zone"): `paint` takes the part's picture from the locker, `solid` keeps its own colour whatever the locker says (soles, buckles, the binding, the goggles' frame), `second` takes the part's second picture (the face; the first is the helmet). The lens is a part of its own because the game gives it its own material.
- **The pictures are still wrapped on by `mods/jumper-kit.js`** (round the part's Y axis; the ski from above), so no UV maps are exported. Its painters place details by height in metres. Where a detail sits differently on a modelled part than on the game's own (the boot's tilted collar, the glove, the stripe over the helmet, the boot's tongue), the painter asks `look.modelled`. If you move such a thing in `body.py` (`BOOT_CUFF`, `CUFF_TILT`, `GLOVE_CUFF`, the helmet's radius, the boot's instep), move it in the painter too.

What the mod does besides swapping: it bends and shakes the skis as the game does its own (it listens in on the game's `setBend`), makes the suit flutter in the wind (it hands the game's flutter its own entries), puts the skis back when the game rebuilds them after a suit colour change, and gives the changing room the modelled ski for the pair leaning on the wall.

If a file does not load, or the jumper is not built the way the mod expects, the meshes keep the shapes the game gave them (each file falls back on its own). `?models=0` turns the models off, and `__vgp.models.set(false)` swaps back while the game runs, for comparing.

**The changing room** (`mods/changing-room.js`) paints its walls, floor, ceiling, mat and poster itself, and takes its furnishing from `room.vgm` (about 8,700 triangles, 130 kB): four lockers with louvres, handles, hinges and number plates, a slatted bench with a kit bag, a shelf with hooks (a jacket, a towel, the spare helmet, a bottle), a boot rack with a pair of boots, the poster's frame, skirting boards and the ceiling lamp. The file is fetched the first time the locker opens, not when the game starts.

- **The room is drawn unlit**, with the light painted into its pictures, so `room.py` works the light into every corner's colour instead: a lamp strip under the ceiling, a little light from all round, and shade in corners and under things. Nothing in the room needs a normal, so the file leaves them out.
- **Three parts, one for each way they are drawn**: `room` (colour only), `roomWood` (colour times a picture of pine boards that the mod paints; each plank is laid on one painted board, so the file carries texture coordinates for this part alone) and `roomGlow` (the lamp, in its own colours).
- **The file also says where things go** (`meta` in its header): where the lockers' number plates and the jumper's name card sit, and where to lay soft shadows on the floor and the back wall. The mod paints the plates itself, so the jumper's own locker shows his bib number and changes with it.
- **The room's frame**: +x to the right as the camera sees it, +y up, +z towards the camera, the jumper on the origin. The room's size at the top of `room.py` has to match `ROOM` in the mod, and the skis, the mat and the poster keep the places the mod gives them: furnish round them.

If `room.vgm` does not load (or with `?models=0`), the room gets the plain lockers, bench and lamp the mod can build from boxes.

**The alpine models.** The slalom and giant slalom events have their own skier, kit and course, in five more files that the same build writes. `docs/SLALOM.md`, section 7, is the list of every part: its size, its origin, how it is coloured and its triangle budget. Change that section first when a part changes, because the alpine mods build their stand-in shapes from it.

| File | Script | What it holds | Triangles |
| --- | --- | --- | --- |
| `alpine-gates.vgm` | `alpine_gates.py` | The slalom pole and its base, the giant slalom pole and its cloth. | 162 |
| `alpine-gear.vgm` | `alpine_gear.py` | The slalom and giant slalom skis of 1994 with plate and binding, the pole, the slalom hand guard. | 1,084 |
| `alpine-skier.vgm` | `alpine_body.py` | The racer of 1994: hips, chest, bib, head, lens, upper arm, forearm with a fist, thigh, shin with the boot's cuff, shin guard, boot. | 5,476 |
| `alpine-venue.vgm` | `alpine_venue.py` | Start house, its name board, wand and clock; finish post, banner, scoreboard and its face; net post and net, padded fence, TV tower; two spectators, a gate judge, two spruces, a flag pole. | 2,006 |
| `alpine-1952.vgm` | `alpine_1952.py` | Oslo 1952: cap and round goggles, sweater, cloth bib, wide trousers, leather boot, wooden ski with a cable binding, bamboo pole, a board hut, rope with pennants, a spectator in coat and hat. For the corridor of people: four crowd figures, each arms down and arms up, a gate keeper with a shovel or a spare pole and his head as a part of its own, the 2.2 m gate pole and its cloth, two dark spruces. | 6,691 |

`--only alpine-gates` (or `alpine-gear`, `alpine-skier`, `alpine-venue`, `alpine-1952`) builds one of them. After each file the build prints every part's triangles against its budget (`BUDGET` at the top of the script) and writes `OVER` beside one that has passed it.

They follow the jumper's rules (the same frame, limbs and boots once for the right side, a ball at every joint) with these differences:

- **Colour is in the corners, and there are no painted pictures to wrap.** A `paint` face carries a shade that the game multiplies onto the first team colour (or the gate's red or blue), a `second` face the same for the second team colour, and a `solid` face its own colour. `vgpm.shade(zone, tone)` makes the material. In the check pictures the two team colours are shown as red and blue.
- **Texture coordinates only on the parts the game paints a picture onto**: `gsPanel`, `bib`, `bib52`, `startBoard`, `finishBanner`, `scoreFace` and `netPanel`; and on `flagCloth52`, where they tell the game how far a corner is from the pole when it waves the cloth. Each is a part of its own, so no other face needs a place in the picture.
- **The skier's joints are in the file.** `alpine-skier.vgm` carries `meta.rig` (`RIG` in `alpine_body.py`): where hip, waist, neck and shoulder are, how long the limbs are, how high the ankle is, where the fist is. The game builds its skeleton from those numbers, so a change of proportions is made in the script alone. `alpine-gear.vgm` and `alpine-1952.vgm` say the same for the kit (`meta.gear`, `meta.gear52`): how high the boot stands on the ski, where the ski's tail and tip are, where the pole's tip is.
- **The boot is in two parts.** The lower shell and the sole are `boot`, and stay on the ski. The cuff, its two buckles and the power strap are on `shin` and turn with it on the ankle, as on a real boot, so the ankle closes however far the shin leans.
- **A 1952 part takes the place of the 1994 part of the same name without the "52"**, on the same rig. The arms are shared.
- **The 1952 crowd is drawn in the thousands**, so a figure is a little over a hundred triangles, and comes twice on the same spot: arms down, and arms up under the same name with "Up". The coat is `paint` and the hat `second`, both in a light shade, so the game's tint is the colour.
- **The check pictures pose the whole skier** in the run, deep-turn and tuck poses (`pose()` and `POSES` in `alpine_body.py`: a small copy of the game's rig, with two-bone legs). Look at those after any change to a limb: a joint that opens shows there.

## The room background

Drop your image at `public/bg/room.webp` (`.jpg`, `.png` and `.avif` also work). Until then the site uses a built-in CSS bedroom.

- 16:9, at least 2560 × 1440.
- Generate it sharp. Blur and darkness are set in `src/config.js`, so you can tune them without regenerating.
- Keep the middle calm and fairly dark. The cartridges sit there.
- Avoid real logos, branded consoles and posters of real characters.

Prompt to start from:

> A 1990s boy's bedroom at dusk, wide shot from the doorway, bunk bed with plaid blanket, CRT television glowing on a wooden desk, lava lamp, generic sports and space posters, glow-in-the-dark stars on the ceiling, toys on shelves, warm lamp light mixed with blue TV glow, 35mm film photo, no people, no text, no logos.

`src/config.js` also takes `glows`: soft lights placed over your photo, for example a flickering one where the TV is.

## Deploy to Vercel

1. Put the project on GitHub.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Accept the defaults. Vercel detects Vite (`npm run build`, output `dist`).

Every push to the main branch redeploys. `vercel.json` only makes sure game folders are served with a trailing slash.

## How the page opens fast

- **Splash first.** `index.html` carries a few lines of inline CSS and a logo splash, so the very first paint is a deliberate dark screen, never raw markup. The shelf fades in once the room photo, the fonts and the 3D scene (labels drawn, textures uploaded, shaders compiled) are ready. If anything fails, the page is shown anyway after the splash.
- **Everything loads in parallel.** The stylesheet is linked from `index.html` (not imported from the script), and the build preloads the room photo, the logo and the first-screen fonts, so none of them wait for the script to run.
- **Only the first screen is loaded up front.** The Cartridge Forge (script and styles), the plain game list, the account chip, the fonts used only on the back of a cartridge, and the back-label textures all wait until the page is up. The forge is also a separate file, so the shelf never downloads it.
- **three.js is its own file.** It is most of the script and rarely changes, so returning visitors keep it cached when only the shelf code changes.
- **Caching.** `vercel.json` caches everything under `/assets` for a year (the file names change when the content does) and the logo and room photo for a day.
- **Keep the photo light.** The room photo is the heaviest file on the page: save it as a real WebP at quality ~80 (see `public/bg/README.txt`). The untouched original is in `source-art/` and is not deployed.

## On phones and tablets

- **Layout.** Portrait, landscape and small phones (down to 320 px wide) are covered. The header becomes a bigger logo plus two icon buttons; buttons, arrows and the start button are at least 44 px so a thumb hits them; the centre cartridge fills about two thirds of a narrow screen with a peek of its neighbours. The notch and rounded corners are respected, and heights follow the visible area as the browser bars come and go.
- **Touch.** Swipe to roll, tap the centre cartridge (or Start) to play, tap a side cartridge to bring it forward. No double-tap zoom, no pull-to-refresh, no long-press menu, and no hover effects that stick after a tap.
- **Lighter to draw.** On a touch screen the 3D scene skips anti-aliasing (a dense screen does not need it), uses fewer dust particles, drops the blur behind buttons and the moving film grain, and draws 30 frames a second after a few seconds without a touch, going back to full speed on the next one. This saves battery.
- **Sound.** Phones only allow sound after a tap, so the first tap wakes the audio.
- **Full screen.** The Fullscreen button is hidden where the browser cannot do it (Safari on iPhone). To play without browser bars there, use **Share → Add to Home Screen**: `public/manifest.webmanifest` and the icons in `public/icons/` make Gamestation 64 open as a full-screen app.
- **Orientation.** A web page cannot rotate the phone, so a game should work in both portrait and landscape, as Vikersund GP does (it widens its camera and lifts its panels above the thumb controls in portrait). If a game truly needs landscape, it should ask the player to turn the phone.

## Controls

| Action | Keyboard | Mouse / touch | Gamepad |
| --- | --- | --- | --- |
| Browse | ← → (Home, End) | Drag, swipe, scroll, arrows | D-pad or left stick |
| Play | Enter or Space | Click the centre cartridge | A or Start |
| Flip the cartridge | F | Flip button | X or Y |
| Sound on/off | M | Sound button | |
| Back to the shelf | Hold Esc | Eject button, browser Back | Hold Start + Select |

Holding Esc only works for games in this project's `public/games` folder. Games loaded from another site through `url` use the Eject button.

## Where things live

| Path | What |
| --- | --- |
| `public/games/<slug>/` | One game per folder |
| `public/bg/` | The room photo |
| `public/logo.webp` | The logo: shown in the header and moulded into every cartridge, front and back, in the shell's own colour. Transparent background, about 1100 px wide. Its outline and its lighter parts become the raised relief. |
| `src/config.js` | Site name, default game, background blur, attract mode timing |
| `src/cartridge.js` | The 3D cartridge model and shell presets |
| `src/label.js` | Generated front and back labels |
| `src/scene.js` | Carousel layout, lighting and animation |
| `src/main.js` | Page logic: selection, launch, eject |
| `src/audio.js` | Synthesised sound effects |
| `vite.config.js` | Scans the games folder at build time |
| `src/forge.js`, `server/forge/` | The Cartridge Forge: dashboard and backend (dev server only) |

The two playable carts (`star-catcher`, `neon-dodge`) and the three coming-soon carts are samples. Delete their folders when your own games are in.
