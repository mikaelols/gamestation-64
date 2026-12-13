# Vikersund GP: speed skating at Bislett, Oslo 1952

A plan for the men's speed skating of Oslo 1952 (500, 1500, 5000 and 10,000 m) as a new Oslo 1952 event in Vikersund GP's Olympic campaign (`public/games/vikersund-gp/`), next to the jumping and the slalom and giant slalom. It follows the pattern of `vikersund-gp/SLALOM.md`. Owner's decisions (request item 5, 2026-12-12): skating sits inside the existing Oslo 1952 Games; "completing the campaign" means jumping, slalom/GS **and** skating; all four distances ship together; stand-in shapes, no Blender session; the 10,000 m WR is shown as **16:32.6**, as the owner decided; the emblem may be used.

## 1. Build order (a commit for each step)

| Step | What | State |
| --- | --- | --- |
| S1 | `mods/skate-physics.js` (pure numbers, Node) and `vikersund-gp/skate/check.mjs`; the emblem in `assets/oslo1952-emblem.webp` | **Done** (fdf07e2) |
| S2 | `mods/skate-world.js`: the Bislett bowl on top of the idling bundle through `vgp.alpineWorld.enter({ group, light, dispose })` (it hides the jumping world, sets fog and light, and gives it all back), with the oval, snowbanks, painted crowd terraces, the inner rink, the lap-board man, the starter, two box-built skaters; the exterior (concrete arches, roof flags, queue, painted bygård fronts, snowy humps) | Built |
| S3 | `mods/skate.js`: one race (`vgp.skate.race({ D, lane, me, opp, frac, records, title, pair })` → `{ time, laps, opp }` or `{ quit }`): keys, camera, HUD (the alpine events' broadcast look, see *The look* below), pistol and smoke, bell, lap-board, pause; the film look from `alpine.js` (`vgp.alpine.film`; `vgp.skateWorld.filmFull` asks for full strength in the broadcast shots) | Built |
| S4 | `mods/skate-event.js`: the fields (section 5), the pairs, the banner with WR and OR, the record check, the hand-over to `olympics.js`'s `finish()`; loaded in `index.html` after `alpine-event.js` | Built |
| S5 | `olympics.js`: four events `oslo52-500`, `-5000`, `-1500`, `-10000` (`kind: 'skate'`, in the order of the race days) at the end of Oslo's list; `begin()` hands them to `vgp.skateEvent.start(state)`; `finish()` plays the Bislett medal ceremony for skating (alone too, not only in a run), and the Bislett closing at dusk when every Oslo 1952 event is done (in a run after the 10,000 m; alone the first time all are played, `saved.osloClosed`). `menu.js` names the sport and the venue | Built |
| S6 | The ceremonies in `skate-world.js`: wooden podium on the infield, Princess Ragnhild, three flags rising, a shared step for a tie to the tenth; the closing at dusk with the flame and the emblem. `olympic-flags.js` paints `NED` and names it (not a choosable nation) | Built |
| S7 | Anticlockwise: `at()` in `skate-world.js` mirrored in x, so the skaters turn left; phases keep their meaning (finish line, starts, crossing straight, starter, lap-board and bell men), `skate-physics.js` untouched | **Done** (af999e1) |
| S8 | The Bislett models (`assets/models/skate-*.vgm`, see `vikersund-gp/models/SKATE-MODELS.md`) in `skate-world.js`: stadium, town, the skater on his rig, the officials, podium, flag poles, flame tower; cameras moved to fit them; the box shapes of S2 and S6 stay as the fallback | **Done** (7b516f7) |

**Played in a browser** (2026-12-12): the intro, the race, the results, the medal ceremony, the closing, the pause and leaving the event all work, with no console errors. The play-test found six faults, since fixed: the nation picker stayed up over the intro (`skate-event.js` closes it first); the bell rang in the 500 m (it rings from the 1500 m up, and the check counts it); the programme called every distance "Qualification + 2 rounds" (now "Pairs · one race" / "Par · ett løp"); the front page's sports left skating out; lean and sprint keys held at the end of a race carried into the next (`skate.js` lets them go at each race's start and end); and the cards of the ceremony's second shot and the closing's first shot covered the podium and the flame (they now stand at the left, the shots framing the subject to the right). To play: `npm run dev`, open `/games/vikersund-gp/index.html`, Practice → Speed skating 500 m → Compete.

