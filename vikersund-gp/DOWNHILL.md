# Vikersund GP: the men's downhill, Oslo 1952

A plan for a third alpine event at the Oslo 1952 Games: the men's downhill at Norefjell, Saturday 16 February 1952, 13:00. It is built on the slalom and giant slalom code, and `vikersund-gp/SLALOM.md` is its foundation: read that first (sections 2 to 6, 8, 12 and 13, and the History), then this. Where this file is silent, SLALOM.md's rule holds. Two sessions build from this file: a **coding session** and a **modelling session** (Blender). Section 10 says who owns which files.

Nothing here is built yet. All numbers are start values, to be tuned inside the windows of section 4.

## 1. The race, as it was

From the Wikipedia article on the event and a newsreel of the Games (`youtube.com/watch?v=JW86u00vEJ8`, the downhill is at 0:26 to 0:50; read from about a dozen stills, not watched in motion).

| | |
| --- | --- |
| Venue | Norefjell, Krødsherad |
| Start | 16 February 1952, 13:00 |
| Length | 2.60 km |
| Vertical drop | 750 m, from 940 m above the sea to 190 m, near Lake Krøderen |
| Winner | Zeno Colò (ITA), 2:30.8: 62.07 km/h on average |
| Field | 81 starters from 27 nations; timed by hand in tenths |

What the newsreel shows:

1. **Above the trees:** open, wind-packed snow with bare rock and a frozen lake far below. Officials in dark coats stand on the course itself.
2. **The skier in the air** off a crest, skis hanging, a cloth bib with a large number, a crowd on the bank beside the crest.
3. **The forest:** a straight cut through tall, dark spruce, 20 to 25 m wide, the crowd along one side for its whole length, the lake in the gap at the bottom.
4. **The style:** fairly upright, feet together, arms flung wide and poles out when the balance goes; the crouch is a bend at the waist, not a modern tuck.
5. **The finish:** a small boarded hut, a rope, people close to the line.

## 2. Decisions in short

