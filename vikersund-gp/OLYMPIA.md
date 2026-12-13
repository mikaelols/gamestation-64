# Vikersund GP: Ancient Olympia

A plan for a campaign of its own beside the winter Games: seven chapters at Olympia, from the stadion of 776 BCE to the two-horse chariot race of 408 BCE, each chapter the Olympiad in which its event was first held. It is built in **chunks, one sport a chunk**, each by a coding session and (where it needs models) a modelling session. Read `vikersund-gp/README.md` first (the mods, the models and their rules), then this. `SLALOM.md` and `DOWNHILL.md` show how the alpine events were planned and built; the same habits hold here: a simulation that also runs in Node, a numeric check, stand-in shapes until the models are there, English and Norwegian for every text.

Nothing here is built yet. All numbers are start values, to be tuned inside the windows each chunk names.

## 1. Decisions in short

| Question | Decision |
| --- | --- |
| Where it lives | A mode of its own, `mods/olympia.js`, beside `olympics.js`, not a third entry in its `GAMES`. Almost nothing of the winter Games fits: no nations, no medals, no podium, no rounds of 50. It may use the panel and table of `vgp.olympics.kit`. |
| Menu | A rail entry "Ancient Olympia" (`Oldtidens Olympia`) in `menu.js`, with a page of seven chapter tiles. |
| Order | Seven chapters in the order of history. A chapter opens when the one before it has been **finished** (won or not). An opened chapter can be played again alone at any time. |
| Who the player is | An athlete of a **polis**, picked once from twelve (section 3). Separate from the nation of the winter Games. |
| The prize | Only the victor is crowned. The store keeps, per chapter, the best place and whether the wreath was won. Places two and down get a place on the board and nothing else. |
| Names | The real people of the user's list (section 4), mixed across the centuries on purpose. Everyone else is invented, with a polis. |
| Times | **Nobody timed a race at Olympia.** The boards show the order and the gaps in metres. A time is kept out of sight for the check and shown only on the practice page as "by a modern watch". |
| Lengths | Stadion 192.27 m and diaulos 384.54 m, real. **Dolichos 7 lengths** (1,345.9 m; the sources give 7 to 24). Chariots keep their lap counts (12 and 8) on a **compressed hippodrome** (section 9). The user's word, 2026-12-13. |
| Dress | Every athlete in a loincloth (perizoma). Charioteers in the long white chiton. The armour race adds helmet, shield and greaves. The user's word. |
| Two Olympias | `early` (chapters 1 to 5: 776 to 680 BCE) and `classical` (chapters 6 and 7: 520 and 408 BCE), section 5. |
| Look | Warm late-summer light, golden dust, heat haze, a parchment film grade (a setting in the pause card, off with reduced motion). Title cards are carved stone. |
| Sound | Synthesised, as the alpine sound is: salpinx, the hysplex's snap, bare feet on earth, wheels, hooves, the crowd on the banks, cicadas, an aulos. No PA, no clock beeps. |
| Achievements | Five, each landing with its chunk (section 12). "From Olympia to Lillehammer" is **held back** until Chamonix 1924 is in the game (the user's word). |
| New bundle hook | None. Olympia hides the jumping world and hands it back, as the alpine events do. |
| Where the work happens | In worktrees of their own, off `main`, because other sessions are working in the main checkout. Shared files are touched as little as possible (section 13). |

## 2. The seven chapters

| | Olympiad | Year | Event | Id | Olympia | Field | The man to beat |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1st | 776 BCE | Stadion, 192.27 m | `stadion` | early | 8 | Coroebus of Elis |
| 2 | 14th | 724 BCE | Diaulos, 384.54 m | `diaulos` | early | 8 | Hypenus of Pisa |
| 3 | 15th | 720 BCE | Dolichos, 7 lengths | `dolichos` | early | 12 | Acanthus of Sparta |
| 4 | 18th | 708 BCE | Pentathlon: jump, discus, javelin | `pentathlon` | early | 8 | Lampis of Sparta |
| 5 | 25th | 680 BCE | Tethrippon, 12 laps | `tethrippon` | early, hippodrome | 8 teams | Pagondas of Thebes |
| 6 | 65th | 520 BCE | Hoplitodromos, 384.54 m in armour | `hoplitodromos` | classical | 8 | Damaretus of Heraea |
| 7 | 93rd | 408 BCE | Synoris, 8 laps | `synoris` | classical, hippodrome | 6 teams | Evagoras of Elis |

A title card opens each chapter, cut in stone: the Olympiad's number, the year, the event, "Olympia", the temperature (31 to 34 °C).

## 3. The poleis

Twelve, each with a name in both languages, a strength per kind of event (running, pentathlon, horses) and an **emblem** drawn on a canvas (no picture files), in the manner of a shield device or the city's coinage: Elis (eagle), Sparta (lambda), Athens (owl), Croton (tripod), Rhodes (rose), Thebes (Boeotian shield), Thasos (amphora), Pisa (thunderbolt), Heraea (veiled head in profile, or an eta), Corinth (Pegasus), Argos (wolf), Syracuse (wheel of a chariot). `mods/olympia-poleis.js` is to Olympia what `olympic-flags.js` is to the winter Games. The herald's line on the boards is "Name, of Polis".

## 4. The field

Real names, by the user's list. A chapter's first champion is its **benchmark**: on normal he runs a steady, strong race that a clean, well-timed run by the player beats. The legends are a little better than he is and less even.

| Event | Real | Invented |
| --- | --- | --- |
| Stadion | Coroebus of Elis, Leonidas of Rhodes, Astylos of Croton, Chionis of Sparta | 3 |
| Diaulos | Hypenus of Pisa, Leonidas, Astylos, Chionis | 3 |
| Dolichos | Acanthus of Sparta, Theagenes of Thasos | 9 |
| Pentathlon | Lampis of Sparta, Phayllus of Croton, Chionis | 4 |
| Tethrippon | Pagondas of Thebes | 6 |
| Hoplitodromos | Damaretus of Heraea, Leonidas, Astylos | 4 |
| Synoris | Evagoras of Elis | 4 |

The player is the last starter in each. Difficulty (the game's easy, normal, hard) moves the field, not the physics.

## 5. The sanctuary

One valley, two states. The frame of the world: the stadium's track runs along +x from the start line at the west end; +y up; Mount Kronos to the north (+z is south, towards the hippodrome and the Alpheios).

**Always there:** the valley floor between the Alpheios (south) and the Kladeos (west), Mount Kronos (a wooded cone, 120 m over the floor) to the north, wild olive groves, dry grass, a pale sky with heat haze, dust that hangs where feet and wheels have been.

**Early (776 to 680 BCE):** no stone buildings. The track is packed earth, about 30 m wide, between low grassy banks with spectators sitting and standing on them, tents and awnings behind. The start is a line scratched in the earth; the far end has wooden turning posts. A wooden altar and the ash altar of Zeus to the west, a sacred grove (the Altis) with the wild olive the wreaths are cut from (Kallistephanos), tripods, amphorae. Judges on a bench at the south bank.

**Classical (520 and 408 BCE):** by the user's brief, the Doric Temple of Zeus, the Echo Stoa along the stadium's west end, a row of small treasuries on the terrace under Mount Kronos, the vaulted entrance (krypte), stone starting sills (balbis) with two toe grooves, the hysplex's posts and cords, the judges' stone stand on the south bank, higher banks and a far larger crowd. (The temple, the stoa and the krypte are in truth later than 520 BCE. The brief is followed; say so in one line on the chapter's page and nowhere else.)

**The hippodrome** lies south of the stadium on the open plain: a dusty oval with no built seating, a bank on the north side, two stone turning pillars (nyssai), the start gates (aphesis) at the west end in the shape of a ship's prow, with a bronze dolphin and eagle on a pole, and the round altar of Taraxippos at the east turn.

The world is built in blocks that are switched on as they come near, as the downhill's is. A crowd figure is about a hundred triangles and is drawn in the thousands.

## 6. Running: stadion, diaulos, hoplitodromos (chunks 1, 2 and 6)

`mods/olympia-run-physics.js` (no graphics, loads in Node, fixed step 1/120 s) and `mods/olympia-run.js` (one race on screen: keys, touch, camera, HUD, sound, pause).

### 6.1 The stride

The player **is the runner's feet**: A and D (or ← and →) are the left and right foot, alternately. It is a rhythm, not a button-mash:

- The legs have a cadence that rises with speed: about 2.6 steps a second out of the start to about 4.2 at full speed. Each step has a right moment, the foot's touch-down. The runner's own footfalls and two foot marks on the HUD give it.
- A step pressed on the moment is a full stride. Early or late is a shorter one (quality falls to zero at 35 % of a step off). The same foot twice, or a step far too early, is a **chopped** stride that gives nothing; three in a row and he stumbles and loses a third of his speed.
- Speed comes from quality: each full stride pushes towards the runner's top speed (9.4 m/s for the player), and it bleeds off between strides.
- Late in the race the legs tire: from 150 m the window narrows a little, more if the early strides were wasted.
- **Space** is the dip at the line: pressed in the last two strides it is worth about 0.3 m; too early it costs a stride.
- Touch: two foot pads, left and right thumb; a dip button above the right one.

### 6.2 The start

A standing start, toes on the line (early) or in the grooves of the sill (classical). The herald calls the runners to the line, then the **salpinx** sounds after a wait that is never the same: the first step on it, within a window, is a good start. In the classical chapters the hysplex's cords drop with a snap at the trumpet.

A step before the trumpet is a false start: a judge's attendant gives the runner a stroke of the rod (shown, not dwelt on), the field is called back, and a second one puts him out of the race. This is how it was.

### 6.3 The turn (diaulos)

At the far end every runner has **his own post** and turns left round it into the next lane, so nobody collides and the turn is the player's alone:

- **S** (or ↓) shortens the stride to shed speed on the way in. A marker on the track shows where a good runner starts.
- The turn's radius follows from the speed he brings: too fast and he swings wide (metres lost) or his feet go from under him on the dust (a fall: several seconds); too slow and he has thrown speed away.
- **Space** at the post is the plant step: timed well it pivots him tight round the post.
- Out of the turn the cadence starts low again and has to be built up: the second length is won by who finds the rhythm first.

### 6.4 The armour (hoplitodromos)

The diaulos again, in the classical stadium, with helmet, greaves and a round shield on the left arm:

- More mass: slower to speed (top speed about 7.6 m/s), a wider turn at the same speed, a longer brake.
- The shield swings with every stride and drags the left side: it shows as a **balance bar** that the rhythm keeps centred; uneven strides swing it wide, and a wide swing in the turn is a stumble.
- Fatigue drains fast: a breath bar; with it empty the window narrows hard. Holding the pace a notch under full through the first length leaves something for the second.
- Sight: the helmet's eye slits frame the picture (a dark mask at the edges; a setting can switch it off).

### 6.5 Camera and reading

A low chase camera behind the player's lane, lifting and widening for the turn; a side camera on the bank for the opening shot, the finish and the replay. The HUD is small and of the period where it can be: place, the gap to the leader in metres, the foot marks, a strip of the track with the runners as dots.

### 6.6 The check

`node vikersund-gp/olympia/check.mjs run`: a perfect scripted runner covers the stadion in 21.8 to 22.4 s; a stand-in for a person (timing error of ±40 ms, a late start) in 23.2 to 24.5 s; Coroebus on normal 23.3 to 23.9 s; mashing as fast as possible is slower than the stand-in; the diaulos turn costs a good runner 2.5 to 3.5 s against two stadia flat out, and entering at full speed is always worse than braking; the armour race is 20 to 28 % slower than the diaulos. Every result the same on every machine.

## 7. The dolichos (chunk 3)

Seven lengths, six turns round **one common post** at each end, twelve runners in a pack. About four minutes. Nobody taps for four minutes, so the hands do something else:

- The stride runs on its own. **W / S** (↑ / ↓) set the pace, shown as a cadence the player hears. **A / D** move him across the track.
- **Breath** is the race: above a threshold pace it drains, below it it comes back slowly. Running close behind another runner is easier (shelter from the dust and the air), so the pack matters.
- **The turns:** the inside line round the post is the shortest and the most crowded. Arriving beside others means being carried wide or checked; arriving alone means the apex. Six of them: the race is decided there as much as on the straights.
- **The kick:** in the last length, holding **Space** sprints on what breath is left, and here the feet come back: A / D in rhythm, as in the stadion, for as long as the breath lasts.
- The others have characters: Acanthus leads from the front at a hard even pace; Theagenes sits in and kicks late; the invented ones fade or surge.

Check (`check.mjs dolichos`): an even pace beats a fast start that blows up by 8 s or more; sitting in the pack saves 4 to 7 % breath over leading; the best kick starts between 150 and 250 m out; a good run by the stand-in is within 3 s of Acanthus.

## 8. The pentathlon (chunk 4)

Three of its five contests, by the user's brief: the jump, the discus, the javelin, in that order, in the early stadium. `mods/olympia-field.js` and `olympia-field-physics.js`. Each athlete has three tries at each; the best counts. **The victor** is whoever wins most of the three contests; if all three have different winners, the lowest sum of places, then the better jump.

**The jump with halteres.** A short run-up on the feet (A / D, to the rhythm of an **aulos**, as it was), to a take-off sill (bater) and a pit of dug-up earth (skamma). **Space** on the sill: past it is a foul, short of it is distance given away. In the air the stone weights do the work: **W** swings them forward and up at take-off (timed with the leap it adds reach), **S** throws them back just before landing (timed well it carries the feet forward). The landing must be clean: both feet together and no step back, held with a short balance moment; a jump whose prints are not clear does not count. A good jump is 6.0 to 7.0 m.

**The discus.** A bronze discus of about 2 kg from a marked stand (balbis), with the swing of the time, not a modern spin: hold **Space** and he swings the discus back and forward; pressing **A / D** at the end of each swing builds it (three swings is the most that helps), and letting go of Space on the forward swing releases. When he lets go sets the angle and the line: 35 to 40° and straight down the stadium is best; outside the sector it does not count. A good throw is 26 to 30 m (Phayllus is said to have thrown 95 feet).

**The javelin.** A light elder-wood javelin with a leather thong (ankyle) wound round the shaft. Run-up on the feet; hold **Space** to draw the arm back while a marker climbs through the angles, let go to throw before the line; a flick of **W** in the instant of release unwinds the thong and spins the javelin, which holds its flight steady (without it the throw wobbles and falls short). A good throw is 55 to 70 m, and it must land point first.

Check (`check.mjs field`): each contest's best scripted try inside its window; a foul for every rule; the three contests weigh about the same in who wins.

## 9. The chariots: tethrippon and synoris (chunks 5 and 7)

`mods/olympia-chariot-physics.js` (Node, fixed step) and `olympia-chariot.js`.

**The course, compressed.** Two pillars 160 m apart, turned anticlockwise (left), a lap of about 395 m. Twelve laps for the four-horse chariot (about 4.7 km, five to five and a half minutes), eight for the two-horse (about 3.2 km, three and a half minutes). The plain is 60 m wide: room for eight abreast and no rail in the middle.

**The start (aphesis).** The teams stand in stalls along the two sides of a prow. The bronze eagle rises, the dolphin falls, and the ropes drop from the back stalls first, so that all are level at the tip. The player's rope drops in its turn: **W** as it falls is a good start.

**Driving.** A / D are the reins. W urges the horses (the goad and the voice) and S reins them in. The chase camera sits behind the car, above the horses' backs.

- **The horses** have wind: urging spends it, a steady pace holds it, reining in gives a little back. A blown team will not answer the goad on the last lap. Twelve laps cannot be driven flat out.
- **The turn** is the event. The car is light and has no springs: turned too hard at speed, the inside wheel lifts (a lean bar, the picture and the sound say so), and held there it goes over. The right way in is wide, slowing before the pillar, with the inside trace horse held and the outside one let run; the car's hub must clear the pillar. Touching the pillar breaks the wheel: the race is over.
- **The others.** Eight teams on one plain: wheels that lock, a team that cuts in, wrecks that lie on the track for the laps that are left and must be driven round. A touch costs speed and balance; a hard one overturns.
- **Taraxippos.** At the east turn stood the altar of "the horse-frightener", where teams shied for no reason anyone could give. A tired or crowded team passing close to it may swerve: keep them calm (not urging) or keep wide.
- **Laps** are counted by pebbles on the HUD and by a judge's marker at the west pillar.

**The synoris** is the same race with two horses under the yoke and a lighter car: quicker to speed, quicker on the reins, far easier to turn over, and with six teams on the plain the lines round the pillars are the whole race. It is tuned as its own preset, not as the tethrippon with numbers scaled.

Check (`check.mjs chariot`): a scripted driver finishes both races inside their windows of time; flat out from the start loses to an even pace; the fastest line round a pillar is the wide-in, tight-out one; a team taken in at full speed overturns every time; the synoris turns in two thirds of the tethrippon's radius at the same speed.

## 10. The crowning

`mods/olympia-ceremony.js`. No podium, no flags, no second place. In the early chapters at the sacred olive in the grove; in the classical ones before the Temple of Zeus.

If the player won: the herald calls his name, his father's (invented once, kept) and his polis. Two judges (Hellanodikai, purple robes) tie red wool ribbons (tainiai) round his head, his upper arm and his thigh; a boy brings the wreath of wild olive (kotinos), cut with a golden sickle, and the eldest judge sets it on his head. The crowd throws leaves and flowers (phyllobolia). Salpinx, then aulos. The shots are made as `olympic-director.js` makes the medal ceremony's (it may be used as it is, if it can be without changing it).

If he did not: a short shot of the victor being crowned, from the crowd, and the board. Then the next chapter is open.

After chapter 7, with every wreath: a closing of its own (the victors' feast in the Prytaneion by lamplight, or the procession through the Altis), decided when chunk 7 is planned.

## 11. Models

Built by `vikersund-gp/models/build.py` as the others are, following the alpine models' rules (README, "The alpine models": the frame, limbs once for the right side, a ball at every joint, colour in the corners with `paint` / `second` / `solid`, uv only on parts the game paints a picture onto, `meta.rig` in the file, budgets printed, the same bytes twice, check pictures of every pose). The game runs without any of them, on stand-ins the mods build from this section's sizes.

| File | Script | Chunk | Parts |
| --- | --- | --- | --- |
| `olympia-athlete.vgm` | `olympia_body.py` | 1 | The athlete, bare with a loincloth: hips with perizoma, chest, head (short hair; a bearded head as a second part), upper arm, forearm with an open hand and one with a fist, thigh, shin, bare foot. Skin is `paint` (the game tints it), the cloth `second`. `meta.rig`. Poses for the check pictures: standing start, drive, full stride, the turn, the dip, crowned. |
| `olympia-people.vgm` | `olympia_people.py` | 1 | A judge in a purple himation with a rod, the herald with a salpinx, an attendant with a rod, a boy with the wreath; four crowd figures (chiton or himation, two with a sun hat), each arms down and arms up, a little over a hundred triangles each; a seated one for the banks. |
| `olympia-early.vgm` | `olympia_venue.py` | 1 | Turning post (kampter), wooden altar, the ash altar, wild olive tree (two), the sacred olive, tent and awning, tripod, amphora, the judges' bench, a stretch of bank edge; the wreath (kotinos), a ribbon (tainia), the salpinx. |
| `olympia-field.vgm` | `olympia_field.py` | 4 | A pair of halteres, the discus, the javelin with its thong, the take-off sill, a pick and a rake for the pit, the aulos player (double pipe, cheek strap). Poses: take-off with the weights forward, landing with them back, the discus swing at both ends, the javelin drawn. |
| `olympia-chariot.vgm` | `olympia_chariot.py` | 5 | A horse (body, neck and head, four legs in two segments each, tail; `meta.rig` for the gallop) with bridle; the four-horse car, its wheel, pole and yoke; the charioteer in his chiton (on the athlete's rig); a turning pillar, a start stall with its rope, the prow's dolphin and eagle on their pole, the altar of Taraxippos; a wrecked car. Poses: stand, gallop at four phases, the turn. |
| `olympia-classical.vgm` | `olympia_classical.py` | 6 | The Temple of Zeus (low: a 6 by 13 Doric peristyle, steps, pediment, roof), a bay of the Echo Stoa (repeated in the game), a treasury, the krypte's vault, a balbis sill segment with grooves, a hysplex post, the judges' stone stand, a statue on its base; the armour: Corinthian helmet with crest, round shield (aspis; uv on its face for the polis's emblem), a greave. Poses: the armed runner at start, stride and turn. |
| `olympia-synoris.vgm` | `olympia_chariot.py` | 7 | The two-horse car, lighter, with its own yoke. |

Each part's size, origin, colouring and triangle budget is written into this section by the modelling session of its chunk **before** it models, so the coding session can build its stand-ins from the same numbers.

## 12. Achievements

In `game.json` and `mods/achievements.js`, each with its chunk.

| Id | Title | Tier | Rule | Chunk |
| --- | --- | --- | --- | --- |
| `olympia-coroebus` | Coroebus's Footsteps | bronze | Win the stadion of 776 BCE and be crowned. | 1 |
| `olympia-pentathlon` | Master of the Pentathlon | silver | Win the pentathlon by winning all three contests, with no fouled jump. | 4 |
| `olympia-hippodrome` | Hippodrome Survivor | silver | Win the tethrippon without touching another chariot or a pillar. | 5 |
| `olympia-heavy-metal` | Heavy Metal | bronze | Finish the hoplitodromos without a stumble in the turn. | 6 |
| `olympia-triastes` | Triastes | gold | Hold the wreaths of the stadion, the diaulos and the hoplitodromos at once, all three won since the campaign was last begun. | 6 |
| (held back) | From Olympia to Lillehammer | gold | A victory in every era. Waits for Chamonix 1924. | later |

## 13. The chunks, and who does what

Each chunk is planned in the planning chat before it starts (this file's section for it is made exact), then built by a **coding session** (Opus, medium effort) and, where the table says so, a **modelling session** (Fable, high effort). A chunk is finished when it plays from the menu to the crowning in English and Norwegian, on keys in a desktop window and on touch at 390 × 844, with the models and with `?models=0`, with no errors in the console, its check passes, and the jumping game and the winter Games play as before.

| Chunk | Sport | Coding | Modelling |
| --- | --- | --- | --- |
| **1** | Stadion, and the ground everything stands on | `olympia.js` (the mode, the store, the chapter page, the polis pick), `olympia-poleis.js`, `olympia-athlete.js` (the rig and the poses, on stand-ins), `olympia-world.js` (the early sanctuary and stadium), `olympia-run-physics.js`, `olympia-run.js`, `olympia-event.js` (the field, the boards), `olympia-ceremony.js` (title card, crowning), the check, the menu entry, the first achievement | `olympia-athlete.vgm`, `olympia-people.vgm`, `olympia-early.vgm` |
| **2** | Diaulos | The turn (6.3), the posts, the return lanes, the camera in the turn | none |
| **3** | Dolichos | Section 7: pace, breath, the pack, the common post, the kick | none |
| **4** | Pentathlon | Section 8: `olympia-field-physics.js`, `olympia-field.js`, the pit, three contests, the count of victories | `olympia-field.vgm` |
| **5** | Tethrippon | Section 9: `olympia-chariot-physics.js`, `olympia-chariot.js`, the hippodrome in `olympia-world.js`, the other teams, wrecks | `olympia-chariot.vgm` |
| **6** | Hoplitodromos | 6.4, and the classical sanctuary in `olympia-world.js`; the hysplex; Triastes | `olympia-classical.vgm` |
| **7** | Synoris | The two-horse preset, the classical hippodrome's crowd, the campaign's closing, the README | `olympia-synoris.vgm` |

**Files.** The two sessions of a chunk never edit the same file. Coding owns everything in `public/games/vikersund-gp/mods/` and `vikersund-gp/olympia/`, and this file except section 11. Modelling owns `vikersund-gp/models/olympia_*.py`, the `.vgm` files and section 11. Both add a line to the History.

**Shared files** are being changed by other work (the winter Games, speed skating), so Olympia touches them only by adding, in one place each, and lists every such touch in the History so a merge is easy: `index.html` (the script tags, in one block), `menu.js` (the rail entry and its page), `game.json` (achievements at the end of the list), `achievements.js`, `mods.css` or `theme.css` (one section, headed "Olympia"), `vikersund-gp/README.md` (rows), `vikersund-gp/models/build.py` (the new `--only` names). `olympics.js`, `olympic-venue.js`, `olympic-director.js` and the alpine files are **not edited**.

**Testing hooks**, as the alpine events have them: `?olympia=stadion` (or any event id) goes straight into a race, `&auto=1` lets the scripted runner take it, `&state=classical` or `early` picks the sanctuary, `vgp.olympia.current` is the race on screen.

## 14. Decided by the user

2026-12-13:

1. **Lengths:** the dolichos is 7 lengths; the chariot races keep 12 and 8 laps on a compressed hippodrome.
2. **Allegiance:** the player picks a polis.
3. **"From Olympia to Lillehammer"** is held back until Chamonix 1924 exists.
4. **Dress:** a loincloth throughout; charioteers in the chiton.
5. **Real names** for the athletes of the brief; one sport a chunk; planning in the planning chat, coding on Opus at medium effort, modelling on Fable at high effort.

## History

| Date | Change |
| --- | --- |
| 2026-12-13 | First plan, from the user's brief. Nothing built. |
