# Vikersund GP: bobsleigh (Chamonix 1924, Oslo 1952, Lillehammer 1994)

A plan for bobsleigh as a new sport in Vikersund GP's Olympic campaign (`public/games/vikersund-gp/`), in three Games. It follows the pattern of `vikersund-gp/DOWNHILL.md` and `vikersund-gp/CHAMONIX.md`; read the README's mods table and those two files' sections on the film look, the cards and "Into the Games" first. One sport, one physics, one track format and one world builder, with a preset and a dress for each era. **Chamonix 1924 is built first and in full**; Oslo 1952 and Lillehammer 1994 are designed here only as far as the shared code must know them (section 12), and are built when the owner's brief for each arrives.

Two sessions build from this file: a **coding session** (Opus, medium) and a **modelling session** (Blender). Section 11 says who owns which files. Nothing here is built yet. All numbers are start values, to be tuned inside the windows of section 5.

## 1. The event, as it was

From the owner's brief (2026-12-16), eight stills of the Olympic film of the event that the owner supplied (the film itself, `youtube.com/watch?v=cPvr1ZToBtg`, could not be played by the planning session), and the sources named in the History.

| | |
| --- | --- |
| Event | Four-man bobsleigh (crews of four or five), the only bobsleigh event of the Games |
| Days | Saturday 2 and Sunday 3 February 1924, two runs each day, the four times added |
| Venue | Piste de Bobsleigh des Pèlerins, cut into the forest at Les Pèlerins, above Chamonix |
| Track | 1,369.88 m, from 1,210.53 m above the sea to 1,054.24 m: 156.29 m of drop, 11.4 % on average, 19 curves of 11 to 20 m radius, banked up to 4 m |
| Built of | Local granite, built September to November 1923; packed snow on it, iced from a water tank at each curve; no concrete, no refrigeration |
| The cableway | The track was laid beside the téléphérique de l'Aiguille du Midi, then half built: the start is at its double pylon and service station, the finish at its lower station at Les Pèlerins. The sleds went up on the parallel service line. The official plan calls it "remontée mécanique des bobsleighs" |
| Field | Nine sleds from five nations started; three crashed on the first run; six finished |
| Winner | Switzerland I (Eduard Scherrer, on the sled "Acrobate"), 5:45.54: runs of 1:27.39, 1:26.60, 1:25.02 and 1:26.53, 57 km/h on average |
| Timing | To the hundredth |
| Weather | The sources speak of a thaw. The game has the brief's day: clear, −6 °C |

**The official plan** of the track, from the organisers' report of 1924, is in the repository as `vikersund-gp/bob/pelerins-plan-1924.jpg`. It shows the cableway as a straight line and the track as a serpentine hanging from it: from the start down and away to Les Myrtilles, back to Les Pouteretz, away to Place Verte, back to L'Eau Noire, away to J. Balmat, a lesser swing at Les Écureuils, up to the line at Le Pylône, then the long Tournant du Téléférique round to the finish at the station. Every named place has its altitude printed (section 5.1).

What the stills show, and what the game takes from each:

1. **A sled high on a great snow bank** (number 3: Horton's British sled), three or four metres up a wall of packed snow that is rough, dull and lumpy, not glassy; loose snow thrown up at the foot of the bank; a number on a cloth on the last man's back and on a plate on the sled; dark forest right behind the rim. *The banks are snow, the line is a visible groove, the rim is the forest.*
2. **The valley**: the village under snow, the church with its bulb spire, a telegraph pole, the mountainside in dark diagonal bands of forest and avalanche chutes. *The opening shot.* `village24` and `massif24` exist.
3. **A wayside cross, a snow-laden shed roof, bare birches**, the town and the big hotels beyond. *Dress for the lower track and the opening.*
4. **The start** (number 4: Broome's British sled, the silver medallists): the sled held on a slope by an official in a long dark coat and a soft hat, with a hooked pole on the front of the runner. Three of the crew are seated, leaning back, knees up, hobnailed boots braced on the side rails; the pilot wears a white sweater with the number 4 on the chest, a dark cap, round glasses, a scarf, and holds **a steering wheel**; a man in a sweater stands at the back holding the last man. A long open frame: two side rails, a plank between, the front runners on a pivoting bogie, a bumper bow. A crowd in coats, breeches and long stockings stands a metre away. *The sled, the crew's seated pose, the starter and his hook, and how close everybody stands.*
5. **A curve from outside**: the sled a blur on the bank; two notice boards on posts, the nearer reading `DÉFENSE ABSOLUE DE FRANCHIR LA PISTE` · `GROS DANGER`; a knot of spectators in the snow at the exit, unprotected. *The boards, word for word, and people standing where no one would stand today.*
6. **The finish**: a banner on a white board, `PISTE DE BOBSLEIGH` over `· ARRIVÉE ·`, hung between the trees; tall masts with the nations' flags; a crowd on a stepped timber stand and behind a low fence along the run-in; a soldier in a long greatcoat with a rifle in the foreground; the track here is a shallow trough between knee-high snow banks. *The finish, built so.*
7. **A straight in the forest**: a white trough between tall spruce, a telephone pole with insulators beside it, one official standing at the edge, the sled tiny and far off. *The straights: narrow, dark, with the timing wire's poles along them.*
8. **The winners**: white roll-neck sweaters with a badge on the chest (the Swiss cross on a dark shield), leather belts, dark breeches, puttees or stockings, big gauntlet mittens, dark caps, one man in a white knitted balaclava. *The crew's kit: a white sweater, a badge in the nation's colours (`paint`), a belt, mittens, a cap or a balaclava.*

What was not there, and so is not in the game's 1924: helmets, goggles with straps, a cowling, push handles, start grooves, refrigeration, roofs, nets, a scoreboard, a speedometer, loudspeakers.

## 2. Decisions in short

| Question | Decision |
| --- | --- |
| Names | All nine curve names of the brief are on the official plan and go on the boards. The plan has the singular `Tournant du Téléférique`; `Arrivée` is the finish, not a curve's name. |
| Sport, kind, ids | `sport: 'bob'`, `kind: 'bob'`. Events `cham24-bob4` now; `oslo52-bob2`, `oslo52-bob4`, `lh94-bob2`, `lh94-bob4` later. Tracks `pelerins24`, later `frogner52`, `hunder94`. Presets `bob1924`, `bob1952`, `bob1994`. |
| Length | **The real track**: 1,369.88 m and 156.29 m of drop, a run of about 1:26. |
| Heats | **Authentic: four runs, the times added**, with the board between them. **Quick play: one or two runs** (a choice on the event's card, remembered, as the drive's choices are). The field's total is then its first one or two real runs. A run of the Games defaults to two; an event played alone to four. |
| The field | The real sleds with their real crews and their real run times (section 8.1), and the player as one more sled. Real names, as in the 1952 downhill and the 1924 jump. |
| The player | Pilot of a four-man sled for any of the game's nations, as a guest starter. He steers, calls the bobbing and works the brake: one player is the whole crew. |
| Where in the Games | In Chamonix's list **before** the jumping (it was raced on 2 and 3 February, the jump on the 4th). The fireworks stay after Chamonix's last event, the jump. |
| The line | The physics has no painted "ideal line": the fast line comes out of the forces (section 3.3). What the player reads is **the groove the earlier sleds have cut** in the snow, and the dial (6.2). |
| Too high | 1924: over the snow bank and into the forest, the run is over. 1952 and 1994: the sled goes over on its side. Both shown by the same dial. |
| Film look, cards, sound | `vgp.film` at full strength all through, intertitle cards, no broadcast graphics, sound made in Web Audio (section 7). The pause menu's switch turns the look off, as in the jump. |
| New bundle hook | None. The world goes in through `vgp.alpineWorld.enter({ group, light, dispose })`, as the skating does. |
| Models | A new file `bob-1924.vgm` (section 10). `chamonix-1924.vgm`'s trees, crowd, barrier, flag pole, range and village are used as they are. The code builds a stand-in for every new part and never waits for the file. |

**Where this plan differs from the brief**, for the owner to overrule (section 13):

1. **The 1924 start** is the start of still 4, not a sprint: the sled is held by the starter's hook, three men are seated, and the brakeman pushes and jumps on. The brief's cadence bar and load-in prompt are kept and laid on that (section 4.1). The four-man sprint with spikes belongs to 1994. No written source for the 1924 start was found, so the still is the evidence.
2. **The pilot has a wheel** in 1924 (still 4), not ropes. Rope steering can be a second sled later; the physics has a number for it (`play`, section 3.4).
3. **Top speed** follows from the real times: a run of 1:26 over 1,370 m is 57 km/h on average, and the curves are of 11 to 20 m radius, so the sled is braked hard many times; the top is 80 to 105 km/h on the longest pitch, not a steady 115 (a figure Wikipedia gives without a source). The windows of section 5 are set by the clock, as in the downhill.
4. **Bobbing pays most when the sled is slow** (off the start, out of a hairpin) and almost nothing at speed, which is why crews gave it up. So it is a tool for two or three places on the track, not a prompt on every straight.

## 3. Physics (`mods/bob-physics.js`)

Pure numbers, a fixed step of 1/120 s, deterministic, loadable in Node, no `Math.random` (the rattle comes from the place on the track). One model for the three eras; a preset (3.4) and the track (section 4) make the difference.

### 3.1 The track as the physics sees it

- **A centre line** in plan, made of pieces (straight, or an arc of a given turn), with a height for every metre: `κ(s)` (curvature, + to the left), `γ(s)` (the slope), both eased over the joins so nothing jumps.
- **A cross-section** at every `s`: a floor of half-width `floor`, and on each side a wall that curls up as a circular arc of radius `ρ` to a rim of height `H`. On a straight both walls are low (`Hs`). Through a curve the outside wall rises to that curve's `H` over the entry, holds, and falls over the exit; the inside stays low. `profile(s, u)` gives the height `y`, the horizontal offset `x` and the bank angle `β` for a place `u` metres across the surface from the middle (+ to the left).

### 3.2 The state and what moves it

`s` (along the centre line), `u` (across), `v` (speed along the sled's path), `w` (speed across), `steer` (−1 to 1), the brake, the clock.

- **Along:** gravity `g·sin γ`; runner friction `μ·n·g` where `n` is the load in g (`cos β·cos γ + v²κ·sin β / g`, so a sled pressed into a bank pays for it); air `k·v²`; the scrub of 3.3; the brake; and the height on the wall, paid for on the way up and given back on the way down (`−g·ẏ / v`). That last term is the slingshot: a sled that comes down off the bank as the curve opens arrives on the straight with the speed it stored.
- **Across:** the curve throws it outward (`v²κ·cos β`), the wall's slope pulls it back down (`g·cos γ·sin β`), the runners damp it (`c·w`), and the steering adds what the pilot asks, up to the runners' grip. Left alone, a sled climbs to where the bank's angle balances the curve (`tan β = v²κ / g`), overshoots, and swings: too late into a curve it is thrown high at the exit.
- **Progress:** `ṡ = v / (1 − κ·x)`: the outside of a curve is the long way round.
- **Rough snow** (1924, less in 1952, none in 1994): a deterministic rattle from `s` shoves `u` and jolts the steering; larger off the groove and after a rake has cut the snow.

### 3.3 Where the time goes

Nothing is a rule ("too low: −0.3 s"); each of the brief's three lines is an outcome:

| Line | What happens | Cost |
| --- | --- | --- |
| **Low, on the floor** | The floor is flat, so the runners must turn the sled themselves and skid. Scrub = `μs ×` the sideways force the runners supply. | 0.2 to 0.5 s a curve (window in section 5) |
| **On the bank where it balances** | The bank turns the sled; the runners supply nothing and scrub nothing. Come down late and smoothly and the height comes back as speed. | The fast line |
| **Too high** | Beyond the balance the pilot is steering up, which scrubs; near the rim the snow is soft (`μ` doubled in the top 0.4 m); over the rim the run is over. | A second or the run |

- **The plank walls** (built, `planks()` and `PLANK` in `bob-physics.js`): along the outside of every named curve, from 6 m before its arc to 6 m after it, a wall of 4 m planks 1 m beyond the rim, 1.7 m over it in Node (the modelled planks' own height in the game: the world places its planks from the same list and gives it to the physics as `st.env.planks`). A flight that reaches it is stopped or breaks it, by its speed outward through the line: under 4 m/s it is **held**, falls back down the bank into the track on its side with 35 % of its speed along the track and ends the heat as *overturned*; faster, the planks **break** (the plank there is gone from the wall) and it goes on with 40 % of its speed outward. Arriving within 0.4 m of the planks' top it **tips over** them, half its speed outward taken and its nose dropped; higher, it clears them. Splinters and the crack in the sound either way.
- **Off the track: the flight** (built, `launch` and `flyStep` in `bob-physics.js`). Over a bank's rim (the tip number below over 1 for its quarter second, the sled by then past the rim) or lifted off a crest (the load below −0.3 g for 0.05 s; no crest on Les Pèlerins does it), the sled leaves the track's coordinates and is a body in the air with the velocity it had: its speed along the track plus its speed up the wall as it crossed the rim (kept from that moment, since the snow beyond the rim has held it since). So a sled that goes over fast and steep is thrown high and far, and one that creeps over tips off the edge. Gravity and air drag (`CdA` × 1.6 for a sled and five men tumbling); a tumble from how it left: a roll rate of 0.8 rad/s for each m/s it went up the wall (and 0.4 more), the nose dropping, a little yaw, all from the seed. It comes down on the ground beyond the bank, which the world gives (`st.env.ground(x, z)`: the lip's snow, then the mountainside of 7; in Node a plain slope: the rim's height falling with the track and 10 % away from it). Coming down harder than 2.5 m/s into the snow it bounces (22 % of that speed back) and keeps 60 % of its speed along the ground (60 % of that again if it came down steeper than 45°); softer, it lands and slides (`μ` 0.42, deep snow, on its side), the tumble dying and settling it on its runners, its side or its back, whichever is nearest; at rest under 0.3 m/s. A trunk within 0.7 m of its middle or its nose stops it dead (`st.env.tree`: the world's pines; in Node a forest of the seed's, a trunk in some 5 m squares from 4.5 m out). The heat ends as "left the track" when it has come to rest, not at the rim. Deterministic, like the rest.
- **The rim.** 1924: past the rim the sled leaves the track ("Sorti de la piste", did not finish) in the flight above. 1952, 1994: the wall has a lip; the sled rolls. For all three there is one **tip number** `T` = the larger of how near the rim it is (from 0 at half the wall to 1 at the rim; built: `rimFrom` 0.5, where the plan had 70 %) and how much sideways force the sled carries against its own track width; `T` over 1 for 0.25 s is the accident. The dial of 6.2 shows `T`; steering down, or braking before the curve, brings it back.
- **The sides on a straight:** touching a wall takes a share of `w` and of `v` (a scrape: 2 to 4 %, more the harder it is hit) and throws the sled back; hit harder than `wCrash` and it turns over.
- **The brake** (1924, 1952; S or ↓): the rake's teeth in the snow, up to `brake` m/s² after 0.2 s. It is the only way to arrive at a hairpin slowly enough for its bank. It cuts the snow (cosmetic, and the rattle rises for the next heat's first sled). In 1994 it does nothing before the finish and is put on by the brakeman after it.
- **Bobbing** (1924, 1952; Space on the beat, on a straight): the crew throw their weight forward together as the pilot calls. A beat every `bobBeat` s; a Perfect adds `bob·(1 − v / vBob)` m/s, a Good 60 % of it, a Miss nothing and a wobble in `u`. In a curve it adds nothing and unsettles the sled. With `vBob` 25 m/s (built; the plan had 22) it is worth a lot at the start and out of the hairpins and nothing on the fast pitches.

### 3.4 The presets

| | `bob1924` | `bob1952` | `bob1994` |
| --- | --- | --- | --- |
| Sled and crew | 190 + 5 × 78 kg, wood and iron, open | 230 + 4 × 95 kg, steel, a bonnet | 630 kg all up, composite shell |
| Air `CdA` | 0.65 m² (built; the plan had 1.00) | 0.70 | 0.34 |
| Runner `μ` | 0.015 on the groove, +0.012 off it (built; the plan had 0.036 and 0.016), × the heat's snow (5.1) | 0.020 | 0.011 |
| Scrub `μs` | 0.060 | 0.050 | 0.045 |
| Steering | a wheel: 1.6 s lock to lock, `play` 0.08, grip 6 m/s² (built; the plan had 5) | 1.1 s, `play` 0.04, 7 m/s² | 0.45 s, no play, 11 m/s²; any input scrubs |
| Rattle | 1 | 0.45 | 0 |
| Brake | 5 m/s² (built; the plan had 2.6) | 3.2 m/s² | after the finish only |
| Bobbing | 0.56 m/s a beat, `vBob` 25 (built; the plan had 0.26 and 22) | 0.14, `vBob` 20 | none |
| Too high | over the bank | over on its side | over on its side |
| Start | hook, a brakeman's push, bobbing | a standing two- or four-man push from cut grooves | a 50 m sprint in spikes |

`play` is a dead zone and a lag in the steering: with ropes it would be about 0.2. Why the built numbers differ from the first ones: with the plan's `μ` and `CdA` the sled could not reach the real times on the real track's fall (the driver was 10 s slow), and the brake and grip had to grow with the speed. The other `bob1924` numbers as built: 580 kg, `muRim` 2 (the soft snow near the rim), scrub 0.06, `tipK` 1.3, `wCrash` 4.2 m/s.

### 3.5 Difficulty

As in the alpine events, the game's difficulty is the help, and it also moves the field (8.2). Easy: the game steers a third of the way to the balanced line, brakes for the named curves by itself if the player is 20 % too fast, and the rim forgives 0.5 s. Normal: a fifth of the steering help, no braking. Hard: none.

## 4. One run

### 4.1 The start (1924)

| Beat | What the player does | What it does |
| --- | --- | --- |
| The horn, two notes: the track is clear. The starter lifts his hook | nothing; the clock starts when the sled crosses the line 3 m on | |
| **The push**: the brakeman runs behind, the cadence bar shows his strides (0.46 s apart, 8 of them) as marks running to a line | **W** (or ↑) as each mark reaches the line, marked by a `W` keycap at the bar's `PUSH!` line; a tap anywhere on a phone | each Perfect adds 0.42 m/s, a Good 0.28, a Miss 0.17 (built; the plan had 0.55, 0.35, 0.1: with those a perfect start was over 10 m/s and a missed one cost more than 2.5 s). Each press goes to the nearest marker; a W that matches none (a second one on a stride already made) takes that stride one grade down, a Miss at most. Space among the strides does nothing at all (no Miss, no grade lost). No press can end the push |
| **The load-in**: the last, larger marker, as the push zone ends | **Space** as it reaches the line, marked by a `SPACE` keycap on the `JUMP ON!` window (no keycaps on a phone, where a tap is every marker) | rated by the Space nearest its window (±0.13 s); W or ↑ by it does nothing: in it he vaults on and the crew is still; early by more than the window, late, or not pressed (0.5 s after), he stumbles on, 0.9 m/s lost and a wobble. An early press does not stop the push: the strides go on and the rating waits for the window to pass, so a later press in the window still makes it clean. The press on this marker is not also the first bob (a bob needs a new press 0.05 s after it); a held key does not repeat. The bar stays on screen through the push zone and shows a tick where the press landed with its word (*Too early*, *All aboard*, *He stumbles on*) for at least 0.8 s, then fades. The help under it: "W on each stride · Space as he jumps on" ("W på hvert steg · mellomrom når han hopper på"), then the bob call to come (6.2) |
| **The first bobs** down the opening straight | Space on the pilot's call, 5 or 6 beats | section 3.3 |

A perfect start is 9 to 10 m/s at the first curve; a bad one 6. The other eras' starts use the same bar and window with their own tempo, strides and bodies (section 12).

### 4.2 Driving

- **A / D or ← / →** turn the wheel; it centres itself when let go. A phone has a steering zone on the left (the thumb's distance from where it came down), as in the alpine events.
- **S or ↓**: the brake. **Space**: a bob, when the call is on. On a phone, two buttons on the right.
- **Esc**: the pause card (the alpine one), with the film switch. **C**: the pilot's view (the wheel, the bow, the men's knees at the edges), and back.
- The crew lean into the curve with the wheel and throw themselves forward on a bob: the figure says what the input was.

### 4.3 The finish

The clock stops at the banner. Beyond it the trough runs flat for 130 m: the player holds the brake and stops the sled; the crowd closes in. A sled that runs off the end of the run-out goes into straw and snow, gets a laugh from the crowd, and keeps its time.

### 4.4 Going out

A sled over the bank or on its side ends that heat, and with it the event (unplaced, as the alpine events do it). Over the bank it flies (3.3): the crowd cries out as it leaves the rim; the camera stays 7.5 m behind it and 3.4 m up through the flight and watches it come down; snow bursts where it lands and where each man lands, the wood cracks at each hard landing and the crowd cries; the five men come off as loose bodies (all of them at the first landing harder than 2.5 m/s or a trunk, or already at the rim if it leaves rolling faster than 2.6 rad/s), tumble through the air, lie in the snow, and each lies where his tumble ended, sitting in the snow (`bobManDown24`), until he gets up (`bobManUp24`, a little bent, brushing off the snow) at his own moment 1 to 2.5 s later; one of them stays sitting. Where a plank wall stands on the rim the men stay in until the planks have held or given way. 1.4 s after the sled has come to rest, the shot from the bank (from the track's side of the sled, 8 m off and 3 m up, at the sled and the men), and "Sorti de la piste" 9 s after the rest. **The crowd comes**: when the sled is still, the spectators within 40 m whose way there does not cross the track, and the nearest bell man, run across the snow to it (4.6 to 6 m/s) and stand round it, the side the shot looks from left open; the others near turn to look. A sled the plank wall held lies on its side in the track with its crew spilt along the floor beyond it, the people on that side gathering at the rim above it, and the shot from beyond the inside rim (17 m back, 6 m up). A sled turned over on a straight's wall still slides to a stop in the track, with the shot from the bank. The same on a smaller scale (20 m) when a sled goes into the straw at the run-out's end. Easy difficulty gives one restart of the heat with 5 s added.

## 5. The track and the check

### 5.1 Pèlerins, 1924 (`mods/bob-track.js`, `TRACKS.pelerins24`)

**The centre line is traced from the official plan** (`vikersund-gp/bob/pelerins-plan-1924.jpg`, about 1.5 m to a pixel: the track is some 1,000 m from end to end and 250 m across), not invented. Fixed, from the plan:

| Place | Altitude | Curve | What it is on the plan |
| --- | --- | --- | --- |
| Départ | 1,210.53 | | beside the service station and the double pylon, heading away from the line |
| Les Myrtilles | 1,183.7 | 3 | the sharpest reversal, a V at the far point from the line, after a long run from the start through two lesser bends |
| Les Pouteretz | 1,159.85 | 7 | a rounded reversal near the line |
| Place Verte | 1,141.03 | 9 | a reversal away from the line |
| L'Eau Noire | 1,127.12 | 11 | a tight reversal near the line |
| J. Balmat | 1,112.56 | 13 | a long reversal away from the line |
| Les Écureuils | 1,096.73 | 15 | a lesser dip after a flat-topped bend |
| Le Pylône | 1,077.83 | 16 | a reversal touching the cableway's line, at a pylon |
| Tournant du Téléférique | 1,060.07 | 17–18 | a long round bend, the far way round, to the lower station |
| Arrivée | 1,054.24 | after 19 | at the station |

- **The legs between them** are straight or gently bent, with the ten lesser curves where the plan shows a kink or prints a radius. From the plan, the legs' lengths and falls are about: start to Myrtilles 215 m and 27 m; to Pouteretz 205 and 24; to Place Verte 150 and 19; to L'Eau Noire 115 and 14; to Balmat 120 and 15; to Écureuils 185 and 16; to Le Pylône 100 and 19; to the Tournant 165 and 18; to the finish 115 and 6. `makeTrack` takes the plan's shape, scales it to 1,369.88 m along the snow, and pins the nine altitudes.
- **Radii and banks:** the named reversals 11 to 20 m of radius (Les Myrtilles the tightest; built: Myrtilles 11, Pouteretz 13, Place Verte 14, L'Eau Noire 12, Balmat 16, Le Pylône 13; Les Écureuils (24 m) and the Tournant (two arcs of 30 m) are named bends, not reversals, as the plan draws them) with rims of 3.0 to 4.0 m; the lesser curves 30 to 70 m with rims of 1.4 to 2.2 m; straights between walls of 0.7 m. Floor half-width 0.75 m, wall arc `ρ` 2.4 m (so a 3.6 m bank ends near 75°, as still 1).
- **So the track is a rhythm**: a pitch of 100 to 200 m at 12 %, then a reversal that five men on iron runners can only take at 35 to 50 km/h. Nearly every named curve is braked for; how late, and how much of the bank is used, is the run.
- The run-out beyond the banner: 130 m at 0 to −2 %, not counted.
- **The groove:** where the scripted driver's line runs (5.2), `μ` is the clean value in a band 0.5 m wide; the world draws it.
- **Heats:** `ice(heat)` scales `μ` and the rattle for each of the four runs so that the driver follows the winners' real times: the third run (Sunday morning) the fastest, the first the slowest. Built: heat 1 `μ` × 1.5 and rattle × 1.15, heat 2 × 1.4 and × 1.1, heat 3 × 1 and × 1, heat 4 × 1.25 and × 1.05. The first 20 m past the start line are nearly flat (4 %, `startFlat`), where the brakeman's push counts. The groove counts from 30 m: before that every sled is on the same snow.

### 5.2 The driver

`DRIVE.bob`: looks 1.2 s ahead, steers for the balanced height at its speed held to 35 to 65 % of the wall, brakes to a speed plan before any curve whose balance would be over 80 % of its wall (so before every named reversal), bobs on every straight where `v < vBob`, and makes a perfect start. Its line is the groove. Its run is the reference the field is measured by (`REFERENCE['pelerins24/1/bob1924']`); the game never drives it live except with `&auto=1`.

### 5.3 The check (`vikersund-gp/bob/check.mjs`)

| Case | Window |
| --- | --- |
| The track | 1,369.88 m ± 0.5 along the snow; the nine altitudes of 5.1 within 0.3 m; 19 curves; no radius under 11 m; no two places more than 60 m apart along it within 14 m of each other; laid over the plan picture it stays within 15 m of the drawn line |
| The driver, `bob1924`, heat 3 | **1:24.5 to 1:26.0** (the Swiss: 1:25.02); top speed 80 to 105 km/h; at the named reversals **45 to 62 km/h** (moved: the plan had 35 to 50); peak load **1.5 to 3.5 g** (moved: the plan had 1.8); no wall touched |
| The other heats | heat 1: 1:26.5 to 1:28.0 (1:27.39); heat 2: 1:26.0 to 1:27.5 (1:26.60); heat 4: 1:25.0 to 1:26.5 (the British 1:25.67) |
| Never braking | out at Les Myrtilles |
| Hands off the wheel from the first curve | out, or three wall hits, **by the end of** Les Pouteretz (moved: the plan had before it) |
| The floor line (held under 15 % of the wall everywhere) | finishes, 5 to 10 s slower: 0.2 to 0.5 s a curve |
| A line 20 % of the wall too high everywhere | 1.5 to 5 s slower, `T` over 0.8 at two curves or more |
| No bobbing after the start | 0.6 to 1.6 s slower |
| The start | perfect: 9 to 10 m/s at curve 1; every beat missed and the load-in missed: 1.5 to 2.5 s slower over the run |
| Braking 0.5 s too long before each named curve | 2 to 5 s slower |
| A person (steers 0.15 s late, heights off by a fifth, Good beats, brakes early) | finishes clean, 1:27 to 1:33 |
| Easy help, the same person | finishes clean, 1:26.5 to 1:31 |
| The same inputs twice | identical |
| The presets `bob1952` and `bob1994` | load and run a straight and a test curve without a NaN (their tracks come later) |

Speed is held by the track's shape, the snow and five upright men in the wind, not by a cap. If the driver cannot be brought into its window, change the lesser curves, the radii inside 11 to 20 m and the snow, not the window or the plan; a window that had to move is named in the History. Three did (History, 2026-12-16, B1).

## 6. The run on screen (`mods/bob.js`)

### 6.1 The camera

- **The chase camera:** 4.2 m behind the last man and 1.1 m over the snow at rest, closing to 3.4 m and 0.9 m at speed; it looks 12 m down the track. It **rolls with the sled**, 0.7 of the sled's bank, so the horizon tips in every curve; the field of view opens from 58° to 74° with speed; it trails the sled's swing by 0.15 s, so a late entry is seen as the tail going out. It stands **where the sled is on the bank** (its place across the track and its height on the wall, 0.15 s late, kept 0.15 m inside the rim) and aims between the sled and its line 7 m ahead, so the sled stays in the middle third of the picture. `bob/camera-check.js`, pasted into the console on `?bob=1924&auto=1`, steps the driver's heat and fails if the sled's middle leaves the middle 40 % of the width or the lower 60 % of the height.
- **The push:** behind the brakeman and above him, a little to his left: 3 m behind, 1.9 m up and 0.8 m across, aimed at the sled's bow and low, so the sled, the five men, the starter and the first metres of the apron are in the picture and the brakeman's feet stay above the start's bar (at most 0.71 of the height, the bar from 0.79 at 1,640 × 700 and from 0.84 at 800 × 600). Once he is aboard it eases into the chase over about 0.7 s. No figure comes within 1 m of the line from it to the sled: the starter, the nearest, at 1.24 m once he has stepped back with his hook up (1.95 m out and 1 m back from the line).
- **Shake** from the rattle (a small fast one), a wall (one hard knock) and the brake (a judder); none with reduced motion.
- **The pilot's view** (C): 0.25 m over the pilot's head, the wheel and his mittens at the foot of the picture.
- Upright on a phone the chase camera goes higher and straight behind, as in the skating.

### 6.2 What is on the picture (1924)

No plates and no broadcast graphics. In the game's UI layer, sized in `--u`, in the 1924 dress (`vgp-oly-1924`):

- **The clock**: a small card top right, `1' 26" 54`, and the heat (`2e manche`).
- **The dial**: a brass-rimmed gauge low in the middle, like a ship's inclinometer. Its needle is the sled's height on the bank (left or right); a hatched band is where the bank balances at this speed (it moves as the speed does); the top of the scale is black. As `T` rises the black grows, the dial trembles and the word `TROP HAUT` shows (in the player's language under it); with the film look off the black is red. Shape and movement carry the meaning, not hue.
- **The speed**, small, under the dial: km/h. (Not of the period; the player needs it for the braking.)
- **The brake** as a lever beside the dial that drops when held.
- **The bob call** is a quiet cue on the dial, where the eye already is, and nothing in the upper half of the picture. A thin ring just outside the dial's brass rim (the ticks' line weight, a dark edge so it reads on snow, no fill) closes inward onto the rim once a beat, linearly in time over its 0.7 s, from 44 px outside it (over a third of the dial's 121 px radius) to touching it on the beat, when the rim pulses white. The rim is the target and says so without words: its outer edge is drawn as a thin line all the while the cue is on, it brightens steadily over the ring's last fifth to a white peak on the beat (fading over 0.12 s after it), and the ring thickens as it arrives. It is drawn on its own canvas laid over the dial at the dial's scale (`.cue`). It shows only while a bob is worth something (the call on: below `vBob`, no curve near, not in the last 10 m), never while the start's bar is up or fading, and fades in and out over 0.2 s. A small `HOP` in the dial's lettering, right of the speed, is lit only while the cue is on, with a `SPACE` keycap (`MELLOMROM` in Norwegian) of its size beside it every time (none on a phone, where the `HOP` button is the cue). A press is answered small, at the dial: its word (`Perfect`, `Good`, `Miss`; `Perfekt`, `Bra`, `Bom`) in the dial's lettering just over the rim, centred, the size of the speed figures, for 0.6 s with a quick fade, white for a Perfect, grey for a Good and grey for a Miss (gold, cream and the dial's red without the film look); the rim flashes white for a Perfect and grey for a Good; the dial and the word shake for a Miss; the gain (`+1.6`) stands beside the speed for half a second. A press where no bob is called has no word, only the shake. The word sits inside the dash, under TROP HAUT's place over it and far from the curve's name at the top, so it never stacks with either. No words cross the picture; the crew's lunge and the `Hop!` are the main answer. Black, white and one grey in the film look; the ring is the dial's gold without it. The first three bob calls of an event (counted over its heats, `teach` in `bob-event.js`), and every call in practice (`?bob=1924` and the Practice menu), carry a sentence under the dial for the whole call, larger than the help line: "Press Space as the ring touches the dial" ("Trykk mellomrom når ringen treffer skiven"; on a phone "Tap HOP as the ring touches the dial"); the help line gives way to it. The start's help has a second line so the call does not come unannounced: "On the straights: Space as the ring touches the dial, and the crew bob." (on a phone "tap HOP"); the start's bar stands one line higher (2.8 `u`) to make room for it. On a phone the `HOP` button's own outline closes onto it the same way and the button turns white on the beat.
- **The start**: the cadence bar and the load-in window, in the same black, white and one grey.
- **A curve's name**, where it has a confirmed one, as a small card for 1.5 s as the sled enters it; the same name is on a board on a tree.
- **Splits** at three posts (Les Pouteretz, L'Eau Noire and Le Pylône) against the leader's (the field has no real splits: the leader's are the driver's, scaled to his time), as a card for 2 s.

### 6.3 The replay and the opening

- **The replay is the newsreel**: after a run, five shots from a tripod at the track's edge (the start from still 4's place, the bank of Les Myrtilles from still 1's, J. Balmat from outside as still 5, a forest straight as still 7, the finish as still 6), each a fixed frame with a slight pan as the sled passes, played at the film's speed; about 22 s, Space skips.
- **The opening** (in a run of the Games, and once when played alone): an iris in on the valley (still 2); the card `LE BOBSLEIGH — Piste des Pèlerins, 2 février 1924`; the start with the crowd; a card with the track's figures and the heats; then the board before the start.

## 7. The world, the film and the sound

### 7.1 The world (`mods/bob-world.js`)

- **The track** is a mesh swept along the centre line from `profile()`, in blocks of 40 m switched on from 60 m behind to 380 m ahead. Its picture is painted by the code: packed snow with shovel and board marks, a grey ice sheen where the sleds run, the groove, crumbs of snow at the foot of the banks, rake cuts before the hairpins; the banks' rims are lumpy (the rim's height wanders by ±0.15 m) and soft.
- **The mountainside**: terrain out to 90 m each side that follows the track's own fall, steeper above it and falling away below; `pine24a` and `pine24b` thick from 3 m behind the rims, snow on the boughs, so the forest is the wall of the picture and trunks pass the lens all the way down.
- **Along the track**, from the stills: telephone poles with the timing wire every 60 m; the notice boards of still 5 before the open curves; a name board nailed to a tree at each named curve; plank walls behind the snow at the named curves; a bell man at each named curve, ringing as the sled comes; an official here and there at the edge; spectators in knots at the curves' exits and along the last 250 m (the `crowd24` figures, arms up as it passes), some within two metres of the track.
- **The start** (still 4), a place where people have worked all morning, built from one height model of the apron (`vgp.bobWorld.apron`, 28 m behind the line to 12 m past it, 14 m each side) that the ground, the props and the people all stand on:
  - *The ground*: its own mesh and painted picture: trampled grey snow, boot prints thickest on the paths and where the crowd stands, the path from the station trodden dark, the drag tracks of sleds (two runners 0.68 m apart, three sleds' worth) from the station's quay to the line, shovel scrapes, the brakeman's runway packed hard with fir twigs and straw on it, an iced strip where the sled stands; ten heaps of shovelled snow at the edges.
  - *The trough's beginning*: no slab end. Behind the line the apron grows into the trough's cross-section over 7 m, hand-shovelled and lumpy; beside the first metres the apron's snow covers the lips.
  - *The line*: a plank across the floor at the clock's start, a post on each rim, the timing wire from one to the timekeepers' table; fir twigs on the floor for the first metres.
  - *Behind it*: three waiting sleds, each with its crew of four standing by it; shovels and brooms stuck in the snow by the heaps; sacks and a crate by the quay; a rope on stakes each side of the runway keeping the crowd back; two pennant poles; the station, the pylon and the timekeepers' table.
  - *The crowd* close on both sides, but none nearer than 1.5 m (at 0.3, 1 and 1.7 m above the snow) to the line from a start camera to the sled: the view while the track is cleared, the push camera behind the brakeman over its whole path, and the newsreel's start tripod over its shot; a spot that fails is tried again further out (`startCrowdMoved` counts them).
- **The finish**: the banner between two trees, six flag masts, the stepped timber stand, the low fence, the soldier, the run-out between knee-high banks, straw at its end.
- **The valley** in the gaps and from the start: `village24`, `massif24`, a shed under snow, the wayside cross.
- **The cableway**, on the uphill side all the way, as on the plan: the service station and the double pylon at the start, with a quay where sleds are lifted off; the carrying cables overhead where the track swings under the line (Les Pouteretz, L'Eau Noire, Le Pylône, where a pylon stands at the rim); a small open goods car going up with a sled on it, slowly; the lower station at the finish.
- **Light**: an early afternoon in February, clear, −6 °C: a low sun through the trees, so the track runs through bars of light and blue shadow (strong greys in the film); the curves that face south are bright.
- **The sled and crew** follow the physics: the sled lies on the surface at its bank angle, the bogie turns with the wheel, the rake drops, the runners throw snow from the outside of a curve and at a scrape; the men lean and bob (4.2), duck at speed and are thrown about by the rattle.
- **Frame rate**: the whole of it inside what the 1952 downhill costs a frame; fewer trees and people on a touch screen or a slow machine, as the skating's crowd does it.

### 7.2 The film and the cards

`vgp.film.enter()` for the event, at full strength in the run, the replay, the opening and the ceremony; `vgp.film.card()` for every card; the boards between heats in the 1924 dress. A chalk board for the times: `No`, the nation's flag in black and white, the pilot, each heat's time, the total.

### 7.3 Sound (`mods/bob-sound.js`, Web Audio, no files)

| Sound | When |
| --- | --- |
| Iron on packed snow: a hiss that becomes a roar, higher on ice sheen, grinding in a scrub | all through the run, with the speed and the scrub |
| The frame's wooden clatter | with the rattle |
| The wind in the ears | with the speed |
| The bank: the roar drops in pitch and swells as the load rises | in a curve |
| The pilot's `Hop!` and the crew's answer | each bob |
| The rake: a tearing crunch | the brake |
| A hand bell, passing | each bell man |
| The horn, two notes | the track is clear |
| The crowd: muffled, mittens on; a shout as it passes, a gasp at a scrape, a cry at an accident | where people stand |
| A thump and splintering wood, then nothing but the wind | an accident |
| A brass flourish | a best time, the gold (from `vgp.sound24`) |

## 8. The event (`mods/bob-event.js`)

### 8.1 The field

From Olympedia's result page and the English Wikipedia article on the event (2026-12-16); the run times are the same in both. The two disagree on which British and French sled was "I" and which "II": the names below are the brief's and Wikipedia's.

| No | Sled | Pilot and crew | Run 1 | Run 2 | Run 3 | Run 4 | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Switzerland I, "Acrobate" | Eduard Scherrer, Alfred Neveu, Alfred Schläppi, Heinrich Schläppi | 1:27.39 | 1:26.60 | 1:25.02 | 1:26.53 | 5:45.54 |
| 4 | Great Britain II | Ralph Broome, Thomas Arnold, Alexander Richardson, Rodney Soher | 1:28.73 | 1:28.67 | 1:25.76 | 1:25.67 | 5:48.83 |
| 6 | Belgium I | Charles Mulder, René Mortiaux, Paul Van den Broeck, Victor Verschueren, Henri Willems (five) | 1:29.89 | 1:34.22 | 1:29.98 | 1:28.20 | 6:02.29 |
| 5 | France II | Antony Berg, Henri Aldebert, Georges André, Jean de Suarez d'Aulan | 1:39.35 | 1:34.99 | 1:36.68 | 1:31.93 | 6:22.95 |
| 3 | Great Britain I | William Horton, Archibald Crabbe, Gerard Fairlie, George Pim | 1:42.33 | 1:41.28 | 1:38.58 | 1:38.52 | 6:40.71 |
| 7 | Italy I | Lodovico Obexer, Massimo Fink, Paolo Herbert, Giuseppe Steiner, Aloise Trenker (five) | 1:53.00 | 1:49.69 | 1:48.73 | 1:43.99 | 7:15.41 |
| 2 | France I | Émile Legrand, Gabriel Izard, Jacques Jany, Fernand Legrand | 4:29.01 | – | 2:00.79 | 1:56.58 | not placed |
| 8 | Italy II | Luigi Tornielli di Borgolavezzaro, Adolfo Bocchi, Leonardo Bonzi, Alfredo Spasciani, Alberto Visconti (five) | 4:08.44 | – | – | – | withdrew |
| 9 | Switzerland II, "Kismet" | Charley Stoffel, Alois Faigle, Anton Guldener, Edmond La Roche | 5:38.00 | – | – | – | withdrew |

- The three sleds at the foot of the table crashed on the first run and brought the sled home minutes later. In the game they start the first heat, the board shows `chute` and their time, and they are out (France I's later runs are left out: it was not placed).
- The player's sled is **number 10**, the first free one, and starts fifth in the first heat.
- Not known, and so invented where the game needs it: where each sled crashed, the order after the first heat, and that two heats were run each day (likely, not stated in a source).

### 8.2 Times, heats and going out

- **A sled's time in a heat** = its real time in that heat × (1 + 0.003 · gauss) × the difficulty (easy 1.03, normal 1, hard 0.985). The three that crashed go out in the first heat (8.1).
- **The order**: by sled number in the first heat, then slowest first.
- **Between heats**: the chalk board, the gap to the sled ahead and behind, and what the next heat's snow is like ("the track is cut up").
- **Quick play** with one or two heats uses the same heats' real times. Built: the choice is on the first heat's board (four, two, one), remembered apart for a run of the Games (two by default) and for the event alone (four).
- **The player out** in any heat is unplaced.
- `olympic-flags.js` gets `GBR` and `BEL` with their 1924 flags, `fieldOnly` as Greece is.
- **Easy** (built): when the player goes out, a card offers to start that heat again with 5 s added, once in the event.

### 8.3 Into the Games

- `olympics.js`, first in Chamonix's list: `{ id: 'cham24-bob4', kind: 'bob', sport: 'bob', track: 'pelerins24', kit: 'bob1924', runs: 4, name: { en: 'Four-man bobsleigh', nb: 'Firerbob' } }`; `begin()` hands it to `vgp.bobEvent.start(state)`; `finish()` takes a total time. The ceremony is the 1924 one (Coubertin, the flag, the band); the pilot stands for his crew. Built: it is held at the jumping hill, as the alpine events' are, with the film look and the 1924 sweater put on for it by `olympics.js` (the jump's own script does that for the jump); `chamonix-gold` is now the jump's alone. A saved run goes back for it; `all-golds` now needs it and players who have it keep it.
- Practice from the menu (built: a row in Chamonix's column, with Free run and Compete), the best run and the best total in `vgp.bob.v1`. `?bob=1924` goes straight to a run (`&auto=1` the driver, `&heat=2`, `&view=pilot`).
- Achievements, in `game.json` and where the others are declared: `bob-gold-1924` ("Les Pèlerins": gold in the 1924 bobsleigh) and `bob-clean` ("Not a scratch": every heat of an event without touching a wall). Built as "Down the Middle": "Not a Scratch" is already the drive's `drive-clean`.
- `?auto=1` also lets the driver run the event's heats (for testing).
- Words, English and Norwegian: Bobsleigh / Bob; Four-man / Firerbob; Heat / Omgang; Brake / Brems; Bank / Dosering; Too high / For høyt; Left the track / Kjørte ut; Overturned / Veltet; Push / Fraspark.

## 9. What the player should be able to say afterwards

It starts with a shove and a shout and for the first hundred metres the crew are doing the work; then the forest closes in and the sled is doing it. The banks are there to be used, the groove shows where, and the fright is in arriving at a hairpin too fast with only a rake to slow five men. Four runs add up, the snow is worse each afternoon, and 5:45.54 is beaten by a crew that never once goes on the floor or near the rim.

## 10. Models: `bob-1924.vgm`

**Built.** `vikersund-gp/models/bob_1924.py` writes `assets/models/bob-1924.vgm` under the alpine models' rules (the README's "The alpine models": frame, zones, colour in the corners, budgets printed by the build, the same bytes twice): 41 parts, 6,904 triangles, 193,744 bytes. Metres, +x forward, +y up, +z to the right; turns are right-handed, as three.js has them. Every part's name starts with `bob`.

```
blender --background --factory-startup --python vikersund-gp/models/build.py -- --only bob-1924 [--render <folder>]
```

A `solid` corner carries its own colour. A `paint` or `second` corner carries a light shade for the game to tint (a coat, a hat), or white where the game paints a picture (`uv` in the table: u from the reader's left, v from the foot). A part has texture coordinates only when all of it has, so every painted face is a part of its own.

### The sled and its crew

| Part | What | Size, origin, direction | Zones | Triangles / budget |
| --- | --- | --- | --- | --- |
| `bobSled24` | the frame of still 4: two ash side rails on iron standards over the fixed rear runners, cross-pieces, a plank deck with **five** slatted seats, an iron foot rest for every boot, the bumper bow, a low iron back rail, the stays of the plates | 3.40 long (x −1.68 to 1.72), 0.75 wide, 0.56 high; origin on the snow under the middle; the deck 0.28 and the seats 0.305 over the snow | solid | 448 / 620 |
| `bobBogie24` | the front runners on their bolster and the turning plate | 1.05 × 0.24 × 0.74; origin on the king pin's axis, on the snow: put it at `sled.kingPin`; it turns about y | solid | 120 / 140 |
| `bobWheel24` | the steering wheel (radius 0.17), its column raked 35° back, the drum at its foot | origin where the column meets the deck: put it at `sled.wheel.at`; it turns about `sled.wheel.axis` | solid | 86 / 90 |
| `bobRake24` | the brake: a toothed iron bar on two arms, a lever each side | 0.43 × 0.59 × 0.60; origin on its pivot: put it at `sled.rake.pivot`; +22° about z puts the teeth 0.04 into the snow | solid | 60 / 60 |
| `bobPlate24` | the two number plates at the rear, one each side, facing out | each 0.24 × 0.18, middle at (−1.40, 0.40, ±0.372); in the sled's frame, put it where the sled is | paint, uv (both read the right way round) | 4 / 8 |
| `bobLegs24` | a seated pair of legs: breeches, stockings with a turn-over, hobnailed boots braced on the foot rests. One for every man, the same | 0.90 × 0.37 × 0.75; origin on the seat under the hips: put it at a seat of `sled.seats`; **it does not lean** | solid | 188 / 200 |
| `bobPilot24` | the pilot from the seat up, without arms: cap with its flap turned up, round glasses, moustache, scarf, white roll-neck sweater, belt | 0.32 × 0.87 × 0.38; origin on the seat (the same point as his legs'); modelled leaning 8° back | sweater solid, cap `second`, the badge `paint` (under the bib) | 300 / 380 |
| `bobPilotArm24` | an upper arm of the pilot, the same for both sides | 0.31 from the shoulder to the elbow, **along +x**; origin the shoulder | solid | 36 / 40 |
| `bobPilotForearm24` | a forearm with its gauntlet mitten, the same for both sides; a ball closes the elbow however it bends | **along +x**, origin the elbow, the middle of the fist 0.34 along it | solid | 63 / 64 |
| `bobBib24` | the number on the pilot's chest, as the 4 of still 4 | 0.14 × 0.19; in the pilot's frame: give it the pilot's matrix | paint, uv | 4 / 4 |
| `bobMan24` | a crewman from the seat up: cap, moustache, scarf, sweater with the badge on the left of the chest, his upper arms over the knees of the man behind, mittens in his lap | 0.76 × 0.84 × 0.61; origin on the seat; modelled leaning 24° back | as the pilot | 374 / 380 |
| `bobManB24` | the same, stockier, in the white balaclava of still 8, his mittens on his own knees | 0.82 × 0.84 × 0.61; as `bobMan24` | solid, the badge `paint` | 340 / 380 |
| `bobBrakeman24` | the last man, more upright (10° back): his right mitten on the rake's lever, the left in his lap | 0.57 × 0.87 × 0.64; origin on the seat | as the pilot | 348 / 380 |
| `bobCloth24` | the number cloth on the last man's back | 0.27 × 0.23; in the brakeman's frame: give it the brakeman's matrix (or the pusher's, see `pusher.cloth`) | paint, uv | 2 / 2 |
| `bobPusher24`, `bobPusher24B` | the brakeman running, bent low, both mittens on the back rail: the two ends of the stride | 1.39 × 1.37 × 0.48; origin on the snow under his hips; in the sled's frame he stands at x −2.41 (`pusher.behind`) | as the pilot | 488, 488 / 500 each |
| `bobSledIdle24` | a waiting sled, whole and simple, the wheel straight | 3.25 × 0.83 × 0.72; origin as `bobSled24` | solid | 158 / 160 |
| `bobManUp24` | a crewman on his feet after a crash, one part, dressed as `bobMan24`: knees a little bent, leaning 12° forward, head down, his right mitten brushing the snow off his thigh, his left arm half raised to the side for balance | 0.46 × 1.72 × 1.02 (x −0.12 to 0.34, y 0 to 1.72, z −0.70 to 0.32); origin on the snow under the middle of his hips (0.905 up); he faces +x; no uv | sweater, breeches, stockings, boots and mittens solid, cap `second`, the badge `paint` | 408 / 420 |
| `bobManDown24` | a crewman sitting in the snow after a crash, one part, dressed the same: legs out before him and apart with the toes up, leaning 18° back on his right arm, which props him up behind, his left mitten to the back of his head, snow on his shoulders and in his lap | 1.33 × 0.87 × 0.79 (x −0.47 to 0.86, y −0.03 to 0.84, z ±0.39); origin on the snow under the middle of his hips; he faces +x; his seat and his propping mitten are 0.03 in the snow; no uv | as `bobManUp24`, the snow solid | 417 / 420 |

### The people and the boards

Standing people face +x, their origin on the snow between the feet.

| Part | What | Size, origin, direction | Zones | Triangles / budget |
| --- | --- | --- | --- | --- |
| `bobStarter24` | the official of still 4: long overcoat with a velvet collar, felt hat with a wide dark band, grey moustache, bent 32° forward, one hand at his hip and one at his chest on the pole | 1.73 high, 0.75 deep; his lower hand at `starter.grip` | coat `paint`, hat `second` | 407 / 420 |
| `bobHook24` | his pole: 1.9 m of ash, an iron spike and a hook at its foot | origin the lower grip; the pole runs up +y (from −0.865 to +1.035), the hook points to +x. Put it at `starter.grip` in the starter's frame, turned +18.4° about z: its foot is then on the snow 0.80 before him | solid | 27 / 28 |
| `bobBellMan24` | a man in a coat and a flat cap, without his right arm | 1.73 high | coat `paint`, cap `second` | 240 / 240 |
| `bobBellArm24` | his right arm, the forearm forward, a brass hand bell hanging from the fist | origin the shoulder: put it at `bell.shoulder` in his frame; it swings about z (−20° to +40° checked) | sleeve `paint`, the rest solid | 51 / 52 |
| `bobSoldier24` | the soldier of still 6: a long horizon-blue greatcoat that flares to the calf, a belt, a wide dark beret, a dark strap down the middle of his back, dark puttees | 1.75 high | solid | 275 / 280 |
| `bobTimers24` | the timekeepers: a trestle table (0.7 × 1.6, 0.76 high) with the chronometer in its case, a field telephone and the list; two men behind it, one with a watch, one writing | 1.12 × 1.81 × 1.60; origin on the snow under the table's middle; the table runs along z and the men, 0.62 behind it, face +x | coats `paint`, hats `second` | 294 / 320 |
| `bobNotice24` | the notice board of still 5: a board on a post | board 1.1 × 0.8 across z, its middle 1.9 up; the post goes 0.4 into the snow; it reads from +x | solid | 22 / 30 |
| `bobNoticeFace24` | its face | 1.076 × 0.776 at x 0.0126; the same origin as the board | paint, uv | 2 / 2 |
| `bobNameBoard24` | a plank for a curve's name, nailed to a trunk | 0.9 (z) × 0.22 × 0.022; origin its middle, its back at x 0; it reads from +x | paint, uv (the edges take the picture's edge) | 10 / 12 |
| `bobBanner24` | the finish board of still 6: both faces | 6.5 (z) × 0.9; origin its middle; it hangs across the track | paint, uv (each side reads the right way round) | 4 / 4 |
| `bobBannerFrame24` | its edge, and the two ropes of each end: one up, one down | the same origin; the ropes end at (0, +2.0, ±4.6) and (0, −1.3, ±4.3): put a trunk 4.6 to 4.9 from the middle each side | solid | 32 / 40 |

### Beside the track, and the cableway

| Part | What | Size, origin, direction | Zones | Triangles / budget |
| --- | --- | --- | --- | --- |
| `bobStand24` | a section of the stepped stand of still 6: four terraces of packed snow held by boards on posts, a rail behind the top one | 4.0 along x, 2.4 deep, 1.6 high (the rail to 2.6); origin the middle of its front foot; the track is on its −z side and the steps (0.4 up, 0.6 deep) rise towards +z | solid | 160 / 180 |
| `bobFence24` | the low fence of thin poles along the run-in: three stakes, two rails | 3.0 along x, 0.9 high | solid | 45 / 48 |
| `bobTelPole24` | the telephone pole of still 7: a peeled trunk, three white insulators on iron pins, a side each in turn, snow on its head | 7.5 high; the wire runs along x through `telPole.wires` | solid | 58 / 60 |
| `bobPlankWall24` | planks on posts behind a bank, props behind, the bank's snow heaped against its track side | 4.0 along x, 1.4 high, leaning 10° (the top towards +z); the track is on its −z side; the snow reaches 1.15 out | solid | 60 / 60 |
| `bobCross24` | the wayside cross of still 3: a weathered post cut in at the neck under a rounded head, a small cross-piece 1.5 up, snow on the head | 2.6 high; the cross-piece runs along z | solid | 54 / 56 |
| `bobShed24` | the shed of still 3: boarded walls, a deep roof of snow with wide eaves, a stone chimney with a cap, a dark doorway with stacked wood, a ladder hung along the wall, a drift | 7 × 5 (walls), 3.6 to the snow's top; origin the middle of its foot; the ridge runs along x, the door and the ladder are on the +z wall | solid | 80 / 120 |
| `bobStraw24` | a heap of straw with snow on it | 3.0 × 0.8 × 1.5 | solid | 40 / 60 |
| `bobPylon24` | a line pylon of the cableway: a foot of dressed granite 1.2 high, a tapering tower of four angle irons braced with crossed flats, a cross-head with a saddle for each carrying cable and a roller under it for the haul rope | 13.62 to the cables; the foot 3.54 square and 0.4 into the ground; origin the middle of its foot; the line runs along x | solid | 226 / 240 |
| `bobTrestle24` | a trestle of the service line (a "cabrette"), of trunks felled on the spot: four splayed legs tied and braced, a cap with the cable's sheave, stones on its foot | 7.0 high; the line runs along x; its cable at `trestle.cable` | solid | 121 / 124 |
| `bobGoodsCar24` | the service line's open car: an iron beam that rides the cable on two pairs of wheels, and slung under it by two hangers a plank platform with a low board along its −z side | origin **on the cable** at the middle of the beam; the beam 3.9 and the platform 3.6 × 0.95 along x, the deck 1.52 under the cable and parallel to it | solid | 110 / 110 |
| `bobStation24` | the service line's station at the start: a quay of dry granite 1.1 high, on its back part an open timber shed (posts with knee braces, a boarded back, a pitched roof under snow) over the great cable wheel on its frame, steps on the +z side | quay 9 × 6, 6.0 to the roof's snow; origin the middle of its foot; the cable leaves towards +x from `station.cable` | solid | 254 / 260 |

### `meta.bob24`, and how the parts go together

- `sled`: `size` [3.4, 0.72]; `deck` 0.28; `seatTop` 0.305; `seats` five points on the seats, from the pilot back: x 0.40, −0.09, −0.54, −0.99, −1.44; `kingPin` [1.15, 0, 0], `pinTop` 0.19, `turn` 20 (degrees either way); `wheel` { `at` [1.16, 0.28, 0], `axis` [−0.5736, 0.8192, 0], `rake` 35, `hub` [0.8503, 0.7223, 0], `radius` 0.17 }; `wheelRatio` 2; `rake` { `pivot` [−1.38, 0.20, 0], `drop` [0, 22], `arm` 0.31, `teeth` [−1.715, 0.08, 0], `half` 0.3, `grip` [−1.30, 0.62, 0.285] }; `push` the two places for hands on the back rail [−1.67, 0.55, ±0.14]; `bow` [1.7, 0.25, 0]; `plate` { `at`, `size` }; `runner` 0.34 (a runner's middle from the sled's).
- **Steering**: to steer to the right (+z) by a degrees, turn `bobBogie24` −a about y and `bobWheel24` −a × `wheelRatio` about `wheel.axis`. **Braking**: turn `bobRake24` +drop about z.
- `crew`: `order` [pilot, man, man B, man, brakeman]; `legs`; `back` how far back each man is modelled (8, 24, 24, 10); `lean` how far the game may turn him from that: `forward` 30, `back` 8, `side` 25, and for the pilot `pilotForward` 22 and `pilotSide` 12; `shoulder`, `knee`, `ankle` in a seat's frame; `head` 0.86 (the top of a head over the seat); `bib`, `cloth` { `on`, `size` }.
- **A man** is two parts on the same point of his seat: `bobLegs24`, fixed to the sled, and his upper body, turned about that point by **Rx(side) · Rz(−forward)** (forward is a negative turn about z, a lean to the right a positive turn about x). All five at 25° to either side and at 30° forward sit clear of each other in the check pictures; their hands go with the body.
- `crew.pilot`: `shoulder` [−0.0654, 0.4654, 0.2] in his frame (the left at −z; turn it with his body); `upper` 0.31, `fore` 0.34; `elbow` [0, −0.8, 0.6] (z for the right arm); `handAngle` 15; `follow` 15; `rim` the two places his mittens hold with the wheel straight, in the sled's frame.
- **The pilot's arms**: his hand is its `rim` point turned about the wheel's axis by the wheel's turn, held to ±`follow` degrees (past that the rim slips through the mittens). With S the shoulder, H the hand, d the unit vector from S to H and D their distance (held to 0.649 at most): a = (0.31² − 0.34² + D²) / 2D, the elbow E = S + a·d + √(0.31² − a²)·n, where n is `elbow` with its part along d taken away, made unit. Then `bobPilotArm24` at S with +x turned to E − S, and `bobPilotForearm24` at E with +x turned to H − E (`Quaternion.setFromUnitVectors`). Inside the pilot's limits the hands are 0.34 to 0.65 from the shoulders, so the arms always reach.
- `pusher`: `hip` 0.84, `hands` [0.74, 0.55, ±0.14] in his frame, `behind` −2.41 (his place in the sled's frame, so that his hands are on `sled.push`), `cloth` { `at` [0, 0.84, 0], `turn` −72 }: `bobCloth24` put at `at` in his frame and turned −72° about z lies on his back.
- `starter`: `grip` [0.527, 0.82, 0.16], `high` [0.4072, 1.18, 0.16] (his upper hand), `foot` [0.7998, 0, 0.16] (where the pole stands on the snow), `pole` 18.4, `hook` { `length` 1.9, `grip` 0.865, `tip` [0.125, −0.765, 0] in the hook's frame }.
- `bell` { `shoulder` [0, 1.4, 0.215], `mouth` [0.3, −0.34, 0] from the shoulder, `swing` [−20, 40] }; `timers` { `table` [0.7, 1.6, 0.76], `back` 0.62 }; `notice` { `size` [1.1, 0.8], `middle` 1.9, `edge` 0.012 }; `nameBoard` { `size` [0.9, 0.22, 0.022] }; `banner` { `size` [6.5, 0.9], `ropes` }; `stand` { `size` [4.0, 2.4, 1.6], `steps` 4, `rise` 0.4, `tread` 0.6, `rail` 0.95 }: a spectator on step k (0 the lowest) stands at y (k + 1) × 0.4 − 0.03, z (k + 0.5) × 0.6; `fence`, `plankWall` { `size`, `lean` }, `cross`, `shed` { `size`, `door` }, `straw`.
- `telPole` { `height` 7.5, `wires` [0, 7.27, −0.15], [0, 6.97, 0.15], [0, 6.67, −0.15] }.
- `pylon` { `height` 13.62, `foot` 1.2, `footHalf` 1.77, `carry` [0, 13.62, ±2.0], `haul` [0, 12.6, ±2.0] }: the two carrying cables are 4 m apart, as built. `trestle` { `height` 7.0, `cable` [0, 6.78, 0] }. `car` { `deck` [3.6, 0.95], `drop` 1.52, `beam` 3.9, `board` −1 }: a `bobSledIdle24` stands on the car at (0, −1.52, 0) in the car's frame. `station` { `size` [9, 6, 6], `quay` 1.1, `wheel` { `at` [−1.2, 2.55, 0], `radius` 1.1 }, `cable` [−1.2, 3.65, 0], `shed` [−4.0, 1.4, 2.5] (its posts: from x, to x, their z) }: the quay before the shed (x 1.4 to 4.5) is open, for lifting a sled off.

### What differs from the plan's first table, and why

- **A man is two parts.** A seated man who leans as one piece lifts his boots off the foot rests or sinks them through the sled (30° forward moves a boot 0.33 m), so the legs are a part of their own, the same for all five (`bobLegs24`), and stay on the sled. The budgets moved with it: an upper body 380, the legs 200.
- **Five seats, not four**: the event's sled carries the pilot, three men and the brakeman of section 1, and still 4 shows them one behind the other.
- **`bobPlate24` is the two plates only.** The cloth (`bobCloth24`) rides on the brakeman's back and the number on the pilot's chest (`bobBib24`, new, from still 4), each in its man's frame.
- **The pilot's arm is two parts**, `bobPilotArm24` and `bobPilotForearm24` (new), both along +x and the same for both sides, no mirror. One stiff arm from shoulder to rim would have had to stretch between half and 1.4 times its length as he leans.
- **The crew's hands are not on side ropes**: where a rope would run, the knees of the man behind are. The men of still 4 hold on as modelled, arms over the knees behind them.
- **The pusher is 488 a stride** (the plan had 420), the starter 407 (300), the bell man and his arm 240 and 51 (220, 40), the soldier 275 (240): the heads have a jaw, a nose and a moustache now. The whole file is 6,079 against "about 6,500".
- **The soldier** wears the wide beret of the chasseurs alpins and no rifle: still 6 shows a beret and a dark strap down his back, and neither a kepi nor a rifle.
- **The telephone pole** has three insulators on side pins, as still 7, not two cross-arms (58 for 46).
- **`bobNoticeFace24` and `bobBannerFrame24` are new**, because a painted face must be a part of its own; `bobNameBoard24` is `paint` with uv over the whole plank.
- **`bobTrestle24` is new**: the service line that carried the bobs ran on timber trestles, not on the big line's iron pylons.
- **The pylon** is 13.62 to its cables (the part is 14.0 from its buried foot to its saddles), 226 for 200. The cross 54 for 40, the fence 45 for 40.
- **The timekeepers' table** is 1.6 long, the part 1.60 along z.
- **The stand** has no snow heaped on its ends, so that sections stand end to end; a rail behind the top terrace instead.

### Check pictures, and what falls short

`--render <folder>` writes `bob24-part-<name>.png` (and `-back`) for every part; the bare sled from all round and turned; the sled with its five men straight, leant into a curve both ways, bobbing forward, leaning back and under the brake (`bob24-crew-*`); the pusher's two strides; the joints close (`bob24-close-*`); and the scenes, with the crowd, pines and flag poles of `chamonix-1924.vgm`, the coats tinted dark and the boards white:

| Picture | Beside | What falls short |
| --- | --- | --- |
| `bob24-scene-start.png` | still 4, from its place | the crew of the still lie further back on each other (about 40°; the parts are modelled at 24° and may go 8° more); nobody holds the sled at the back; the starter's striped cuffs and the log in the foreground are not there |
| `bob24-scene-finish.png` | still 6 | the still's stand is longer and less regular than three sections end to end; the snow of the check pictures is grey (the studio light), not the models' |
| `bob24-scene-bank-1.png` | still 1 | the still's crew are in dark sweaters; the sweater is solid white, as the plan has it |
| `bob24-scene-bank-5.png` | still 5 | nothing of note |
| `bob24-part-bobCross24`, `-bobShed24`, `-bobTelPole24` | stills 3 and 7 | the cross's post is one timber, the still's looks split in two |
| `bob24-crash-bobManUp24-front.png`, `-side`, `-behind`, `-q`, the same for `bobManDown24`, and `bob24-scene-crash.png`, `-b` (two standing and three sitting round a sled on its side) | no still: the film shows no crash | both are stiff, one pose each: five of them scattered read as a crew picking itself up only when they are turned different ways; the snow on the sitting man is small |
| `bob24-scene-cableway.png`, `-station`, `-pylon` | the photographs of 1911 to 1924 at remontees-mecaniques.net (looked at, not kept) | the saddles, the haul rope's rollers and the station's lay-out are read from small photographs; the pylon's height is a typical one, not a measured one |

### Not checked by the modelling session

- Nothing in the game: no part has been loaded by three.js, tinted, or painted with a number or words.
- The brakeman's right mitten is modelled where the lever is with the rake half down; the lever moves 8 cm either way from it, and further when he leans.
- A crewman's hands leave his knees when the game leans him far forward: they go with the body.
- The pilot's arms outside his own limits (`pilotForward`, `pilotSide`, `follow`): the hand is then brought in along the line to the rim and the mitten falls short of it.

## 11. Who does what

Both sessions work in the same checkout and never edit the same file. **Neither commits** unless the owner says so.

| Coding session | Modelling session |
| --- | --- |
| New in `public/games/vikersund-gp/mods/`: `bob-physics.js`, `bob-track.js`, `bob-world.js`, `bob.js`, `bob-sound.js`, `bob-event.js` | `vikersund-gp/models/bob_1924.py` (new), `build.py` (the new `--only bob-1924`) |
| `olympics.js`, `olympic-flags.js` (`GBR`, `BEL`), `menu.js`, `achievements.js`, `mods.css`, `theme.css`, `index.html`, `game.json` | `public/games/vikersund-gp/assets/models/bob-1924.vgm` (new) |
| `vikersund-gp/bob/check.mjs` (new) | |
| `vikersund-gp/README.md`: the first line, the folder table, the mods table | `vikersund-gp/README.md`: a row in "The models" |
| This file: sections 2 to 9, 12 and the History | This file: section 10 and the History |

### Coding milestones

| | What | Done when |
| --- | --- | --- |
| **B1** | Physics, track and driver, no graphics: `bob-physics.js`, `bob-track.js`, `check.mjs`. | `node vikersund-gp/bob/check.mjs` passes every window of 5.3. This milestone gets the time it needs. |
| **B2** | A run on screen with stand-ins: `?bob=1924`, the swept track, the mountainside, a box sled with five box men, the chase camera with its roll, the dial, the clock, steering, brake, going out, the pause, leaving. | A run can be driven from the first curve to the banner on keys; `&auto=1` shows the driver's run at its Node time; over the bank ends it with the right words; leaving gives back an ordinary jump. |
| **B3** | The start, the bobbing, the run-out, the pilot's view, touch at 390 × 844 and 844 × 390, difficulty's help. | A whole heat from the horn to a stopped sled, on keys and by touch. |
| **B4** | The world of 7.1, the film and cards, the sound, the replay and the opening; the modelled parts when the file is there, `?models=0` checked. | Stills from the run and the replay stand beside the owner's eight without embarrassment; nothing modern is on the picture. |
| **B5** | The event: the field, four heats and quick play, the boards, `cham24-bob4` in the Games and in practice, the flags, the ceremony's hand-over, achievements, English and Norwegian. | The bobsleigh plays from the Olympic menu to the final board, alone and in a run of the Games that goes on to the jump; a saved run still works. |
| **B6** | Tuning with the person stand-in, the README, this file's History. | The finish line below. |

### Modelling milestones

| | What | Done when |
| --- | --- | --- |
| **M1** | The sled and its moving parts, the five men, the pusher | written, check pictures looked at beside still 4, inside budget, the same bytes twice |
| **M2** | The starter and hook, bell man, soldier, timekeepers, notice and name boards, the banner | as above |
| **M3** | The stand, fence, telephone pole, plank wall, cross, shed, straw, the idle sled, the pylon, goods car and station; section 10 completed; the README row | the finish set up as still 6 in a check picture |

### The finish line

The four-man bobsleigh of Chamonix 1924 can be played from the Olympic menu through the opening, the start, four heats (or one, or two) with the boards between and the final board, on a desktop window with keys and on a phone with touch, with the modelled parts and with `?models=0`, with the film look on and off, in English and Norwegian, with no errors in the console; a gold in a run plays the ceremony and goes on to the ski jump. The check passes. The jump, the alpine events, the skating and the drive play as before.

## 12. Oslo 1952 and Lillehammer 1994 (not built yet)

What the shared code is shaped for, so that each is a track, a preset, a dress and a field, not a rewrite:

| | Oslo 1952 | Lillehammer 1994 |
| --- | --- | --- |
| Track | Korketrekkeren at Frognerseteren: a temporary track of snow and ice, tall vertical ice walls | Hunderfossen: refrigerated concrete, roofed curves, 16 curves |
| Events | Two-man and four-man | Two-man and four-man |
| Start | A standing push by the whole crew from cut grooves, heavy strides | A 50 m sprint in spiked shoes down the grooved start, the brakeman in last, the push handles folded in |
| Driving | `bob1952`: heavy, fast, a wheel, the rake before "Veggen", bobbing still worth a little | `bob1994`: quick and exact; any steering scrubs; hundredths |
| Too high | Over on its side, sliding down the track on the crew's shoulders | The same, under a roof lip |
| Camera | The chase camera with a judder on the rough ice | The same, with the picture narrowing and the wind roaring over 115 km/h |
| The look | The 1952 film look of `alpine.js`, the alpine events' broadcast boards | Colour, the 1994 broadcast graphics, a line of frost wear as the groove |
| Timing | Hundredths | Hundredths |

What the research of 2026-12-16 found, to be checked against the owner's briefs:

- **Oslo 1952** (Wikipedia "Korketrekkeren", Olympedia results/281 and 288): a separate bob run beside the Korketrekkeren toboggan run, 1,507.5 m, from 429.2 to 304.85 m (124.35 m of drop, 8.6 % on average, 3.7 to 13.9 %), 13 curves of 14 to 50 m radius, built of snow banked by hand and sprayed with water; the sleds driven back up by lorry. Named curves: 1 Ole Lukkøye, 2 Sigurd Lundekurven, 6 Cattanikurven, 7 Syvern, 8 Vendelboekurven, 9 Veggen, 11 Snipp, 12 Snapp, 13 Snute. Two-man (14–15 February): Germany (Ostler, Nieberl) 5:24.54, USA 5:26.89, Switzerland 5:27.71; runs of about 1:21. Four-man (21–22 February, 15 sleds): Germany (Ostler) 5:07.84, USA I 5:10.48, Switzerland I 5:11.70; runs of about 1:17. The last Games without a weight limit.
- **Lillehammer 1994** (Wikipedia "Lillehammer Olympic Bobsleigh and Luge Track", Olympedia results/417 and 424): 1,365 m for bobsleigh, 16 curves, 15 % at the steepest, about 130 km/h; the sources give the drop as 107, 112 or 114 m; no curve names found. Two-man (19–20 February): Switzerland I (Weder, Acklin) 3:30.81, Switzerland II 3:30.86, Italy I 3:31.01. Four-man (26–27 February): Germany II (Czudaj) 3:27.78, Switzerland I 3:27.84, Germany I 3:28.01; runs of about 52 s.

## 13. Decided by the owner, and still open

From the brief of 2026-12-16: three eras; immersion first, everything era-correct; the cadence start, the banked line, the brake and the bobbing as mechanics; four runs with a one- or two-run quick play; the 1924 track's figures and field; the film look; planning on Fable at medium, coding on Opus at medium.

Decided by the planner, for the owner to overrule: the four points under section 2; the bobsleigh before the jump in Chamonix's list; two heats by default inside a run of the Games; a restart on easy; the speed shown small under the dial; the pilot's view on C; the replay as a newsreel.

Found by the research of 2026-12-16, and so no longer open: the curve names are real (the official plan); the cableway stood, and its service line carried the sleds up.

Open:

1. **The start and the steering** (points 1 and 2 under section 2): the plan follows the still; the brief says a standing push and ropes.
2. **Oslo 1952 and Lillehammer 1994**: the owner's briefs for them. What the research found for them is in section 12.
3. **Who models**, and at what effort.

## History

| Date | Change |
| --- | --- |
| 2026-12-16 | First plan, from the owner's brief, eight stills of the Olympic film, Olympedia (results/229, editions/29/sports/BOB), the English Wikipedia articles on the event and on the track, the track's plan from the organisers' report of 1924 and the history of the téléphérique des Glaciers at remontees-mecaniques.net (reportage 3869). Nothing built. |
| 2026-12-16 | **The models are built** (section 10): `bob_1924.py`, `--only bob-1924`, `bob-1924.vgm` with 39 parts, 6,079 triangles, the same bytes twice. Changed from the plan's table, and why is in section 10: a man is two parts (`bobLegs24` fixed to the sled, his upper body leaning from the seat), five seats, the pilot's arm in two parts along +x with an elbow (`bobPilotArm24`, `bobPilotForearm24`), new `bobBib24`, `bobCloth24`, `bobNoticeFace24`, `bobBannerFrame24` and `bobTrestle24`, `bobPlate24` the two plates only, the soldier in a beret without a rifle, three insulators on the telephone pole, budgets. Check pictures set up as stills 4, 6, 1 and 5 were looked at beside them. Nothing has been loaded in the game. |
| 2026-12-16 | **Two men for after a crash** (section 10), asked for by the planning session after the owner saw the crew get up still seated: `bobManUp24` (standing, 408) and `bobManDown24` (sitting in the snow, 417), each one part with its origin on the snow under the hips, facing +x. `bob-1924.vgm` is now 41 parts, 6,904 triangles, 193,744 bytes; the 39 earlier parts and `meta.bob24` are the same bytes as before, and a second build gives the same file. No new point in `meta.bob24`. |
| 2026-12-16 | **B1, the physics, the track and the check** (`bob-track.js`, `bob-physics.js`, `bob/check.mjs`): every window of 5.3 kept. Measured: the track 1,369.89 m, the ten altitudes 0.00 m off, 19 curves, smallest radius 11 m, closest approach 41.8 m, at most 8.5 m off the plan's line. The driver, heat 3: 1:24.90, top 80.7 km/h, reversals 52 to 58 km/h, peak 1.69 g, no wall; heat 1 1:26.60, heat 2 1:26.06, heat 4 1:25.54. Never braking: out at 218 m (Les Myrtilles). Hands off: out at 438 m. Floor line +8.82 s (0.46 a curve); 20 % too high +3.46 s with `T` over 0.8 at 3 curves; no bobbing +0.60 s; a perfect start 9.72 m/s at curve 1; every beat missed +2.12 s; braking long +4.33 s; the person 1:28.35 clean, on easy 1:28.22 clean; the same inputs twice identical; `bob1952` and `bob1994` run their test track without a NaN. **Three windows moved**: the speed at the reversals 35–50 → 45–62 km/h and the peak load 1.8 → 1.5 g (on the real track's fall and radii, a sled that keeps the real times cannot be as slow as 50 km/h into a 11–16 m curve, and the balanced line on those banks holds the load under 1.8 g), and hands off "before Les Pouteretz" → "by the end of Les Pouteretz" (the free wheel goes over at its apex, 438 m, nine metres short of its end; earlier only by a wheel kicked harder than the rattle justifies). **Numbers changed from 3.4**, and why, are in 3.4, 4.1 and 5.1: `μ` 0.036 → 0.015, `CdA` 1.0 → 0.65, brake 2.6 → 5, grip 5 → 6, bob 0.26 → 0.56 with `vBob` 25, `T` from half the wall, the start's 0.42 / 0.28 / 0.17, the four heats' snow, a 20 m nearly flat start. The margins are thin: no bobbing at +0.60 s (the window's floor), heat 2 at 1:26.06 and the top at 80.7 km/h. |
| 2026-12-16 | **B2 to B4, the run on screen** (`bob-world.js`, `bob.js`, `bob-sound.js`, styles in `mods.css`, scripts in `index.html`): as sections 6 and 7, with the models of `bob-1924.vgm` and `chamonix-1924.vgm` loaded and box stand-ins for the parts not modelled (`?models=0` for stand-ins only). Seen in the browser: the start scene with the crowd, the station and the cadence bar; the chase camera rolling into Les Myrtilles with the rake down; the pilot's view; the driver's heat 1 on screen finishing at 1' 26" 59 against Node's 1:26.60; the newsreel's five shots (the start and finish tripods were moved after a look: the start's was inside the crowd, the finish's behind the stand); going out ("Sorti de la piste", the shot from the bank); the practice card; a phone at 390 × 844 and 844 × 390 (the touch buttons and the tall camera). Fixed on the way: the replay could stand still on a negative frame time (seen with the stepped clock; the frame time is clamped at 0 now), a sled that went out and slid to a stop never ended its heat, and a sled with no input stopped on the start's flat (the groove's extra friction there: it counts from 30 m now). |
| 2026-12-16 | **B5, the event** (`bob-event.js`; `olympics.js`, `olympic-flags.js`, `menu.js`, `game.json`): `cham24-bob4` first in Chamonix's list (the Games now have 16 events), the field of 8.1, the boards, four, two or one heats, the easy restart, GBR and BEL, Practice, the achievements (`bob-clean` titled "Down the Middle", see 8.3), English and Norwegian. Played in the browser with the driver (`?auto=1`): an event alone with two heats to the final board (gold, 2:52.66, both achievements, the medal kept, the menu back); a run of the Games from the nation through the opening, two heats, the final board, the ceremony in the film look and the 1924 sweater (Coubertin presenting), "The Games go on" with the medal table, to the jump's own opening; on easy and in Norwegian, going out, the restart, and the heat's time with 5 s added (95.93 → 100.93). No error in the console. The leave dialog's "Keep jumping" says "Keep going" in the bobsleigh. |
| 2026-12-16 | **B6** and what was **not checked by hand**: the tuning with the person stand-in is the check's (1:28.35 clean; on easy 1:28.22); the README's first line and tables. Not checked by hand: a heat driven with real keys in real time (the browser pane was hidden, so the frames were stepped by a script and the keys sent as events; the timing of the strides, the load-in and the bobs by a person is untried), the sound (nothing was listened to), touch input (the layout was seen, no finger was used), the film switch in the pause card, an ordinary jump and the 1924 jump after these changes (the bundle's own loop does not run in a hidden pane; the code they use changed only where `olympics.js` now asks for `kind: 'bob'`, and the jump's opening was seen to start after the bobsleigh in a run), the frame rate on a phone, a saved run from before the bobsleigh going back for it, and the eight stills laid beside the screenshots one by one (the screenshots were judged against the plan's words for them, not against the stills). `node vikersund-gp/alpine/check.mjs`, `skate/check.mjs` and `drive/check.mjs car` still pass. The start and the steering (13, point 1) stay as the plan has them, with `start.strides` and `play` easy to change. |
| 2026-12-16 | **The models' exact table (section 10) wired in** `bob-world.js`, on the modelling session's hand-over: the pilot's arms as `bobPilotArm24` and `bobPilotForearm24` with the elbow formula of section 10, the hand on its `rim` point following the wheel up to ±`follow`; the wheel turned by `turn × wheelRatio` with section 10's signs (it turned the wrong way and too far before); the pilot's own lean limits (`pilotForward` 22, `pilotSide` 12); `bobNoticeFace24` and `bobBanner24` painted with the notices' and the banner's pictures, `bobBannerFrame24` with its ropes to two trees 4.75 m out; the service line on `bobTrestle24` 14 m beside the big line (further where a trestle would stand on the track), the goods car riding it with an idle sled on its deck, the big line's two carrying cables 4 m apart at `pylon.carry` (read as a pair of points). Seen in the browser: the crew and the pilot's arms close up with the wheel turned, the finish banner on its ropes, the trestles and cable, the goods car, a notice board reading the right way round; a driver's heat still ends at 1' 26" 59; no errors. The check still keeps every window. |
| 2026-12-16 | **Four faults from a driver's heat fixed** (the planning session's list). *The chase camera* lost the sled on the banks (it stood at 0.6–0.9 of the sled's place across the track and looked at a point 12 m ahead at 0.4 of it): it now stands behind the sled where it is on the wall and aims 0.4 of the way from the sled to its line 7 m ahead, still rolling 0.7 of the bank. Measured with `bob/camera-check.js` over the driver's heat 1, 2,548 frames from 1.3 s to the line: the sled's middle stayed between x −0.28 and +0.27 and y −0.21 and −0.04 in clip space (the window: ±0.4, at most +0.2), none outside; Les Myrtilles, Place Verte and Le Pylône seen with the sled in the middle. *The groove* was drawn on the right line all along (the snow's shade by wall column made the low inside wall dark, which read as lines on the floor): the shade now goes by height on the wall, and the groove is two worn runner tracks at the groove's `u` ± the runner gauge, built from the same `groove()` array the physics' clean band uses; at Les Myrtilles the drawn track lay 0.13 m from the sled. Over the whole run the driver of heat 3 keeps within 0.24 m of the groove (mean 0.036, never outside the 0.25 m band); heats 1, 2 and 4 stray to 0.57, 0.49 and 0.31 m, at 178, 178 and 1,024 m. *The loose wedge* in the run-out was the lower cableway station's snowy roof, set where the plan has the station, on the run-out's bank (its foot 1.25 m inside the outer edge): both stations now step out from the track until they stand 12 m clear. A list of every merged part whose foot is inside the walls (`vgp.bobWorld.inTrack`) found nothing else inside but the finish's banner frame and the straw bales across the end (meant); the plank walls stand on the rim, as meant. *The J. Balmat shot* looked at the back of a notice board over a hump: the tripod now stands behind the people at the exit, on the inside, looking back up at the outside bank (its own lens, 50°), and eight more people stand on the outside rim past the plank walls (placed; not made out in the picture). The five shots were looked at again: the start, Les Myrtilles, J. Balmat and the finish read as meant; *the forest's* tripod looked at the bank's back while the sled passed behind it, and stands 0.8 m from the rim and 3.4 m up now, with the sled seen coming down through the trees. Not done: the J. Balmat name board's face is not in the new picture. The check keeps every window; a driver's heat still ends at 1' 26" 59. |
| 2026-12-16 | **The owner's first play-test: the snow and the flight.** *The snow you could see through:* the track's surface was swept with its triangles wound the wrong way, so the trough's own faces were culled and what showed was the mountainside's mesh 3 m under it (its own snow picture, speckles and grid steps, cut through by the trough's lip): the diagonal bands and staircase patches, the dark sliver on the bank and the shadow's fan under the sled were all that ground. Worse, the floor's seven points ran right to left while the walls ran left to right, so the floor strip folded back under itself. Fixed in `bob-world.js` (the floor in the walls' order, the triangles wound to face into the trough; the groove's runner tracks turned back to match): the floor's normals, 270 up and 108 down in each 40 m block before, are all up. Not the cause: the shadow (bias −0.0003, normal bias 0.12, a 1,024 map over ±48 m following the camera's look), the snow picture, transparency (none) or the depth range (near 0.1, far 12,000). Seen at 1,857 × 944 on the straight after the start, at Les Myrtilles, Place Verte and Le Pylône, and at 800 × 600 in the chase and the pilot's view: one solid, softly shaded surface, tree shadows lying on it. *Off the track is a flight* (3.3, 4.4): `launch`, `flyStep` and `throwOver` in `bob-physics.js`; the world's ground, lip and trunks as `vgp.bobWorld.env`; the men thrown off, the bursts, the camera, `crack` and `thud` in the sound. Measured (`bob/check.mjs`, Node's plain slope and forest): never braking leaves Les Myrtilles at 62.3 km/h (0.7 m/s up), 0.58 s in the air, first touch 10.0 m out and 1.3 m down, two landings (3.6 and 0.8 m/s into the snow), at rest 29.3 m from the rim after 4.1 s, never more than 0.2 cm under the snow. Thrown over the same rim with 2 m/s up the wall: at 60 km/h 0.55 s and 9.1 m to the first touch, at rest 27.1 m out; at 80 km/h 0.55 s and 12.1 m, at rest 42.5 m out; creeping over (60 km/h, 0.3 m/s up) 0.33 s and 5.5 m; the same throw twice at rest at the same place to the bit. In the browser (heat 1 with the brake taken away, over at Les Pouteretz at 68.8 km/h): 0.69 s in the air, first touch 13.1 m out at 5.4 m/s into the snow, stopped dead by one of the world's pines 29.7 m out after 2.7 s, the men down in the snow, then on their feet, the shot from the bank, "Left the track"; no error. Every window of the check still kept; a driver's heat still ends at 1' 26" 59 and the camera check still passes (2,547 frames, none outside). Not done: the plank walls on the rims are not obstacles (a sled flies through them); the men get up in their seated pose; the crowd does not run. |
| 2026-12-16 | **The owner's second play-test: the planks, the men, the crowd, the start.** *The plank walls* (3.3, 4.4) stop or break a flight: one list of them from the track (`BobPhysics.planks`), which the world stands its planks on and hands back with their modelled height as `env.planks`; a flight crossing the line 1 m beyond the rim is held under 4 m/s outward (back into the track on its side, 35 % of its speed along, *Overturned*), breaks the planks faster (40 % of its speed outward kept, the plank taken out of the wall's mesh), tips over their top within 0.4 m of it, clears them higher; splinters and the crack. Measured (`bob/check.mjs`, Les Myrtilles): over at 40 km/h with 1 m/s up the wall it meets the planks at 2.2 m/s outward, is held and stops in the track at 218 m; at 80 km/h with 2 m/s up, 6.2 m/s outward, broken, on at 2.5 m/s, 0.92 s in the air, first touch 19.7 m out, at rest 43.6 m out, at most 1.6 cm under the snow. Never braking now breaks them at 4.3 m/s (out at 218 m, first touch 9.6 m, at rest 48.1 m). The flights without planks are measured at curve 4 now (60 km/h 8.9 m, 80 km/h 11.9 m, creeping 5.5 m). In the browser, heat 1 with the brake taken away goes over at Les Pouteretz and is held: it slides 10.8 m on its side in 2.6 s, the crew spilt 6 to 9 m beyond it in the track, four up and one sitting; thrown at 80 km/h over Les Myrtilles it breaks a plank (one gone from the wall), stops against a pine 20.1 m out, the crew 0.6 to 1.9 m round it. *The men* lie as `bobManDown24` and get up as `bobManUp24` (the modelling session's parts, which `bob-1924.vgm` has, are the ones seen; upright box stand-ins with `?models=0`) each after 1 to 2.5 s, the third staying down; two crews of four stand waiting by the start's station. *The crowd* (4.4): after the Myrtilles throw 5 ran (four spectators and the bell man) and 11 turned to look, the side the bank shot looks from kept open; a held sled's people gather at the rim above it. *The start* (4.1): Space does nothing until one stride before the window (a press 1.19 s before it: the load-in stays missed, and a press in the window after it is clean with all 8 strides); half a stride before it: too early; in it: clean; 0.18 s after: late; a Space among the strides is neither a stride nor a bob; the bar stays through the push zone with a tick and the word ("Too early", "All aboard", "He stumbles on") for at least 0.8 s, and its "JUMP ON!" label is no longer cut off at the bar's end. *The start camera* (6.1) stands behind the brakeman, eases into the chase, and keeps every figure over 1 m from its line to the sled (the starter 1.24 m, after he now steps back when his hook is up; 1.15 m before); the brakeman's feet stay at most 0.71 of the height, the bar from 0.79 (1,640 × 700) and 0.84 (800 × 600). Seen at 1,640 × 700: the push, the bar after an early press, the held sled and its crew, the broken plank, the bank shot with the crowd; at 800 × 600: the push. The camera check still passes (2,548 frames, none outside, y now up to +0.09 from the eased start); every window of the check kept; alpine, skate and drive car still pass; no console error. Not checked: the straw's smaller gathering on screen (the same code at 20 m), the waiting crews on screen, the sound of the splinters (not listened to), real keys in real time. |
| 2026-12-16 | **The start is one key** (4.1), on the planning session's word after the owner pressed Space to push, as in the skating's start, and so ended the bar (this replaces the previous row's "Space does nothing until one stride before the window"). Space, W and ↑, and a tap anywhere on a phone, count for every marker: each press goes to the nearest one; on a stride in its window it is rated; on a stride already made it takes that stride one grade down (a Miss at most); near the load-in it is rated by the press nearest the window, clean in it, a stumble if early by more than the window, late, or not pressed. No press ends the push: an early press waits for the window to pass, and a later one in it is still clean. The help line is "Space on each stride, and once more as he jumps on" ("Mellomrom på hvert steg, og én gang til når han hopper på"), the touch halves are one tap anywhere, and the top comment of `bob.js` says so. Measured (`bob/check.mjs`): in the window clean with 8 of 8 strides perfect; 0.28 s early rated early with all 8 strides still made, when the window had passed (0.14 s after its middle); 0.18 s late, late; none, missed; early and late both 2.97 m/s a second after the window against 3.92 clean; an early press then one in the window, clean; a press 0.2 s after the fourth stride takes it to Good and the push goes on to a clean load-in; the load-in's press is not also a bob (0 bobs). The driver's heat 3 is still 1:24.90, a perfect start 9.72 m/s at curve 1, every beat missed +2.12 s. In the browser with key events (Space, W and ↑ in turn on the eight strides, a held Space with repeats after the fourth, Space 0.2 s before the window): eight Perfects, the repeats did nothing, the push went on past the early press, rated "Too early" with the tick at −0.31 s on the bar once the window had passed, no bob counted. The camera check still passes (2,548 frames, none outside); every window kept; alpine, skate and drive car still pass; no console error. Not checked: a tap on a phone, real keys in real time. |
| 2026-12-16 | **The owner's third play-test: the start and the bob call.** *The start* (7.1, still 4) was a bare sheet: behind the line the ground took the trough's start for its nearest point and stood 3 m under the floor, the 4 m mountainside grid bulged 0.8 m over the line and buried the flat apron, and the trough began with its full walls as a slab end. Now one height model of the apron (`B.apron`) gives the ground, the grid and every prop their snow; its mesh is the trough's own cross-section in the middle, growing from the apron's snow over 7 m; its picture is painted (trampled snow, boot prints, the dark path from the station, the drag tracks from the quay, scrapes, the runway with twigs and straw); ten heaps; the start's plank, two posts and the wire to the table; three waiting sleds with their crews; shovels, brooms, sacks, a crate, the rope on stakes, two pennants (box stand-ins: `bob-1924.vgm` has none of these parts). The view while the track is cleared now stands on the right of the sled, 1.8 m ahead and 4.2 m out, so the starter at the bow stands beyond the sled and not against the lens (the black figure filling the left of the owner's screenshot). The crowd keeps 1.5 m from the three start cameras' lines to the sled (9 tries failed and went further out). The far post's wire first ran across the floor under the sled's bow and was taken out. Seen at 2,000 × 1,060: the side view (the starter, the crew, the station's crews, the rope, the heaps; no figure near the lens), the push camera (the runway with twigs, the rope and stakes, the posts, the heaps, the lips covered) and the newsreel's tripod (rendered through it during the push: the apron, the crowd, the rope, the sled at the line; no bare sheet). *The bob call* (6.2) is a beat bar: `SPACE` and `HOP !` over a bar whose marks slide to a fixed line one a beat and turn white on it, the rating and the speed it gave answered on it (the driver's first bob: Perfect, +1.7 km/h), a hint under it in the first two heats, the phone's button ringed and white on the beat; it shows only while the call is on and not while the start's bar is up (the first call comes at 7 m, under the start's bar, and was first drawn over it). It was first set just over the dial, where it lay on the sled in the chase view; it stands between the curve's name and the sled now. Seen at 2,000 × 1,060 and 800 × 600 at a beat: clear of the dial, the lever, the clock, the name card and the sled. The old ring is gone. The camera check still passes (2,548 frames, none outside, x −0.21 to +0.20, y −0.21 to +0.09); every window of the check kept (a driver's heat 3 still 1:24.90); alpine, skate and drive car still pass; no console error; the bundle untouched. Not checked: a phone's tap on the beat, the beat bar with the film look off (the gold border), real keys in real time, the frame rate with the apron's 8,100 triangles and props on a slow machine. |
| 2026-12-17 | **The bob call is a quiet cue on the dial** (6.2), on the planning session's word after the owner found the beat bar of the previous row too much in the face ("it doesn't even need to be a bar"). The bar, its `SPACE` keycap and the big `HOP !` are gone; a thin ring outside the dial's rim closes linearly onto it over each 0.7 s beat (44 px of travel against the rim's 121 px radius), the rim pulsing white as it touches; a small `HOP` right of the speed lit while the cue is on; a press answered by the rim (white Perfect, grey Good), a shake (Miss) and the gain by the speed for 0.5 s; the hint under the dial; the phone button's outline closing the same way. Seen at 2,000 × 1,060 and 800 × 600 in the driver's first call: the ring halfway out, the rim white on the beat, `HOP` lit, `+1.7` and `+1.6` by the speed, the hint under the dial, and the upper half of the picture empty; beside it the bar it replaces at 800 × 600 (`hop-before-after-800x600.jpg` in the session's scratchpad, not kept). The camera check still passes (2,548 frames, none outside); every window of the check kept (the driver's heat 3 still 1:24.90); alpine, skate and drive car still pass; no console error. Not checked: the cue with the film look off (gold), the phone button's ring on a phone, a Miss's shake on screen, real keys in real time. |
| 2026-12-17 | **A bob's word at the dial** (6.2), on the planning session's word after the owner found that the rim's flash alone did not say how the press went. Each press shows `Perfect`, `Good` or `Miss` (`Perfekt`, `Bra`, `Bom`) just over the dial's rim, centred, the speed figures' size, for 0.6 s (0.45 s full, then a 0.15 s fade), white, grey and grey in the film look, gold, cream and red without it; a Miss shakes the word with the dial; a press with no call shows no word, only the shake. Staged with the driver switched off at the first call and Space sent at the beat, 0.12 s and 0.26 s after it: Perfect (+1.7 km/h), Good (+1.0) and Miss, each seen at 800 × 600 with the word just over the rim and clear of the sled's bow; on an upright phone (390 × 844, film look off) Perfect in gold and Miss in red with the shake, clear of the sled, the gold ring and the `HOP` button's closing outline seen; a press after the call ended counted as a bob with none called, no word and no message, the dial shaking. The word lies 1.2 `u` under the dash's top, where TROP HAUT is drawn above, so they cannot stack. The camera check still passes (2,548 frames, none outside); every window of the check kept (the driver's heat 3 still 1:24.90); alpine, skate and drive car still pass; no console error. Not checked: the word at 2,000 × 1,060, TROP HAUT on screen together with a word, real keys in real time. |
| 2026-12-17 | **The ring cue explains itself** (6.2), on the planning session's word after the owner could not tell what to press or when. A `SPACE` keycap beside `HOP` whenever the cue is on (none on a phone); the rim as a target: a thin line on its outer edge while the cue is on, brightening steadily over the ring's last fifth to white on the beat, the ring thickening as it arrives; the sentence "Press Space as the ring touches the dial" under the dial for the whole of the first three calls of an event and of every call in practice; a second line in the start's help, "On the straights: Space as the ring touches the dial, and the crew bob.", with the start's bar raised one line (1.8 → 2.8 `u`) because that line ran into its `PUSH!` (the brakeman's feet still above the bar at 800 × 600). The old first-two-heats hint and its `vgp.bob.hint` count are gone. Seen: at 800 × 600 the start with both help lines, the first call with the sentence and keycap, a Good (+1.0) with all of it together; at 2,000 × 1,060 a Perfect (+1.6) and a Miss (grey, shaking), the sentence and keycap with them; the dial and its cue blown up three times for a look at 0.45, 0.10, 0.025 and 0 s before a beat: the ring well out, then thicker by the brightening rim, the rim nearly white, white on the beat. The event's count, by `vgp.bob.run` with a `teach` already at 2: the heat's first call carried the sentence (the event's third), its next two did not, and the count stopped at 3; in practice every call carried it. The camera check still passes (2,548 frames, none outside); every window of the check kept (the driver's heat 3 still 1:24.90); alpine, skate and drive car still pass; no console error. Not checked: a whole event of the Games with its three calls, Norwegian on screen, a phone. |
| 2026-12-17 | **The strides are W** (4.1), on the planning session's word from the owner ("change the first pushing to W"); this replaces the one key of the row "The start is one key". W or ↑ press the strides, Space the load-in, and a tap on a phone still does both; each press goes to the nearest marker, and a key on the other key's marker does nothing at all (Space among the strides is no Miss and costs no grade; W or ↑ by the load-in is not a jump). Everything else stands: no press ends the push, a key held does not repeat, the bar stays through the push zone with its result, and the load-in's Space is not also a bob. The bar has a small `W` keycap by `PUSH!` and a `SPACE` keycap by `JUMP ON!` (none on a phone); the help is "W on each stride · Space as he jumps on" ("W på hvert steg · mellomrom når han hopper på"); the top comment of `bob.js` says so. Measured (`bob/check.mjs`): Space in the window clean with 8 of 8 strides perfect; early, late and none as before (3.92 m/s clean, 2.97 early and late); an early Space then one in the window, clean; a second W 0.2 s after the fourth stride takes it to Good; Space on, after and before strides 4 and 7, nothing (8 of 8 perfect, no early load-in kept, then clean); W twice in the load-in's window, nothing (the load-in missed); a tap for every marker, 8 of 8 and clean; the load-in's Space not a bob (0 bobs). The driver's heat 3 still 1:24.90. The bar seen at 800 × 600. Not checked: real keys in real time, a phone. |