**The models** (S8, 2026-12-12). `skate-world.js` reads the four files when the game starts (`vgp.skateWorld.models()`, awaited by the intro, ceremony and closing) and builds from whatever loaded; a file that is missing (or `?models=0`) leaves the box shapes of S2 and S6 in its place, file by file (the town's model is used only with the stadium's). What is modelled:

- **Stadium and town** (`skate-venue.vgm`, `skate-city.vgm`) replace the painted terrace strips, the roof box, the rim flags, the front on Sofies gate with its queues, the street and the nine bygård fronts. The ice, the lane lines and the inner rink stay drawn by code; the snowbanks, the infield's snow and the hills are in the models since the second pass (the code's flat banks and cone hills are the fallback). The two crowd sheets (`skCrowd`, `skCrowdRim`) get a painted, packed, dark-coated winter crowd (`crowdSheet()`, `rimSheet()`, one picture to a bay), and the two rows nearest the ice are model people stood by the code (below). At dusk the floodlights' lamps, the lamp globes on turn 2 and the lit windows of the town are drawn unlit and bright.
- **The skater** (`skate-skater.vgm`) is posed each frame on `meta.skateRig`, a port of `pose()` in `skate_body.py`: crouch from standing to the race's glide, the pushing leg out to the side and back on its inside edge in time with the stroke (the leg is solved hip–knee–ankle; past its reach the skate comes off the ice), in the turns both legs pushing outwards with the outside leg crossing over, arms on the back or swinging in time with the legs, the whole body leant into the turn by `S.put`. The player and the opponent keep their own suit and cap colours (`paint` and `second`). The medallists and the inner rink's skaters are the same model.
- **People and props** (`skate-people.vgm`): the starter (the smoke starts at `meta.skatePeople.muzzle`), the lap-board man with the board the code paints, the bell man whose arm swings up and shakes, Princess Ragnhild beside the podium, the podium with its own step heights, a pole and a cloth for each flag, the flame tower at `meta.skateVenue.flameAt` with the modelled flame. The filmed flame (`skFlameCard` with `assets/oslo1952-flame.webp`) is wired but off until the owner clears the film: `vgp.skateWorld.filmedFlame = true`.
- **Cameras**: the intro's outside shot walks up the street to the corner building, rings and lettering (`meta.skateVenue.outsideShot`); the intro's second inside shot ends at `[-30, 25, -40]`, in front of the roofed stand's roof; the emblem board and the flag of Norway stand over the roof's front edge (`z = -45`); the closing's first shot ends 55 m from the tower, which stands at three quarters of the width beside the card; the ceremony's two shots are unchanged and the card still stands beside the podium and the flags.

**Direction.** The oval is skated anticlockwise seen from above, left turns, as on every oval. The home straight runs along z = −28 in front of the roofed stand towards −x, the finish line is at (−50, −28), turn 1 goes round the speaker's pavilion's end, the crossing straight is the back straight (z = 28, towards +x), turn 2 goes round the corner building. The 500 m starts at the corner building's end of the home straight.

## 2. Race days and records (shown exactly so)

| Distance | Laps | Day | Weather | OR before the Games | WR | Benchmark |
| --- | --- | --- | --- | --- | --- | --- |
| 500 m | 1.25 | Sat 16 Feb 1952 | Crisp, sunny winter morning, −6 °C | 43.1 (Finn Helgesen, 1948) | 41.8 (Hans Engnestangen, 1938) | 43.2 (ties the OR) |
| 1500 m | 3.75 | Mon 18 Feb 1952 | Crisp, partly sunny afternoon, −3 °C | 2:17.6 (Sverre Farstad, 1948) | 2:13.8 (Hans Engnestangen, 1939) | 2:20.4 |
| 5000 m | 12.5 | Sun 17 Feb 1952 | Bright, clear winter afternoon, −4 °C | 8:19.6 (Ivar Ballangrud, 1936) | 8:07.3 (Hjalmar Andersen, 1951) | 8:10.6 (new OR) |
| 10,000 m | 25 | Tue 19 Feb 1952 | Milder, sunny/overcast afternoon, +1 °C | 17:24.3 (Ivar Ballangrud, 1936) | 16:32.6 (Hjalmar Andersen, 1952) | 16:45.8 (new OR) |

