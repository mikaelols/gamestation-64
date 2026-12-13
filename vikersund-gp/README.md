# Vikersund GP

Ski flying on a monster hill, plus Olympic Games (Oslo 1952, Lillehammer 1994) with slalom and giant slalom, and speed skating at Bislett in 1952. This folder holds everything about the game except the game itself.

| Path | What |
| --- | --- |
| `public/games/vikersund-gp/` | The game the shelf plays: the built bundle (`assets/index-*.js`), its mods (`mods/`), models, fonts, splats and sponsor logos. Its slug on the shelf is `vikersund-gp`. |
| `vikersund-gp/models/` | The Blender scripts that make the `.vgm` models in the game's `assets/models/`. See "The models" below. |
| `vikersund-gp/alpine/` | The numeric check of the alpine physics (`check.mjs`), the edge-assist measurement (`assist.mjs`) and the loader they share (`load.mjs`). Node, no browser. |
| `vikersund-gp/skate/` | The numeric check of the speed skating physics (`check.mjs`: the scripted skater against the 1952 winning times, `check.mjs tune` sweeps the stroke gains). Node, no browser. |
| `vikersund-gp/splat/` | The splat add-on (`?splat=1`), built into the game's `assets/splat-addon.js` with `npx vite build --config vikersund-gp/splat/vite.config.mjs`. |
| `vikersund-gp/SLALOM.md` | The plan and history of the slalom and giant slalom events. |
| `vikersund-gp/SKATING.md` | The plan and history of the speed skating at Bislett, Oslo 1952. |
| `vikersund-gp/models/SKATE-MODELS.md` | The models for the speed skating at Bislett, Oslo 1952: every file and part, where it goes, what the code may colour. |

Every command here is run from the repository's root. Until 2026-12-12 the game's folder and slug were `monsterhoppet`; the shelf moves a player's achievements, label art and last-played game over to the new slug on its own.

## The mods

Vikersund GP is in the repository only as a built bundle, so its extra features are plain scripts in `public/games/vikersund-gp/mods/` that hook into the running game. Start with the comment at the top of `mods/vgp.js`.