| Question | Decision |
| --- | --- |
| Discipline id | `dh`. Venue `norefjell` gets a `dh` course beside its `gs`. Kit `dh1952`. Event id `oslo52-dh`. |
| Length | **The real length**: 2.6 km, 750 m of drop, a run of about 2:30. This is the user's word, and the one place the "shortened hills" decision of SLALOM.md (section 11, point 5) does not hold. |
| Runs | One run, tenths. |
| The field | The 18 real racers the user listed, with their real bibs, and the player as a 19th starter. This is the one event whose names are real (the user's word); the other events keep invented names. |
| The field's times | Each racer's real time, with a little chance, on normal. Not the driver's time times a factor. The course is tuned until the driver, and a good run by hand, land where the real times are (section 4.4). |
| Bends | **Skied, not only drawn.** On this course the centre line's curvature acts on the skier (section 3.3), so a bend in the picture must be turned through. The four existing courses stay as they are. |
| Gate rule | A missed control gate disqualifies (SLALOM.md, section 11, point 4). A pole taken on the body knocks the skier off balance. |
| New bundle hook | None. |
| Film look | The existing 1952 film look (`alpine.js`), a quarter strength in play. |

## 3. Physics: what is added

Everything in `alpine-physics.js` and `alpine-course.js` stays deterministic, fixed step, and loadable in Node. **Nothing may move the existing courses:** `node vikersund-gp/alpine/check.mjs` must still pass with `REFERENCE` and every window of SLALOM.md 4.8 unchanged. Every addition below is switched on by the `dh` discipline, the `dh1952` preset or a field in the venue.

### 3.1 The ski and the crouch

| Preset | Length | `R_sc` | `φ_max` | `edgeRate` | `Ω` | `f` | `Ω_pivot` | `φ_tuck` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `dh1952` | 2.20 m | 80 m | 45° | 200°/s | 0.6 | 0.2 | 1.8 | 16° |

Snow `pack52` (built: `μ_k` 0.11, `μ_flat` 0.35, `μ_edge` 1.7; `soft52` made the run too slow to reach 2:30 on this hill). The body's drag area is the preset's own: the crouch of 1952 is a bend at the waist with the knees together and the arms forward, not a tuck: `CdA` 0.28 in the crouch (0.20 is the modern tuck), 0.52 in a turning stance, 0.65 standing up or with the arms out (built; the plan's 0.30 / 0.45 / 0.62 left the crouch worth too little against the bends). `Ω` is 0.6, not 0.8: with 0.8 the skid lost too little.

**Holding the crouch** (Shift, or the lower right button):

- less drag, so a higher top speed (it is worth about 15 km/h on a schuss);
- the edge is held under `φ_tuck` and changes at half the rate, and the skier's own steering (`Ω`) is 40 % of normal: steering is stiff;
- the balance zone is 25 % narrower and the pushes from rolls, ruts and landings are 1.5 times larger (3.4);
- the picture and the sound say so (5.2).

**Out of the crouch, a hard turn is a skid.** With the edge held full and no crouch above about 15 m/s, the long ski cannot carve the turn, so the steering term and the slip angle grow and the skier throws a wide skid. That is how speed is scrubbed before a forest turn. It should come out of SLALOM.md 4.3 and 4.4 with the preset above; tune `Ω` and `Ω_pivot` until a full-edge turn from 25 m/s loses 5 to 7 m/s in 1.5 s. Space (pivot) still brakes harder and straighter.

### 3.2 Crests, flight and the pre-jump

The hill has **five crests** (4.1). A skier who meets one fast and does nothing leaves the snow for about a second (SLALOM.md 4.2 already does this: the load goes to nothing).

- **In the air:** drag area as standing up (the arms go out), weight drifts forward, nothing steers.
- **The landing:** the push back on the balance marker grows with the speed into the snow, as now. Landing with the marker outside the zone, or a landing harder than 3.5 m/s into the snow, is a stumble (7 % of the speed, the skis flat for 0.3 s). Landing far outside is a fall.
- **The pre-jump.** A new moment: the player **lets go of the crouch**, or **presses weight back** (S / ↓ / thumb down), 0.15 to 0.5 s before the snow drops away. The skier folds and lets the crest pass under him. Built (`PRE` in `alpine-physics.js`): the pre-jump is live for 0.5 s; while it is, the skier stays on snow whose load would be down to −1.2 g (−0.6 g was not enough at 90 km/h); if he leaves it all the same, his velocity is turned down along the line of sight to the snow beyond the crest, by up to 4°. A landing jolt (`landJolt` 0.9 of the speed into the snow, in m/s, taken off the speed along) is what makes the long flight slower; with 0.3 the flown run was faster than the swallowed one. The aim: a flight of 0.3 to 0.45 s instead of 0.9 to 1.1 s, a landing less than half as hard, and 2 to 4 km/h kept at each crest. Too early (more than 0.5 s) and it has run out; holding the crouch through the crest is the long flight.
- It reads on screen as "Pre-jump" («Forhopp») for a second when it is timed, and nothing when it is not.
- The driver pre-jumps every crest. Easy difficulty pre-jumps for the player when he is in the crouch 0.3 s before a crest.

### 3.3 Bends that are skied

On the four existing hills `hill.warp` bends the picture and the physics runs straight. For a venue with `curve: true` (only `norefjell.dh`) the physics adds the centre line's curvature: each step, a sideways acceleration `v_x² · κ_plan(x)` towards the outside of the bend, where `κ_plan` is the `kappa` the plan already gives. The skier must hold an edge against it or drift to the outside rope; the load, the lean, the balance pushes and the snow friction all see it as a turn, because it is one.

- The driver's line and speed plan add `κ_plan` to the curvature of their own line.
- The bank of each bend (SLALOM.md 6.1) takes part of it, as on a real hill.
- If this proves unstable or unreadable after an honest try, the fallback is gates set far across a straight frame (delay gates, 10 to 14 m across); write in the History which was built and why.

### 3.4 Balance on a downhill

`BAL` gets a `dh` scale beside `gs`: top speed 27 m/s for the narrowing of the zone, every push 2.2 times slower and 1.3 times larger than in slalom. New pushes:

| Push | Size | Way |
| --- | --- | --- |
| Rough, hand-packed snow (a patch, 4.1) | a deterministic rattle from the place on the hill (no `Math.random`): ±0.5 a second at 25 m/s, 1.5 times that in the crouch | both |
| A roller | SLALOM.md's lip and hollow push, as it is | back over the top, forward in the dip |
| A pole taken on the body | 15 % of the speed, a stumble, the marker thrown half a zone | back |

Difficulty helps as in SLALOM.md 4.11.

## 4. The course

### 4.1 The hill

One hill, in `VENUES.norefjell.dh`. The pieces are map lengths; `makeHill` scales them to the drop.

```
drop: 750, curve: true, snow: 'soft52'
pieces (start values):
  [120, 20]            the start pitch, off the summit shelf
  [260, 13]            the open ridge                     · mountain
  [180, 24, 10]        crest 1 into the first drop        · mountain
  [240, 14]            rollers                            · mountain
  [160, 22, 9]         crest 2                            · mountain
  [230, 12]            the flat above the treeline (the crouch pays here)
  [170, 26, 9]         crest 3: the plunge into the forest
  [220, 15]            the forest corridor, tight turns   · forest
  [150, 23, 9]         crest 4                            · forest
  [260, 13]            forest S-bends                     · forest
  [140, 25, 10]        crest 5: the last pitch            · forest
  [240, 9]             the run-in to the finish by the lake
```

About 2,450 m on the map and 2,570 m along the snow, 17° on average, 26° at the steepest. A crest is the short join (third number) into a steeper piece; tune the join so an unprepared racer at racing speed flies 0.9 to 1.1 s, and add a knoll on the lip if the join alone does not do it.

- **Two halves.** `treeline: 0.47` (a share of the length). Above it the piste is 60 m wide and open; below it a corridor 24 m wide. The width therefore changes along the hill (`widths: [[0, 60], [0.44, 60], [0.5, 24], [0.93, 24], [1, 40]]`), which the hill, the "left the piste" rule, the world and the bank must all read. Today the width is one number.
- **Plan** (`plan`, the same form as the other hills): above the trees three long bends of 20° to 30° over 180 to 240 m; in the forest four tight ones of 35° to 55° over 70 to 110 m, two of them as an S, each after a pitch so the racer arrives fast. Bank 4° above the trees, 7° in the forest. **Built:** that plan gave a run of 95 s. `DH_PLAN` has five bends above the trees (25° to 40° over 60 to 120 m) and nine in the forest (50° to 60° over 40 m, mostly in S-pairs), so the forest has to be braked for.
- **Pieces, built** (`DH_PIECES`): `[110,20] [250,11] [80,27,4] [250,14] [80,29,4] [260,11] [140,27,4] [230,15] [120,30,4] [260,13] [120,29,4] [240,9]`: 2,594 m along the snow. The joins into the crests are 4 m, not 9 or 10: at the driver's speed at the lips (about 70 km/h) a longer join gave no flight.
- **Rollers:** `rolls` as on the other hills, and three or four soft knolls (0.6 to 1.0 m) on pieces 4 and 10.
- **Rough patches:** `rough: [[from, to, zFrom, zTo], ...]` as shares of the length and metres across: six to eight patches of 30 to 60 m, mostly on the outside of bends and after crests. On a patch: `μ_k` + 0.02 and the rattle of 3.4.
- **Wind** on the ridge is picture and sound only.

### 4.2 Control gates

- **26 gates** (the rule: 24 to 28). A gate is two flags 8 to 12 m apart, each a cloth banner between two rigid wooden poles; the whole gate is red or blue, in turn. The racer passes between the flags.
- They are not turning poles: they stand at every bend (entry and apex), at every blind crest (so the line over it is fixed) and where the corridor narrows; 60 to 140 m apart. They are placed by hand in the venue (`gates: [[share of the length, z of the middle, width], ...]`), not by the seeded setter, so the course is the course, the same every time.
- Passing is SLALOM.md 6.2's rule (both feet between). Missed: disqualified, "Missed a gate: disqualified" («Portfeil: disket»). Stiff poles: a pole within 0.3 m of the body's middle is the knock of 3.4; two in a row a fall.
- First gate 60 m from the start, last 80 m above the finish.

### 4.3 The driver

`DRIVE.dh`. As the giant slalom driver (SLALOM.md 6.4) with these differences (built; besides, it tries its best input once more with the crouch, `tuckTry`, and a driver that crouches always never pivots): it looks 1.6 s ahead; it crouches whenever its line's curvature (with `κ_plan`) is under what `φ_tuck` holds; it stands up and skids to scrub speed before a bend its plan says is too fast; it pre-jumps every crest; its line through a gate is the gate's middle third, on the inside of the bend. One run may take 6 to 10 s to compute: its time goes in `REFERENCE` (`'norefjell/dh/1/dh1952'`) and the game never drives it live.

### 4.4 Real figures, and the check

`check.mjs` gets a downhill part (and `check.mjs dh` runs it alone):

| Case | Window |
| --- | --- |
| The hill | drop 750 m ± 1; along the snow 2,500 to 2,650 m |
| The driver's run, `dh1952` | **2:26 to 2:32** (Colò: 2:30.8); average 60 to 64 km/h; top speed 85 to 97 km/h; 26 of 26 gates; peak load 1.6 to 2.8 g |
| Flight | with the pre-jump at all five crests: no flight over 0.5 s. The same run with the pre-jump switched off: at least four flights of 0.8 to 1.2 s, and a slower time |
| The crouch | the same run never crouching is at least 8 s slower; crouching through every bend goes out |
| A schuss | on the flat above the treeline the crouch is worth 12 to 18 km/h after 10 s |
| A skid | from 25 m/s, full edge, no crouch: 5 to 7 m/s lost in 1.5 s |
| A person | a stand-in like `assist.mjs`'s (picks a side 0.15 s late, crouches on the straights, pre-jumps three crests of five) finishes clean in 2:30 to 2:42 |
| The others | every existing case and window passes, `REFERENCE` unchanged for the seven existing courses |

Speed is held down by the hill's shape, the bends, the soft snow and the 1952 crouch's drag, not by a cap. If the driver cannot be brought inside 2:26 to 2:32 without breaking the top-speed window, change the pieces (flatter flats, tighter forest bends), not the windows; a window that had to move is named in the History.

## 5. Controls and feel

### 5.1 Inputs

SLALOM.md 5.1 as it is: edge on A / D or the arrows (with the edge assist of the giant slalom), weight on W / S, crouch on Shift, skid on Space; touch as there. The start is the 1952 push-off with skating strokes. New in this event: the pre-jump (3.2). The key and touch hints before the start name it: "Let go of the crouch just before a crest" («Slipp hockeyen rett før en kul»).

### 5.2 How it reads

- **The crouch:** the camera closes in 15 % and drops 0.3 m, the field of view opens 6° more, the wind's roar rises, the skis rattle. The figure bends at the waist, knees pressed together, arms forward or out to the side for balance (a new pose in `alpine-skier.js`, `crouch52`; not the 1994 tuck).
- **Rough snow:** the skis shake (the figure's skis and shins, a fast small camera shake, a rattle in sound), and the track is broken.
- **A skid:** the tall plume of the 1952 slalom, thrown wide to the outside of the turn, and the scrape.
- **A flight:** the arms go out, the camera rises a little behind him and drops with the landing; a thud and a jolt on landing; a burst of snow.
- **Speed:** SLALOM.md 5.5. The camera is the giant slalom's, a little further back above the trees (the open mountain needs the horizon) and nearer in the forest, where trunks, bales and people pass the lens.
- **HUD:** time in tenths, km/h large, gate n of 26, three intermediate times (at 25, 50 and 75 % of the length) against the leader's, the balance bar, the danger shimmer. Built: the splits are against the player's own best run, as in the other alpine events, not the leader's (the field's times are not split).
- **Replay:** not the whole run (it would take 100 s): the five crests and the finish from the rope, about 25 s, Space skips. The opening (in a run of the Games) is three shots: the start on the summit with the lake below, the plunge into the forest from the bank, the finish from the lake side.

## 6. The world

All in `alpine-world.js`, switched by `disc === 'dh'`, with stand-ins first (SLALOM.md, section 8) and the modelled parts of section 9 when the file is there.

- **Light:** 13:00 in February at 60° north: the sun 17° up, from the side and a little ahead; crisp and bright, long blue shadows of trees, people, bales and poles across the track; a pale clear sky. The 1952 slalom's light is warmer and lower; this one is colder and clearer.
- **Above the trees:** wind-packed snow with sastrugi lines, rock outcrops with snow on top beside the course and in the distance, a few dwarf birches near the treeline, snow blowing low across the ridge. Far below and ahead, the frozen Lake Krøderen (a flat pale plain) with dark forested hills beyond it. No ropes: the edges are marked by fir branches laid on the snow every 6 to 8 m. A few officials in dark coats on the course, as the gate keepers of the slalom.
- **The forest:** from the treeline down, `spruce52` and `spruce52Wall` from the rope back, dense and dark, as at Rødkleiva. The lake shows in the gap ahead on the straights.
- **Trackside:** stacked straw bales on the outside of every forest bend and round every tree or rock near the line; wooden snow fences along the outside of the crests and the last 300 m; fir branches along both edges all the way. No nets, no pads.
- **People:** thin above the trees (small groups at the crests), a line along one side of the corridor, and from 80 % of the length down a dense crowd behind wooden fences on both sides, eight deep at the finish. The existing `crowd52` figures, arms up as he passes.
- **Gates:** the banner flags of 4.2, glowing a little as the other gates do, with the marker over the next one.
- **Finish:** a boarded hut, a rope, a finish banner between two poles, timekeepers at a table; no scoreboard.
- **Hitting things:** a straw bale stops the skier softly (a fall, "Did not finish"); leaving the marked piste above the trees is deep snow (a hard brake, 3 s lost at most, then out if he keeps going 15 m beyond the branches); in the forest the rope and the trees are the existing "left the piste". Built so; in the browser the deep snow mostly stops him before the 15 m, which ends the run as "Did not finish" all the same.
- **Built as a world of its own:** `buildDH` in `alpine-world.js`, beside the other slopes' builder: terrain columns that follow the width, out to 150 m; the hill in blocks of 60 m, shown from 80 m behind to 520 m ahead; fog 0.00032 so the lake shows; the light from the side and a little ahead.
- **Frame rate:** the hill is two and a half times Norefjell's giant slalom. The terrain mesh, trees, crowd and track must be built so the run holds the frame rate the giant slalom has (coarser terrain away from the piste, things placed only within sight of the fog, pieces switched on and off along the run).

## 7. The event

In `alpine-event.js`, for `disc === 'dh'`; the boards, the hand-over to `olympics.js` and the medal are as for the one-run giant slalom.

### 7.1 The field

Real racers, real bibs (the user's list). The times are the real ones of 16 February 1952.

| Bib | Racer | Nation | Real result |
| --- | --- | --- | --- |
| 5 | Zeno Colò | ITA | 2:30.8 |
| 8 | Othmar Schneider | AUT | 2:32.0 |
| 12 | Christian Pravda | AUT | 2:32.4 |
| 6 | Fred Rubi | SUI | 2:32.5 |
| 41 | Bill Beck | USA | 2:33.3 |
| 16 | Stein Eriksen | NOR | 2:33.8 |
| 3 | Gunnar Hjeltnes | NOR | 2:35.9 |
| 1 | Carlo Gartner | ITA | 2:36.5 |
| 25 | Georges Schneider | SUI | 2:37.0 |
| 10 | Gottlieb Perren | SUI | 2:37.1 |
| 2 | James Couttet | FRA | 2:38.7 |
| 24 | Jack Reddish | USA | 2:41.5 |
| – | Henri Oreiller | FRA | 2:41.5 |
| 37 | Johnny Lunde | NOR | 2:43.6 |
| 23 | Chiharu Igaya | JPN | 2:45.0 |
| 14 | Stig Sollander | SWE | disqualified (if he finishes: 2:39.5) |
| 4 | Egon Schöpf | AUT | did not finish (if he finishes: 2:35.5) |
| 86 | Antonios Miliordos | GRE | disqualified (if he finishes: 3:25.0) |

- Oreiller's bib is not in the source: the board shows a dash, and he starts between 24 and 25.
- The three "if he finishes" times are invented for the game and are the only invented figures in the table.
- **Greece** is not among the game's 20 nations: `olympic-flags.js` gets `GRE` with its 1952 flag, barred from the nation picker as Russia is. Built: `GRE` is barred and also `fieldOnly`, so it is left out of the picker altogether (Russia's place there is for its statement, which Greece has no need of) and out of every other field.

### 7.2 Times and going out

- **A racer's time** = his real time × (1 + 0.004 · gauss) × the difficulty: easy 1.035, normal 1, hard 0.985. So on normal the time to beat is about 2:30.8, and the order changes a little from game to game.
- **Two or three go out every time**, shown last on the board as "Did not finish" or "Disqualified". Schöpf, Sollander and Miliordos each go out with probability 0.7, as they did. If fewer than two have gone, others are drawn (more likely the slower racers) until two have; never more than three.
- **Start order:** by bib, as raced. The player starts as a 19th racer with bib 17 (free in this field), so eleven have skied when he starts and the leaders' times are on the board.
- **The player** out of the course or disqualified ends the event unplaced, as elsewhere.
- The board shows the bib before the name. Times in tenths; Norwegian as 2.30,8.

### 7.3 Into the Games

- `olympics.js`, Oslo's list, between the giant slalom and the slalom (the order they were raced): `{ id: 'oslo52-dh', kind: 'alp', sport: 'alpine', disc: 'dh', venue: 'norefjell', kit: 'dh1952', runs: 1, name: { en: 'Downhill', nb: 'Utfor' } }`. A run of the Games saved before this goes back for it, as it did for Oslo's first alpine events (SLALOM.md 3.4).
- Practice from the menu, the best time in `vgp.alpine.v1`, `?alpine=dh` (with `&auto=1`) for testing.
- Everything that tests `disc === 'gs'` or falls back to `'gs'` for "not slalom" (`alpine.js` lines near 539, 566 and 1416, `alpine-world.js`, `alpine-skier.js`, `alpine-physics.js`'s `BAL`) is gone through, so `dh` is a discipline of its own and not a giant slalom by accident.
- One new achievement, `downhill-gold` ("Norefjell Express" / «Norefjell-ekspressen»: gold in the downhill), in `game.json` and where the others are declared. Built: in `game.json` (the shelf's list is in one language, so the Norwegian name is not shown), awarded in `alpine-event.js`; `alpine-gold` stays the slalom's and giant slalom's, as its text says. The `all-golds` prize counts the events, so it now needs this gold too; players who have it keep it.
- Words: Downhill / Utfor; Crouch / Hockey; Pre-jump / Forhopp; Control gate / Kontrollport; Rough snow / Ruglete føre.

## 8. What the player should be able to say afterwards

The top is a fight to hold the crouch on a windy, rattling ridge; the crests can be flown or swallowed, and swallowing them is faster; the forest comes up too fast and has to be braked for; and 2:30.8 is beatable, but only with a run that crouches where it can and stands up where it must.

## 9. Models: `alpine-dh52.vgm`

Built (2026-12-12): `vikersund-gp/models/alpine_dh52.py` writes `public/games/vikersund-gp/assets/models/alpine-dh52.vgm`, 1,201 triangles, 40 kB, under the rules of SLALOM.md 7.1 and the README's "The alpine models" (frame, zones, colour in the corners, budgets printed by the build, the same bytes on a second build). `--only alpine-dh52` builds it. Metres, +x down the hill, +y up, +z to the right.

| Part | What | Size, origin, direction | Zones | Triangles / budget |
| --- | --- | --- | --- | --- |
| `dhPole52` | a rigid wooden gate pole, 4 cm thick, not quite straight | 2.6 m above the snow and 0.25 m into it; origin its foot on the snow | solid | 23 / 24 |
| `dhBanner52` | the cloth between two poles 1.0 m apart, 5 × 4 squares, its middle hanging 5 cm down the hill of its edges | 1.0 × 0.7 m, from z −0.5 to +0.5, its top at y 2.5; origin **on the snow midway between the two poles' feet** (the poles stand at z −0.5 and +0.5 of it); faces up the hill (−x); one-sided, draw it double-sided | paint (the gate's red or blue), the hem a little darker; uv: u 0 at the −z pole and 1 at the +z pole, v 1 at the top. Both edges are held, so a wave is largest at u 0.5 | 40 / 40 |
| `strawBale52` | one bale, twine twice round it, rough ends | 0.9 long (x −0.45 to +0.45), 0.45 across, 0.35 high; origin the middle of its foot | solid | 60 / 60 |
| `strawStack52` | six bales stacked three, two, one, each a little askew, snow on every step | 2.7 long (x −1.35 to +1.35), 0.45 across, 1.05 high plus the snow; origin the middle of its foot | solid | 190 / 220 |
| `snowFence52` | a section of wooden snow fence: 22 upright slats on two rails, two posts, each with a prop behind | 3.0 long (x −1.5 to +1.5), 1.2 high, leaning back 8°: **the top towards +z**. The course is on its −z side and the props reach to z +0.65; turn it half round for the other side of the course. Origin the middle of its foot | solid | 136 / 180 |
| `firBranch52` | a fir branch laid on the snow, flat: every face looks up | 0.8 long, the cut end at x −0.4 and the tip at +0.4, 0.53 across, 0.1 high; origin its middle, on the snow | solid | 30 / 30 |
| `rock52a` | an outcrop with a smaller block against it, dark rock, snow on the faces that look up | 2.5 across, 1.0 high, 0.3 into the snow; origin the middle of its foot | solid | 93 / 120 |
| `rock52b` | a larger outcrop, a long back and a block at its foot | 4.2 across (3.1 the other way), 1.7 high, 0.4 into the snow; origin the middle of its foot | solid | 125 / 160 |
| `birch52` | a bare dwarf mountain birch, crooked, wind-bent towards +x | 2.0 high, 1.4 along x and 1.6 across; origin the foot of the trunk (0.2 into the snow) | solid | 84 / 90 |
| `finishBanner52` | the two finish poles and the four ties that hold the cloth | the poles at z −4.5 and +4.5, 3.9 high (0.4 into the snow); origin on the snow midway between their feet | solid | 70 / 80 |
| `finishCloth52` | the cloth strip, a part of its own, hanging 0.14 lower in the middle than at its ends | 8.4 × 0.7 m, its middle at y 3.2 at the ends (so 2.71 clear under its middle); the same origin as `finishBanner52`; two-sided, the sides 3 cm apart | paint, white corners; uv over the whole cloth, v 1 at the top, and both sides read the right way round (as `finishBanner`): the game paints "MÅL" | 32 / 32 |
| `timerTable52` | a table (1.6 × 0.6, 0.74 high) with a list and a clock box on it, a bench behind it, two timekeepers seated on the bench: one in a felt hat writing, one in a knitted cap holding a stopwatch up | 1.7 wide (z −0.85 to +0.85), 1.06 deep (x −0.76 to +0.3), 1.34 high; origin on the snow under the middle of the table; the men **face +x** (over the table), so turn it to face the course | coat paint, hat and cap second (both a light shade, so the tint is the colour); table, bench, faces, mittens, legs solid | 318 / 320 |

`meta.dh52` is `{ gate: { height: 2.6, apart: 1.0, top: 2.5, cloth: [1.0, 0.7] }, bale: [0.9, 0.45, 0.35], fence: { length: 3.0, height: 1.2, lean: 8 }, finish: { half: 4.5, pole: 3.9, at: 3.2, cloth: [8.4, 0.7], sag: 0.14 } }`.

What differs from the first plan's table, and why:

- **`finishCloth52` has a row and a budget of its own** (32); the first plan gave the poles and the cloth one budget of 80. The cloth is 8.4 m wide between poles 9 m apart, with ties in the gaps.
- **Origins that the first plan left open are fixed above**: the banner's (on the snow between the poles, not at a top corner as `flagCloth52`), the fir branch's (its middle), the fence's lean (top to +z), the timekeepers' direction (+x).
- **The banner's uv** runs from pole to pole, because both its edges are held; `flagCloth52`'s runs from the pole to the free edge.

**The 1950s crouch** (`CROUCH52` in `alpine_body.py`, on the 1952 parts and the 1952 ski, in the form of `POSES` there). Checked in pictures from all round, and close on the hips from the side, from behind and from under, and on the shoulders from above, in front and behind: `hips52`, the sweater's hem over the trousers, and both shoulders stay closed in both poses, so `alpine_1952.py` is unchanged. The numbers, for `crouch52`:

| | `crouch` (arms forward) | `crouch-wide` (arms out) |
| --- | --- | --- |
| pelvis: its place over the skis' origin (x back, y up) | −0.17, 0.74, 0 | the same |
| pelvis: lean, turn, bend forward | 0°, 0°, 40° | the same |
| chest on the pelvis: bend forward, twist, tip | 32°, 0°, 0° (so the back is 72° from upright) | the same |
| head on the chest: nod up, turn | 52°, 0° | the same |
| skis: each ski's origin from the middle | z ±0.085 (the knees touch), no edge, no turn | the same |
| arms: forward, out, twist, elbow | 84°, 8°, −10°, 30°: the fists low in front of the knees, the poles trailing back and down | 20°, 72°, −80°, 18°: the arms out level with the shoulders; the twist of −80° is what keeps the poles pointing back and down instead of up |

The legs are solved from the pelvis and the boots: with these numbers the knee's inner angle comes out at 93°.

The check pictures are not in the repository: the build's `--render <folder>` writes them (`dh52-part-*`, `dh52-gate*`, `dh52-bend*`, `dh52-mountain*`, `dh52-finish*`, `dh52-crouch-*`, `dh52-crouch-wide-*`).

The coding session builds a stand-in of every part from this table and never waits for the file.

## 10. Who does what

Both sessions work in the same checkout and never edit the same file. **Neither commits**: the working tree holds the user's uncommitted rename of the game's folder.

| Coding session | Modelling session |
| --- | --- |
| `public/games/vikersund-gp/mods/alpine-physics.js`, `alpine-course.js`, `alpine-world.js`, `alpine-skier.js`, `alpine.js`, `alpine-event.js`, `olympics.js`, `olympic-flags.js` (Greece only), `menu.js` if the practice page needs it, `mods.css` (the alpine section), `achievements.js` | `vikersund-gp/models/alpine_dh52.py` (new), `build.py` (the new `--only`), `alpine_body.py` (a pose for the check picture only), `alpine_1952.py` only if the crouch opens a joint |
| `public/games/vikersund-gp/game.json`, `index.html` if a script is added | `public/games/vikersund-gp/assets/models/alpine-dh52.vgm` (new) |
| `vikersund-gp/alpine/check.mjs`, `assist.mjs` | |
| `vikersund-gp/README.md`: the mods table | `vikersund-gp/README.md`: a row in "The alpine models" |
| This file: sections 2 to 8 and the History | This file: section 9 and the History |

### Coding milestones

| | What | Done when |
| --- | --- | --- |
| **D1** | Physics and course, no graphics: the preset, the crouch's drag, bends that are skied, widths along the hill, rough patches, the pre-jump, `BAL` for `dh`, the hill, the 26 gates, the driver, the check. | `node vikersund-gp/alpine/check.mjs` passes every window of 4.4, with the seven existing courses unmoved. This milestone gets the time it needs. |
| **D2** | The run on screen with stand-ins: `?alpine=dh`, terrain at this length, gates, the two halves, the camera, the crouch pose, flight and landing, the HUD. | A run can be skied from start to finish on keys with a time shown, and `&auto=1` shows the driver's run at its Node time; a missed gate, a fall and leaving the piste end it with the right words; the giant slalom frame rate is held; leaving gives back an ordinary jump. |
| **D3** | The world of section 6 and the feel of 5.2: light, rock, lake, bales, fences, branches, crowd, rough snow, plume, sound, the replay and the opening. Touch at 390 × 844. | Stills from the run stand beside the newsreel's (section 1) without embarrassment; something passes the lens every second in the forest. |
| **D4** | The event: the real field, times, going out, the boards with bibs, Greece's flag, `oslo52-dh` in the Games and in practice, the achievement, English and Norwegian. | The downhill plays from the Olympic menu to the final board, alone and in a run of the Games; a medal runs the ceremony; a saved run still works. |
| **D5** | Tuning by hand-like runs (`assist.mjs`), difficulty, README, this file's History. | The finish line below. |

### Modelling milestones

| | What | Done when |
| --- | --- | --- |
| **M1** | `dhPole52`, `dhBanner52`, `strawBale52`, `strawStack52`, `firBranch52`, `snowFence52` | written, check pictures looked at, inside budget, same bytes twice |
| **M2** | `rock52a`, `rock52b`, `birch52`, `finishBanner52`, `finishCloth52`, `timerTable52` | as above |
| **M3** | The crouch check pictures; section 9's pose numbers; the README row | every joint closed in both crouch poses |

### The finish line

The downhill at Oslo 1952 can be played from the Olympic menu through the board before the start, one run of about two and a half minutes and the final board, on a desktop window with keys and at 390 × 844 with touch, with the modelled parts and with `?models=0`, in English and Norwegian, with no errors in the console. The check passes. The slalom and giant slalom events and an ordinary jump play as before.

## 11. Decided by the user

The user said yes to all four on 2026-12-12. They are decisions now, not questions.

1. **Real names.** The field is 18 real people of 1952 with their real results. Recommended and built: yes, as asked.
2. **The player's bib:** 17, a 19th starter. The other choice is to take a real racer's place.
3. **Difficulty moves the field's times** (easy 3.5 % slower, hard 1.5 % faster than the real times). The other choice: the real times on every difficulty, with only the help changing.
4. **Where it sits in the Games:** between the giant slalom and the slalom, as raced.

## History

| Date | Change |
| --- | --- |
| 2026-12-12 | First plan, from the user's brief, the Wikipedia article on the event and stills of a 1952 newsreel. Nothing built. |
| 2026-12-12 | Modelling M1 to M3: `alpine-dh52.vgm` built from `alpine_dh52.py` (12 parts, 1,201 triangles, every part inside its budget, the same bytes twice). Section 9 now gives every part's origin and direction; `finishCloth52` has a budget of its own; the banner's uv runs from pole to pole. The crouch closes at hips, waist and shoulders in both poses on the 1952 parts as they are; its numbers are in section 9 and in `CROUCH52` in `alpine_body.py`. |
| 2026-12-12 | Coding D1: the `dh1952` preset, snow `pack52`, the crouch's drag, bends that are skied (`curve`, `kplan`), widths along the hill, rough patches, five crests and the pre-jump (`PRE`), `BAL.dh`, the 26 control gates set by hand, the driver (`DRIVE.dh`, `makeLineDH`), `REFERENCE['norefjell/dh/1/dh1952']` 149.032, and the downhill part of `check.mjs` (`check.mjs dh` runs it alone). Measured: drop 750.0 m, 2,594 m along the snow; the driver 2:29.0, 63.1 km/h on average, 89.9 km/h at the top, 1.74 g, 26 of 26; with the pre-jump no flight, without it 2:33.4 with flights of 0.92, 0.92, 0.88, 0.72, 0.91 s; never crouching 19.1 s slower; crouching through every bend out at gate 12; the crouch worth 13.4 km/h on an 11° schuss; a skid loses 6.9 m/s; the person stand-in 2:39.3, clean (2:33.7 to 2:39.8 over other seeds). The seven existing courses unchanged. Different from the plan: `Ω` 0.6, `CdA` 0.28 / 0.52 / 0.65, snow `pack52`, the pre-jump holds to −1.2 g, a landing jolt of 0.9, joins of 4 m, fourteen bends in plan instead of seven (section 4.1); no window moved. |
| 2026-12-12 | Coding D2 and D3: `buildDH` in `alpine-world.js` with a stand-in for every part of section 9 (the modelled parts when `alpine-dh52.vgm` is there; `?models=0` checked); the crouch poses `crouch52` and `crouch52wide`; the camera, the shake on rough snow, the flight; the replay (the five crests and the finish, played at about 1.6 times, about 25 s) and the opening's three shots; touch at phone size names the crouch and the pre-jump. Measured in the browser (the preview pane is throttled, so the time of `renderer.render` was measured): the downhill 0.7 to 1.1 ms a frame, 110k to 580k triangles, against the giant slalom at Norefjell's 1.3 to 2.4 ms and 330k; `&auto=1` finishes in 2:29.0 as in Node; a missed gate, leaving into the trees, the deep snow and leaving the run give the right words, and leaving gives back the jumping world. Not checked by hand: a whole run on keys, a whole run by touch, the frame rate on a real screen. The dev server was started from the repository root with Bash, because no `launch.json` could be written for the preview tools. |
| 2026-12-12 | Coding D4 and D5: the real field in `alpine-event.js` (bibs, times × (1 + 0.004 gauss) × difficulty, two or three out, started by bib, the player as bib 17 and the 12th starter, the bib on every board), `GRE` in `olympic-flags.js`, `oslo52-dh` in `olympics.js` between the giant slalom and the slalom (so in practice and in a run of the Games, and `all-golds` now needs it), `downhill-gold` in `game.json`, the sports line on the menu, the README mods table. Played from the Olympic menu with the driver: board before the start, the run, the live board, the final board, gold, the achievement, the downhill's gold on the practice page; no console errors. `assist.mjs` on the downhill: a hand 0.1 s late 6 of 6 clean, best 2:28.4, median 2:33.3; 0.2 s late 6 of 6, median 2:42.7; so 2:30.8 is beatable on normal, and hard (2:28.5) asks for the best run. Different from the plan: Greece is left out of the picker rather than shown barred; the Norwegian title of the achievement is not shown (the list has one language); the splits are against the player's best. Not played: a run of the Games through to the downhill and its ceremony, Norwegian on screen. |