These numbers live in `SkatePhysics.DIST` (seconds). The intro plays the exterior, then the film-filtered weather card (venue "Bislett stadion, Oslo", the date, the weather, the temperature, the emblem), then the interior.

## 3. Physics (`skate-physics.js`)

- **The oval.** 400 m a lap, measured along the track. Phase 0 is the finish line at the end of the home straight; turn 1 (0–100 m), the back straight where the lanes cross (100–200), turn 2 (200–300), the home straight (300–400). A race of D m starts at phase `(400 − D mod 400) mod 400`. Lane centres in the turns: inner 26 m, outer 30 m (used for the lean; the official distance is the same in both lanes, as the crossing makes it on a real oval). The lanes swap where the back straight ends (event `cross`).
- **Stride markers** (the controls since 2026-12-12). The strokes come as markers on the beat: 0.42 s on the running start (the first 28 m), 0.75 s sprinting, 0.86 s cruising. The physics keeps a beat clock (`st.beat`, in beats since the shot); marker k (odd left, even right) is due at beat `ahead + k − 1` (`ahead` = 3), so the first leaves the middle of the stride bar at the shot and three are always on their way; when the tempo changes, the clock runs faster or slower and the markers speed up or slow down, they do not jump. On screen (`skate.js`) a slanted gate sits low on the left and the right of a rail, with the speed and legs readout under it, and each marker slides out from the middle to its gate, reaching it as it is due. ← or A presses for the left gate, → or D for the right; a tap on the left or right half of the screen does the same. A press counts for the marker that is due from half a beat before it to half a beat after; its quality q is a Gaussian of how far off it is (width a quarter of the beat, harsher when early). q ≥ 0.8 is **Perfect**, q ≥ 0.3 **Good**, under that, or the wrong side, a **Miss**; a marker that passes half a beat beyond its gate unpressed is a Miss too, and the next one still comes on the beat. A Perfect or Good stroke adds `gain · (0.6 + 0.4 q) · (1 − v / vmax)`; a Miss adds nothing and costs 1.2 % of the speed. He springs off the line by himself at the shot (one free push). Shift is the sprint (arms swinging): 2.2 times the push, drawing on a tank of 72 s; under a quarter of the tank the push fades to 72 %.
- **Drag.** `air · v² + μ · g · ice`: air 0.0026 (upright wool, 0.32 m²), μ 0.0052.
- **The turns.** He leans by himself: the lean follows what the turn needs, `atan(v² / (r g))` (17° to 30°), at up to 40°/s, from a few metres before the turn. A Miss in a turn loses the edge's grip: he drifts 0.55 m out (at full speed, less when slow), played out at 1.2 m/s; each good stroke in a turn holds him 0.12 m back in. 1.35 m out is the snowbank: a bump that keeps 88 % of the speed and throws him back to 0.4 m out. Being wide also costs a little drag. On the straights he comes back into his line. The old lean keys (↑ / ↓ against a lean meter) and the inside-edge stumble were removed at the owner's request after a play-test (2026-12-12): the controls were too hard and hard to understand.
- **Soft ice** (10,000 m only): ice friction × `1 + 0.7 · frac`, `frac` 0 for the first pair and 1 for the last.
- **Bell** when the last 400 m begin (not the 500 m, which is all one lap and a bit). **Lap** events at each pass of the finish line give the lap-board its last lap; `goldAt(D, s)` gives the gold schedule for its +/−.
- **Opponents** run `paceAt(D, T, t, ice)`: a kinematic run to their real time.
- Fixed step 1/120 s, deterministic.