| File | What it adds |
| --- | --- |
| `vgp.js` | The shared base: finds the game, storage, texts in English and Norwegian, dialogs, keys, a per-frame hook. Also takes away the start-up screen (the `#vgp-splash` block in `index.html`) once the game is up and the main menu has all its buttons. |
| `sponsors.js` | The one list of sponsors: name, logo, colours. Everything that shows a sponsor reads it. |
| `achievements.js` | Which achievements a jump earns. Kept in the browser and reported to the shelf. |
| `gate.js` | The starting gate: W / S (or the arrows) before pushing off. Each gate lower pays a gate compensation bonus, scaled to the hill size. |
| `record-replay.js` | A hill record the player can move, and a slow-motion side-camera replay when it is beaten. `?replay=1` plays it after every jump. |
| `cosmetics.js` | The locker's catalogue: bib number, skis, suit and helmet styles, and what unlocks them. |
| `jumper-kit.js` | Paints those onto the jumper. |
| `jumper-models.js` | Gives the jumper modelled shapes: skis with bindings, boots, body, gloves, helmet and goggles. See "The models" below. |
| `changing-room.js` | The room the jumper stands in while the locker is open: painted walls, modelled furnishing, his skis leaning on the wall. |
| `menu.js` | The front end: a shell with the name, a profile chip (nation, achievement points, medals), a rail (start or continue the Games on Space, Olympic Games, Practice, Leaderboard, Achievements, Locker, How to play, Settings), pages for the Games and for practice, home cards and a key bar. Also the Achievements and Locker screens. The game's own menu stays in the page, hidden: its buttons are pressed from here. |
| `theme.css` | The look of the whole game, loaded last: Barlow Condensed italic capitals (the game's `--px` and the mods' `--px-font` both point at it), slanted buttons, glass panels, and the front end's layout. |
| `sponsor-boards.js` | "Presented by": the logos of the sponsors marked `presents` in `sponsors.js`, in a strip on the scorecard and one at a time on the replay. |
| `olympic-flags.js` | The Olympic mode's 20 nations (and Russia, which cannot be chosen) and their flags, drawn on a canvas, as they were in 1952 and in 1994. |
| `olympic-hills.js` | The Olympic hills as real shapes: Holmenkollbakken 1952 (K-72) and the two Lysgårdsbakken hills of 1994 (K-90, K-120). Swaps the hill under the running game and builds the world again on it; the flying hill comes back when the event ends. |
| `olympic-venue.js` | The Olympic hill: the rings on boards, a burning cauldron, Norwegian flags, mist and timber for Oslo 1952, dusk and northern lights for Lillehammer 1994. Also the medal ceremony on a podium (King Haakon VII, King Harald V or President Zelenskyy hands out the gold) and the closing ceremony. |
| `olympic-arena.js` | What stood round the hills then. Oslo 1952: the in-run on a timber scaffold tower with a lift tower, plank walls, grandstands and a bowl of terraces, a judges' tower, the royal stand. Lillehammer 1994: the second hill of the pair beside the first, and a stadium round the shared outrun. The nations' flags on the rim; no advertising, wind nets or (in 1952) floodlights. |
| `olympic-director.js` | The producer of the Olympic broadcast: camera shots with cuts through a dip to black, cinema bars, title cards and a drum-and-brass sting. It makes the opening of each event (the arena from afar, the in-run from below, the crowd and the flame, the view from the top) and gives the medal ceremony its shots (close-ups, the presenter followed in, the speech side by side, the flags from below, a crane shot to end). |
| `alpine-physics.js` | The alpine skier as a ski on snow, after `vikersund-gp/SLALOM.md`: the edge carves a radius, too much edge or a pivot skids, snow friction and air drag slow him, and his weight fore and aft is pushed by the hill and held by the player (the balance bar), a fixed step of 1/120 s. No graphics, so it also runs in Node. |
| `alpine-course.js` | The alpine hills (Hafjell for 1994, Norefjell and Rødkleiva for 1952, with Rødkleiva's steep wall), their bends in plan (`hill.warp` bends the picture; the physics stays straight), the courses and their gates in sections with hairpins, flushes and delay gates, the gate rules (missed gate, straddle, fall, out of the piste), and the scripted driver that skis every course to give the times the opponents are measured by. `node vikersund-gp/alpine/check.mjs` checks the physics and the driver against real figures. |
| `alpine-world.js` | The alpine slope on screen: groomed snow with dye lines and ruts, gates that bend and whip back, nets, pads, the start house, the finish with its clock and scoreboard, trees, spectators, snow spray and ski tracks. The jumping world is hidden meanwhile and comes back as it was. Uses the modelled parts (`assets/models/alpine-*.vgm`) when they are there, plain shapes otherwise. |
| `alpine-skier.js` | The alpine skier's figure, posed every frame from the simulation: lean, angulation, the punch at a slalom pole, the tuck, a stumble, a fall. |
| `alpine.js` | One alpine run: takes over from the jumping game and hands back after, keys (A / D or the arrows to edge, S or down to tuck, Space to pivot and push out) and touch (a steering zone on the left, two buttons on the right), the chase camera, the HUD with splits, its own sound and its own pause (Esc). In the 1952 slalom: the spectator's view at the rope (C, or a button on a phone), a replay after each run (Space skips it), the opening cut from the rope, and an old-film look (switched off in the pause card, and with reduced motion). `?alpine=gs` or `?alpine=sl` goes straight to a run (`&run=2` the second course, `&kit=sl2020` another ski, `&venue=rodkleiva` or `&venue=norefjell` the 1952 hills, `&auto=1` lets the driver ski). |
| `alpine-event.js` | Giant slalom and slalom as Olympic events: the field of invented skiers, the start order, two runs with the best 30 going on, the boards between runs, the result. |
| `skate-physics.js` | The speed skater on the 400 m oval at Bislett, after `vikersund-gp/SKATING.md`: strokes as markers on the beat, each rated Perfect, Good or Miss, add speed; he leans in the turns by himself and Misses there drift him towards the snowbank; the legs tire and the sprint spends them, the lanes cross on the back straight. A fixed step of 1/120 s, no graphics, so it also runs in Node: `node vikersund-gp/skate/check.mjs` checks it against the 1952 winning times. |
| `skate-world.js` | Bislett stadion in 1952 on screen, through `vgp.alpineWorld`, from the skating models (`assets/models/skate-*.vgm`, see "The models"): the stadium and the town round it, its crowd painted on with two rows of model people in front (fewer on a touch screen or a slow machine, `?fans=0|1|2`), the oval with its lanes and snowbanks (skated anticlockwise), the sun and its shadows, the officials, the Olympic flame on its tower; the skater on his rig, posed every frame; the opening shots, the medal ceremony on the infield and the closing at dusk with the lamps lit. A model file that does not load leaves box shapes in its place. `vgp.skateWorld.filmedFlame = true` shows the filmed flame (off until the owner clears the film). |
| `skate.js` | One speed skating race: takes over from the jumping game and hands back after, keys (Space for the running start's markers, then ← / → or A / D as each stride marker lands in its gate, or a tap: anywhere on the start, then on that half of the screen; Shift sprints), the camera, the HUD in the alpine broadcast look (styled in `mods.css` and `theme.css`) with laps, splits and legs, the bell for the last lap, its own sound and its own pause (Esc). |
| `skate-event.js` | The men's 500, 1500, 5000 and 10,000 m as Olympic events: the real 1952 field drawn into pairs with the player in one, the banner with the world and Olympic records, one race against the pair's other skater, the result to the tenth, the record check. Uses the Oslo 1952 emblem (`assets/oslo1952-emblem.webp`). |
| `olympics.js` | The Olympic mode itself (the main menu's big button and practice screen call `vgp.olympics`): the Games as one run: one nation, the events one after the other (kept between visits; any event can also be jumped alone), the rounds against invented jumpers, the boards between jumps, the medals kept in the browser. The cinematics (the opening shots, the medal ceremony, the closing ceremonies) belong to the run; an event jumped alone ends on its result board. Winning every gold in one run ends in a closing ceremony of its own: the jumper marches in at night as flag bearer, under fireworks, before the flame goes out. Each event is jumped on its own hill (`olympic-hills.js`) with the points of that hill size. Both Games also have giant slalom and slalom (`alpine-event.js`): Oslo 1952 at Norefjell (one run) and Rødkleiva, timed in tenths; Lillehammer 1994 at Hafjell. Oslo 1952 also has the men's speed skating at Bislett (`skate-event.js`). |

The bundle itself carries a few small hooks for them, each noted where it is used: the `__gs64jump(result)` call in the scoring function, `__vgpHillRecord` where the hill is built and in the menu's record tile, and `__vgpJumper = { rig, anim, shadow }` where the jumper is set up (the changing room and the jumper models use it), and `__vgpSponsors` where the hill's sponsor list is set (function `Lg`'s list: the fence banners, the tower's panels and the window stickers go through it in turn, and the fence banners run the whole landing hill), and for the Olympic hills `__vgpMakeHill(numbers)` just before the function that makes the hill (`Eu`) and `__vgpResetSim()` just before `Yp` (it forgets the hill the game keeps for its own trial jumps). For the landing (`mods/landing.js`: a landing set inside the bar's green zone is stood however hard the touchdown, and the zone narrows on long jumps) there are `__vgpLandBar` on the landing bar's numbers (`ah`) and a `__vgpLanding(touchdown, limits)` call at the top of the function that names the landing (`Lp`). A new build of the game needs those again. The alpine events need no hook of their own: they hide the jumping world, add their own and hand it back, through what `vgp.js` already offers.

**Adding a sponsor:** put the logo in `public/games/vikersund-gp/assets/` and add a line to `mods/sponsors.js`. It then appears on the fence banners, the tower and the windows. The banner picture has room for eight sponsors. Add `presents: true` to name it under "Presented by" on the scorecard and the replay. The patches on the jumper's thighs (`sponsorPatch` in `mods/jumper-kit.js`) name their sponsor by its place in the list.

## The models

The jumper and the changing room's furnishing are modelled in Blender, by scripts, and read by the mods from small files in `public/games/vikersund-gp/assets/models/`.

The game builds its jumper from stretched balls and tubes. `mods/jumper-models.js` swaps the geometry of those 16 meshes for shapes modelled in Blender. The meshes, their materials and the rig stay, so the poses, the replay and the locker's painted pictures work as before. The models are two small files in `public/games/vikersund-gp/assets/models/`: `skis.vgm` (the ski with its binding) and `jumper.vgm` (hips, chest, head, goggle lens, thigh, shin, upper arm, forearm with glove, boot). About 15,000 triangles for the whole jumper, 150 kB together.

**Building them** needs Blender 4.2 or newer. It runs headless and writes all the files (the jumper's two and the changing room's `room.vgm`):

```powershell
& "C:\Program Files\Blender Foundation\Blender 4.2\blender.exe" --background --factory-startup --python vikersund-gp/models/build.py -- --render shots
```

`--render <folder>` also saves check pictures (each part, the whole jumper standing, the changing room) to look at before opening the game; leave it out to only export. `--only skis`, `--only jumper` or `--only room` builds one file. Building again gives the same files, byte for byte. In the game, `__vgp.models.reload()` in the console reads the files again without loading the page again.

| File in `vikersund-gp/models/` | What it holds |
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

**The alpine models.** The slalom and giant slalom events have their own skier, kit and course, in five more files that the same build writes. `vikersund-gp/SLALOM.md`, section 7, is the list of every part: its size, its origin, how it is coloured and its triangle budget. Change that section first when a part changes, because the alpine mods build their stand-in shapes from it.

| File | Script | What it holds | Triangles |
| --- | --- | --- | --- |
| `alpine-gates.vgm` | `alpine_gates.py` | The slalom pole and its base, the giant slalom pole and its cloth. | 162 |
| `alpine-gear.vgm` | `alpine_gear.py` | The slalom and giant slalom skis of 1994 with plate and binding, the pole, the slalom hand guard. | 1,084 |
| `alpine-skier.vgm` | `alpine_body.py` | The racer of 1994: hips, chest, bib, head, lens, upper arm, forearm with a fist, thigh, shin with the boot's cuff, shin guard, boot. | 5,476 |
| `alpine-venue.vgm` | `alpine_venue.py` | Start house, its name board, wand and clock; finish post, banner, scoreboard and its face; net post and net, padded fence, TV tower; two spectators, a gate judge, two spruces, a flag pole. | 2,006 |
| `alpine-1952.vgm` | `alpine_1952.py` | Oslo 1952: cap and round goggles, sweater, cloth bib, wide trousers, leather boot, wooden ski with a cable binding, bamboo pole, a board hut, rope with pennants, a spectator in coat and hat. For the corridor of people: four crowd figures, each arms down and arms up, a gate keeper with a shovel or a spare pole and his head as a part of its own, the 2.2 m gate pole and its cloth, two dark spruces. | 6,691 |

`--only alpine-gates` (or `alpine-gear`, `alpine-skier`, `alpine-venue`, `alpine-1952`) builds one of them.

**The skating models.** The speed skating of Oslo 1952 at Bislett stadion has four more files from the same build, and one picture. `vikersund-gp/models/SKATE-MODELS.md` is the list of every part: its size, origin and facing, the skater's joints and poses, where things stand round the oval, which colours the code may set, and where the cameras fit. Change that note first when a part changes: the skating mods are written from it.

| File | Script | What it holds | Triangles |
| --- | --- | --- | --- |
| `skate-skater.vgm` | `skate_body.py` | The skater of 1952: tights, a knitted sweater, a cap over the ears, mittens, low boots on long fixed blades. The alpine skier's rig (`meta.skateRig`). | 4,620 |
| `skate-people.vgm` | `skate_people.py` | The starter with his pistol up, the lap-board man and his board, the bell man and his bell arm, Princess Ragnhild, the wooden podium, a flag pole and its cloth, the flame's bowl on its tower, a modelled flame, a card for the filmed flame; three spectators of a few boxes each for the crowd's front rows. | 3,222 |
| `skate-venue.vgm` | `skate_venue.py` | Bislett round the ice: terraces and their crowd, the long roofed stand, the small roofed stand, the corner building with the rings and the lettering, the speaker's pavilion, floodlight masts, lamp posts, flags; the snowbanks along the lanes and the infield's snow; the people at the entrance. | 14,648 |
| `skate-city.vgm` | `skate_city.py` | Two rings of apartment blocks under snow, their windows dark and lit, a church, a works chimney, the streets and the snow out to the wooded hills (`skHills`). | 6,076 |

`--only skate-skater` (or `skate-people`, `skate-venue`, `skate-city`) builds one of them. They follow the alpine models' rules, with these differences:

- **Every part's name starts with `sk`**, so the skating parts and the alpine parts can share one table.
- **The stadium and the town are in the world's frame**, not a frame of their own: the oval of `mods/skate-world.js`, its middle at the origin, the ice at y = 0. `at(p, d)` in `skate_venue.py` is the code's function as it was when the oval was skated clockwise (the code's `at` is now mirrored in x, so a phase there is a phase at the other end here; the parts themselves are in world coordinates and fit as they are), and the bowl's numbers at the top of that script (where the front wall, the terraces, the rim and the outer wall are) are also in the file as `meta.skateVenue`. The ice and its lines stay with the code; the snowbanks along the lanes, the infield's snow and the bank round the inner rink are modelled (in `skTerraces`), each bank made to hold the flat strip the code still draws in its place. `SKATE-MODELS.md`, section 7, lists the changes the scene code is waiting for.
- **The crowd is a picture the code paints** onto two parts with texture coordinates, `skCrowd` (the terraces) and `skCrowdRim` (the people along the top): once on each of 22 bays. The lap-board's face and the flag's cloth are painted by the code too.
- **The skater's skate has its origin on the ice**, under the ankle, and `meta.skateRig.ankle` is the ankle's height over the ice.
- **The lettering on the corner building is made from Blender's built-in font**, so it needs no font file and builds the same everywhere.
- **`assets/oslo1952-flame.webp`** is not built: it is 64 pictures (8 x 8, 256 px each, on black, 12 a second, looping) cut from a film of a flame that the owner supplied, for `skFlameCard`.
- **The check pictures `bislett-*.png` are taken from the game's camera places** (`SHOTS` in `skate_venue.py`, through `vgpm.view`): the race camera on both straights and both turns, the intro, the ceremony, the closing, and the corner building from the street. After each file the build prints every part's triangles against its budget (`BUDGET` at the top of the script) and writes `OVER` beside one that has passed it.

They follow the jumper's rules (the same frame, limbs and boots once for the right side, a ball at every joint) with these differences:

- **Colour is in the corners, and there are no painted pictures to wrap.** A `paint` face carries a shade that the game multiplies onto the first team colour (or the gate's red or blue), a `second` face the same for the second team colour, and a `solid` face its own colour. `vgpm.shade(zone, tone)` makes the material. In the check pictures the two team colours are shown as red and blue.
- **Texture coordinates only on the parts the game paints a picture onto**: `gsPanel`, `bib`, `bib52`, `startBoard`, `finishBanner`, `scoreFace` and `netPanel`; and on `flagCloth52`, where they tell the game how far a corner is from the pole when it waves the cloth. Each is a part of its own, so no other face needs a place in the picture.
- **The skier's joints are in the file.** `alpine-skier.vgm` carries `meta.rig` (`RIG` in `alpine_body.py`): where hip, waist, neck and shoulder are, how long the limbs are, how high the ankle is, where the fist is. The game builds its skeleton from those numbers, so a change of proportions is made in the script alone. `alpine-gear.vgm` and `alpine-1952.vgm` say the same for the kit (`meta.gear`, `meta.gear52`): how high the boot stands on the ski, where the ski's tail and tip are, where the pole's tip is.
- **The boot is in two parts.** The lower shell and the sole are `boot`, and stay on the ski. The cuff, its two buckles and the power strap are on `shin` and turn with it on the ankle, as on a real boot, so the ankle closes however far the shin leans.
- **A 1952 part takes the place of the 1994 part of the same name without the "52"**, on the same rig. The arms are shared.
- **The 1952 crowd is drawn in the thousands**, so a figure is a little over a hundred triangles, and comes twice on the same spot: arms down, and arms up under the same name with "Up". The coat is `paint` and the hat `second`, both in a light shade, so the game's tint is the colour.
- **The check pictures pose the whole skier** in the run, deep-turn and tuck poses (`pose()` and `POSES` in `alpine_body.py`: a small copy of the game's rig, with two-bone legs). Look at those after any change to a limb: a joint that opens shows there.