## 4. The check

`node vikersund-gp/skate/check.mjs` (`… check.mjs tune` sweeps the two stroke gains). The scripted skater presses each marker as it is due (no lean input: there is none) and sprints once the finish is within what the tank holds; the other cases leave markers unpressed, press late or press the wrong side. Result with the stride markers (2026-12-12; `gain` 0.563 and `startBoost` 1.85, retuned because the markers keep the beat exactly and the first one leaves at the shot):

| Case | Time | Window |
| --- | --- | --- |
| 500 m | 43.2 | 42.6–44.1 |
| 1500 m | 2:19.0 | 2:18.3–2:23.2 |
| 5000 m | 8:15.3 | 8:03.2–8:20.4 |
| 10,000 m, first pair | 16:44.4 (laps 40.37 s) | 16:30–17:05 |
| 10,000 m, last pair | 17:27.2 (laps 42.15 s) | 16:45–17:40, and ≥ 0.4 s a lap slower: 1.78 s |
| 500 m, every press Good (0.2 beat late) | 45.7, +6 % | +2 to +10 % |
| 500 m, every third marker missed | 52.4, +21 % (24 Misses, 2 bumps) | +10 to +40 % |
| 1500 m, every third marker missed | 3:02.6, +30 % | +10 to +50 % |
| 500 m, every third press the wrong side | 52.6, +22 % | +10 to +40 % |
| 500 m, two in three markers missed in the turns only | 53.2, +23 % (6 snowbank bumps) | +10 to +50 %, and 2 bumps or more |
| The same Misses on the straights only | no bump | none |
| 1500 m, sloppy: every other marker missed, the rest late | 4:39.0, +99 % | finishes, +30 to +200 % |
| 500 m, nothing pressed | stops 8 m out after the push off the line | does not finish |
| The bell | none in the 500 m, once in the others, a lap from the finish | |
| Same inputs twice | identical | |

The 5000 m good run is 5 s slower than Andersen; a player who sprints earlier and holds the beat gets there. Missing every third marker takes a third of the pushes away, so the speed falls a lot even without the Miss's own cost (35 to 30 km/h in the 1500 m with no slip and no drift).

## 5. The fields

Real 1952 competitors from the four Wikipedia pages named in the request. **Checked against the pages on 2026-12-12:** every name, nation and time in `FIELD` (`skate-event.js`) was compared with the results tables of the English Wikipedia articles "Speed skating at the 1952 Winter Olympics – Men's 500 metres", "… 1500 metres", "… 5000 metres" and "… 10,000 metres" (Olympedia was not needed). Each field is now the top finishers plus a spread further down, all as the page has them, ties kept (the 44.0 bronze of the 500 m, the 2:23.4 of Ericsson and Martinsen in the 1500 m). Skaters of nations with no flag in `olympic-flags.js` (Great Britain, Hungary, Australia, Belgium) are left out. Finn Helgesen is left out of the 500 m: he skated 44.0 too but was placed 5th, behind his pair-mate Johansen, and got no medal, which the tie rule cannot show. The skaters the build sessions had put in by memory who were not on a page (Finn Hodt in the 500 m; Sverre Haugli, Gordon Audley, Pentti Lammio and Anton Huiskes in the 1500 m; Roald Aas, Lassi Parkkinen and Toivo Salonen in the 5000 m; Wim van der Voort in the 10,000 m) are gone. The medallists below were right. The pages give other world records for the 500 m (41.2, Yuri Sergeev, 1952) and 1500 m (2:12.9, Valentin Chaikin, 1952), both set at altitude in Medeo; the records in section 2 are the owner's and stay as they are.

| Distance | Gold | Silver | Bronze |
| --- | --- | --- | --- |
| 500 m | Ken Henry (USA) 43.2 | Don McDermott (USA) 43.9 | Arne Johansen (NOR) and Gordon Audley (CAN), 44.0, a shared bronze |
| 1500 m | Hjalmar Andersen (NOR) 2:20.4 | Wim van der Voort (NED) 2:20.6 | Roald Aas (NOR) 2:21.6 |
| 5000 m | Hjalmar Andersen (NOR) 8:10.6 | Kees Broekman (NED) 8:21.6 | Sverre Haugli (NOR) 8:22.4 |
| 10,000 m | Hjalmar Andersen (NOR) 16:45.8 | Kees Broekman (NED) 17:10.6 | Carl-Erik Asplund (SWE) 17:16.6 |

**The scene, second pass** (2026-12-13, after the owner played it: "the 3D stadium and skaters need to look better"). `vikersund-gp/models/SKATE-MODELS.md`, sections 6 to 8, has the list and the numbers. In short:

- **Light**: `Builder.quad`'s normals pointed down (the snow was lit from below); the sun was never aimed in the skating, so nothing threw a shadow. Now the sun stands over the back straight and follows what the camera looks at (`W.sunOn`), the stadium, the town and every figure throw shadows, and dusk is the floodlights from above.
- **The crowd's front rows**: about 1,450 people of three kinds (`skFanA`, `B`, `C`) along the wall, merged into meshes by length of the oval. Tier 2 (all, with shadows) on a machine with a mouse; tier 1 (every other one, no shadows) on a touch screen, and on any machine that falls under 42 pictures a second; `?fans=0|1|2` decides instead. Without them a painted row stands at the wall.
- **The ice** has a picture (swept lanes, stroke marks, frost at the banks) and takes shadows; the lines are 5 cm wide.
- **The race camera** is nearer and lower (6.5 m behind, 2 to 3 m up, 48° to 56°) and looks down enough to keep his skates over the stride gates; on an upright phone it goes straight behind him. `vgp.skate.CAM` holds the numbers.
- **Leaving** takes the stadium out of the scene (it used to stay standing in the jump world).

Placing is to the tenth, as the hand timing was: equal tenths share a place and a podium step.

## 6. Left out (owner's brief)

Individual spectators beyond the two front rows (the rest of the crowd is a painted sheet on the modelled terraces), clap skates, detailed figure skaters (the inner rink's skaters are the speed skater model), a touch button for the sprint and the pause (a tap on either half of the screen is a stroke), and skating from other Games.

## The look

Everything the skating puts on screen as 2D is the same broadcast as the alpine events of the same Olympics, styled in `mods/mods.css` (layout) and `mods/theme.css` (the look), each in a block after the alpine one; nothing is injected any more. All of it sits in the game's UI layer (`vgp.ui()`, `.mb-ui`) and is sized in `calc(n * var(--u))`, the type `var(--display)` in italic capitals.

- **The race HUD** is a `.vgp-alp-hud` and reuses alpine's classes: the title plate top left (`.vgp-alp-title`, the pair's number as the bib, the nation, the event, the lane in gold) with the WR and OR in a smaller plate under it (`.vgp-skt-recs`); the clock plate top right (`.vgp-alp-clock`: the time, the lap and the metres to go) with chips under it (`.vgp-alp-split`): the other skater's gap in metres, green when you lead and red when he does, and each lap's time against the gold schedule for three seconds; the countdown, the pistol's "Go!", the bell and the warnings in `.vgp-alp-msg` (`count`, `count go`, `ok`, `bad`); the help in alpine's slanted strip, under the countdown (where the eye is before the pistol, clear of the skater and the gates), gone four seconds after the shot.
- **The stride control** (`.vgp-skt-stride`): a dark rail between two slanted gates, lighter where the markers land, the size of a gate `--g` (never under 44 px). The markers are gold slanted bars with a dark edge, white as one reaches its gate, orange while the beat is quicker than the cruise (the start), red in the sprint, dull red when missed. A gate turns gold when its marker is due, then green (Perfect), dark gold (Good) or red (Miss); the word pops over the inner half of the gate and a slanted outline grows from it, both gone in half a second (no outline with reduced motion). Under the rail: the speed, the legs bar (orange under a fifth) and a red SPRINT tag; the rail glows red in the sprint. `skate.js` moves the markers by transform and opacity only, and writes a text or a class only when it changes.
- **Touch** (when alpine's `.vgp-alp-touchy` is on): a faint slanted pad over each gate, lit by a tap on its half of the screen, and alpine's pause button under the records.
- **The pause** is alpine's card (`.vgp-alp-pause`, red header).
- **The cards** (`.vgp-skt-card` from `skate-world.js`): no serif and no sepia. The lower thirds and the podium card are dark plates with a gold edge, like the 1952 alpine opening's line (gold kicker, big italic capitals); the weather board and the closing card have the pause card's red header with the kicker in it.
- **Phones**: upright, the title and the records stack in a column, the help moves under the higher countdown and the side cards drop to the foot of the picture.

## History

| Date | Change |
| --- | --- |
| 2026-12-12 | Plan written; S1 built: physics and check pass every window; emblem copied in. S2–S6 not built yet. |
| 2026-12-12 | S2–S6 built (owner: go on). The check also parses the mods. Not yet played in a browser; the fields still need checking against Wikipedia. |
| 2026-12-12 | Moved onto the new folder layout (this plan from `docs/`, the check to `vikersund-gp/skate/`, the mods and the emblem to `public/games/vikersund-gp/`) and into the README's tables. Played in a browser; the six faults of the play-test fixed (see the note under section 1), and the check counts the bells. The fields still need checking against Wikipedia. |
| 2026-12-12 | S7 and S8: skated anticlockwise, and the Bislett models in (the stadium, the town, the skater on his rig, the officials, podium, flag poles, flame tower), with the box shapes as each file's fallback; the outside shot, the intro's inside shot, the emblem board and the closing's first shot moved to fit; the filmed flame behind a switch, off. Played in a browser from intro to closing, and with the model files gone. |
| 2026-12-12 | The fields checked against the four Wikipedia results tables and corrected (section 5); the medallists were right. |
| 2026-12-12 | New controls after the owner's play-test (too hard, hard to understand): stride markers slide out to a ring on each side on the beat, each press rated Perfect / Good / Miss, an unpressed marker a Miss without stalling the rhythm; taps on either half of the screen count. The lean keys, the lean meter, the inside-edge stumble and the "same foot twice" fault were removed at the owner's request: he leans by himself, and Misses in a turn drift him towards the snowbank. Miss cost now a share of the speed (no getting stuck at 0 km/h), gains retuned to the same windows, the check's lean cases replaced by Miss cases (section 4). Played in headless Edge (the in-app browser pane was hidden and throttled): start, cruise, sprint, Misses in a turn into the snowbank and back, touch taps. |
| 2026-12-13 | The look (owner: "needs to look much better, and the UI should resemble the rest of the games in the same Olympics"): the race HUD, the stride control, the pause and the broadcast cards in the alpine events' broadcast style (section *The look*); the stylesheet `skate-world.js` injected moved into `mods.css` and `theme.css`; the race takes `pair` as its bib; the touch layer gets tap pads and a pause button. No change to the physics, the windows or the tuning; both checks pass. Looked at in the in-app browser at 1280 × 720, 390 × 844 and 844 × 390 (the pane was hidden, so frames ran only while a script drove them): intro, weather board, pre-race board, countdown, a race played by a scripted presser (hits, Goods, lap chips), the sprint and the Perfect / Miss flashes staged on a paused frame, the touch layer with the touch classes set by hand, pause, leaving, result, the ceremony's and the closing's cards; no console errors. Not checked: a real touchscreen, and the feel at full frame rate. |
| 2026-12-13 | The 3D look, second pass (owner: "the 3D stadium and skaters need to look better"): the models redone (snowbanks, infield snow, the stand's roof, the entrance, a second ring of town, hills, the skater's band and face), and the scene: normals, an aimed sun with shadows, the floodlit dusk, two front rows of model people in tiers by machine, a picture on the ice, a nearer race camera that also fits an upright phone; the stadium no longer stays in the scene after leaving. Pictures before and after from the game's cameras; both Node checks pass; not tried on a phone. |
