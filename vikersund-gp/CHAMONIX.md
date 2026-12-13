# Vikersund GP: Chamonix 1924

A plan for a third Olympic Games in the Olympic mode: the first Winter Games, Chamonix 1924, with one event for now, the ski jumping at Le Tremplin Olympique du Mont on Monday 4 February 1924. It is built beside Oslo 1952 and Lillehammer 1994 on the same code (`mods/olympics.js` and the `olympic-*.js` files); read the README's mods table and the comment at the top of each of those files first. Two sessions build from this file: a **coding session** and a **modelling session** (Blender). Section 11 says who owns which files.

Nothing here is built yet. All numbers are start values, to be tuned inside the windows given with them.

## 1. The Games and the event, as they were

From the user's brief, the two official posters (the user's pictures: Auguste Matisse's eagle over a bobsleigh, and Alo's jumper in an orange sweater and white cap over the Mont Blanc range), and the Wikipedia articles on the Games and on the event.

| | |
| --- | --- |
| The Games | 25 January to 5 February 1924, Chamonix, Haute-Savoie. Held as an "International Winter Sports Week"; the IOC named them the first Olympic Winter Games afterwards (6 May 1926). Opened by Gaston Vidal. 16 nations, 304 athletes, 16 events. |
| The event | Ski jumping, Monday 4 February 1924, Le Tremplin Olympique du Mont, at Les Bossons |
| The hill | K-point 71.5 m (the brief; Wikipedia says 71), an in-run of 79.4 m of hand-packed snow, built into a forested mountainside |
| The field | 27 jumpers from 9 nations, two jumps each, no qualification |
| The marks | A scale of 0 to 20, the two jumps averaged, shown to three decimals. Style weighed heavily |
| The winner | Jacob Tullin Thams (NOR), 18.960, with two jumps of 49 m |
| Lengths | 35 to 50 m: heavy wooden skis and an upright body. The longest was Anders Haugen's 50 m |
| The bronze | Given to Thorleif Haug in 1924; a counting error was found in 1974 and the medal went to Anders Haugen. The game uses the corrected result |
| Records | Olympic record: none (the first event). World record: 65.0 m, Nels Nelsen, 1921 |
| Weather, as the game has it | Clear, −4 °C, still air (the brief) |

What was not there in 1924, and so is not in the game's Chamonix: an Olympic flame or cauldron (first lit in 1928), a podium (1932), loudspeakers, a scoreboard, start gates to choose between, wind or gate points, helmets, goggles, advertising, floodlights.

Two things the game does that 1924 did not, by the user's brief: the medals are handed out right after the event (in 1924 all of them were given at the closing on 5 February), and Baron Pierre de Coubertin hands them out himself.

What is invented, and marked so where it stands: the lengths of the jumpers below fifth place (the sources give totals only), the start order, the hill's angles, Coubertin's words.

## 2. Decisions in short

| Question | Decision |
| --- | --- |
| Games id, event id | `cham24`, era `1924`, city `Chamonix`; the event `cham24-k71`, `sport: 'jump'`, `kind: 'ind'`, `rules: 1924`, hill profile `mont`, K 71.5 |
| Where in the run | **First.** The run of the Games starts in 1924, then "28 years later" Oslo. A saved run goes back for Chamonix (the next event of a run is the first in `ORDER` without a medal). Every gold in one run now needs this one too. |
| Format | Two jumps for everyone, no qualification, no cut. The final mark is the average of the two. |
| The field | The 27 real jumpers with their real totals (section 6.1), and the player as a 28th starter. Real names, as in the 1952 downhill. |
| The player's nation | Any of the game's 20, as a guest starter. The flags and names are those of 1924 (section 9.2). |
| Flight | **Upright, with circling arms, and a rhythm to hold** (section 4): a mechanic of this Games alone. |
| Points | The 20-point mark of section 5. No wind points, no gate points, no flight bonus, no gate to choose. |
| Film look | **Black and white, at full strength all through**, the jump included (section 7.1). Off with reduced motion, and by a switch in the pause menu. |
| Graphics on the picture | Silent-film intertitle cards and period boards instead of the broadcast graphics (section 7.2). |
| Sound | No loudspeaker, no buzzer, no synth sting: wind, wood on snow, a horn, a muffled crowd, a brass band (section 7.3). |
| Ceremony | No podium: three in the snow before a table, Coubertin, one wooden flagpole hoisted by hand, a military band (section 8.2). In a run it is followed by fireworks over the valley, since the jumping is Chamonix's last event (8.3). |
| New bundle hook | One at most, for the flight pose (section 4.4). Everything else through what the mods already reach. |
| Models | A new file `chamonix-1924.vgm` and a 1924 jumper `jumper-1924.vgm` (section 10). The code builds a stand-in for every part and never waits for the files. |

## 3. The hill: Le Mont

A new profile `mont` in `olympic-hills.js`, on the natural hillside (no `tower`). Start values:

```js
mont: {
  inrunLength: 79.4, platformLength: 86, inrunAngleDeg: 30, tableLength: 5, tableAngleDeg: 6, tableHeight: 1.6,
  transitionRadius: 70, knollStartDeg: 6, knollEndDeg: 33, knollExponent: 2, P: 52, K: 71.5, HS: 78, U: 100,
  angleKDeg: 33, angleHSDeg: 30, flatEnd: 140, easeEnd: 152, counterSlopeDeg: -5, end: 240, record: 0,
  halfWidthFoot: 10, halfWidthK: 18, halfWidthU: 26,
}
```

- **Only `K` and `inrunLength` are from the sources.** The rest is typical of a hill of that size and year and is the coding session's to tune.
- **The jumps are short because of the snow and the body, not because the hill is small.** The in-run is hand-packed snow with no ice track: more friction than the game's `mu` of 0.045, set for this event and put back after (as `scoringCfg` is). The body in the air is section 4.2.
- **Windows the tuned hill must meet** (normal difficulty, measured with the game's own trial flight where it can be, and by playing):

| | Window |
| --- | --- |
| Speed off the table | 60 to 68 km/h |
| A clean jump with a good take-off and a held rhythm | 46 to 50 m |
| The best jump a player can make | 51 to 53 m: past 50 is possible, and rare |
| A late take-off and a lost rhythm, still standing | 34 to 40 m |
| Time in the air on a 48 m jump | 2.4 to 3.0 s (room for three arm circles) |
| Where they land | on the upper and middle slope, well above the K-point, as the brief says |

- No hill record line and no K-point glow in the picture (`record: 0`; the game's "sheets of light" across the hill are hidden for this event). What marks length on the hill is section 6.4.
- The game's own flying hill, its record and its top list are untouched, as for the other Olympic hills.

## 4. The flight: upright, arms circling

### 4.1 What the player does

| Phase | 1924 | Keys | Touch |
| --- | --- | --- | --- |
| In-run | As the game: hold the track. The crouch is higher (pose only). | A / D | as the game |
| Take-off | As the game: one press at the lip. Its quality counts in the style mark. | Space | as the game |
| Flight | **The windmill.** The jumper stands up over his skis and swings both arms forward in circles. A dial shows the arms going round; the player presses as they pass the top, once a circle. A / D still holds him level. W / S (the modern lean) does nothing here. | W or ↑ on the beat; A / D | a round button on the right for the beat; steering as the game |
| Landing | As the game: the landing bar and a telemark. `mods/landing.js` holds as it is. | Space | as the game |

### 4.2 The body in the air

Set when the event begins and restored when it ends, in `game.config.physics` (the bundle's `J.physics`: `liftAreaCoef`, `dragAreaBase`, `dragAreaCoef`, `mu`, and the `flight` block):

- **Less lift, more drag:** start with `liftAreaCoef` × 0.45 and `dragAreaBase` 0.26 → 0.55. Tune to the windows of section 3.
- **No angle to trim.** The game's flight has an angle of attack that the player trims towards a target and that the judges mark. Here the angle holds itself (the game's own assist, held on for the whole flight, or `game.input`'s automatic trim: the coding session picks what the bundle allows) and the W / S keys are taken by the beat. What disturbs the flight is the rhythm.

### 4.3 The rhythm

- **One circle is 0.8 s** (start value; 0.7 to 0.9). The first beat falls 0.45 s after the skis leave the table; a 48 m jump has three beats, a 36 m jump two. A beat that would fall in the last 0.35 s before the snow is not asked for (the landing has the player's hands).
- **A press is judged by its distance from the beat:** within 70 ms **steady**, within 150 ms **loose**, otherwise (or no press, or a second press in the same circle) **missed**. Easy widens both by half; hard narrows them by a fifth.
- **What a beat does:**

| Beat | The flight | The picture | The mark (5.2) |
| --- | --- | --- | --- |
| Steady | stability is topped up; a little carry (about +0.4 m a beat over the same jump with loose beats) | the arms come round together, the body is still | 1 |
| Loose | nothing | the arms come round a little apart | 0.6 |
| Missed | `game.physics.applyDisturbance({ pitchKick, rollKick, stabilityHit: 0.2, speedLoss: 0.01 })`: he tips, and A / D is needed | the arms flail, the skis part | 0 |

- Three missed beats in one flight, on normal and hard, leave too little stability to stand the landing softly: the telemark is still possible, but only inside the bar's narrow part.
- **The dial:** a ring about 90 px across beside the jumper, a hand going round with the arms, a mark at the top; the ring flashes white on a steady beat and shakes on a missed one. Drawn as the rest of 1924's HUD (7.2): white on black, no colour. A soft wooden tick sounds on each beat's instant so the rhythm can be held by ear.
- With **reduced motion** the dial does not shake or flash; it changes its border instead.

### 4.4 The pose

The poster's jumper is the reference: upright, a slight forward lean from the ankles, knees a little bent, skis together and level with the slope's fall (tips a little up), the head up.

| | Angle |
| --- | --- |
| Body from the skis | 70° to 80° (the modern flight pose is about 20°) |
| Knees | bent 15° |
| Arms | straight, both circling forward in the body's side plane: the shoulder angle is the dial's hand. Together on steady beats, up to 40° apart on loose ones, each its own way for 0.5 s after a missed one |
| Skis | parallel, 12 cm apart, no V; they part by up to 15° after a missed beat |
| In-run | the 1920s crouch: bent at knees and waist, hands at the knees, the back at 45° |
| Landing | the game's own telemark, deeper if the rig allows it |

How to reach the pose is the coding session's choice. The game's animation (`__vgpJumper.anim`) builds a flight pose in `targetFlight` from a table of joint numbers whose index names are private to the bundle. Either pose the rig's own groups after the game has (`vgp.beforeRender`), or add one hook in the bundle that hands out the index names and the pose table (for instance `__vgpPose = { Z, Yf }` beside `__vgpJumper`) and wrap `anim.targetFlight`. A hook is noted in the README's list of hooks, as the others are. The replay (`record-replay.js`) and the ceremony's standing jumper must still work.

### 4.5 The kit

In this event the jumper wears 1924 whatever the locker says, and gets his own kit back after: the white knitted cap of the poster, a wool sweater in his nation's first colour, breeches and long stockings, leather boots, mittens, wooden skis 2.4 m long with a toe iron and a heel strap, no bib (numbers were not worn on the chest in the pictures of the day; if the board needs a start number it is on the board only).

- With the models (`jumper-1924.vgm`, section 10.2): the 1924 shapes are swapped in by `jumper-models.js` as the modern ones are, and `jumper-kit.js` paints them (`knit1924`, `wood1924`, `cap1924`).
- Without them (`?models=0`, or the file missing): the game's own shapes with those three painted styles.
- The three styles are for this event only for now: they are not added to the locker's catalogue.

## 5. The marks

### 5.1 One jump

`mark = length + style`, at most 20, shown to three decimals.

- **Length:** `metres / 5`, the metres measured in halves as now. 49.0 m gives 9.800; 50.0 m gives 10.000; a longer jump goes on past 10.
- **Style:** 0 to 10, the mean of three judges, each of whom gives the sum below with a little noise of his own (sigma 0.12) and rounds to a quarter.

| Part | Marks | From |
| --- | --- | --- |
| The take-off | 0 to 3 | the game's take-off quality (`result.takeoff`): 3 at a perfect one, 1.2 at "good", 0 at missed |
| The flight | 0 to 4 | 4 × the mean of the beats' marks (4.3), less 0.5 for every second spent with stability under 0.5 |
| The landing | 0 to 3 | telemark 3 (2.4 if hard), two feet 1.5, a hand in the snow 0.6 |

- **A fall:** the style is 0.5 at most (the flight's part × 0.125), and the length counts half. A fallen 46 m jump is about 4.6 + 0.4.
- The game's own judges, style points, wind points and gate points are not used: `olympics.js` already rewrites the result in its `__gs64jump`, and for `rules: 1924` it writes these marks instead. The scorecard shows three lines (length, style with the three judges' marks, the jump's mark) and no wind, gate or bonus line.

### 5.2 The event

The final mark is the mean of the two jumps' marks. A textbook 49.0 m (9.800 + 9.2) beats a loose 50.0 m (10.000 + 8.0), as the brief asks.

**What it takes, on normal:** Thams is at about 18.96. A player with two clean jumps of 47 to 49 m and style near 9.5 wins; one loose jump means silver or bronze; a fall means no medal. The windows:

| A hand that | Finishes |
| --- | --- |
| times both take-offs well, holds every beat, lands two telemarks | 18.9 to 19.6: gold, not every time |
| is good but loose (one loose beat a jump, one two-foot landing) | 17.5 to 18.5: on or near the medals |
| misses a beat in each jump | 15.5 to 17: mid-field |
| falls once | under 13 |

## 6. The event

### 6.1 The field

Real jumpers and real totals (Wikipedia). The lengths of the first five are the brief's; **every other length is invented** from the total, by the rule under the table.

| # | Jumper | Nation (game code) | Total | Lengths |
| --- | --- | --- | --- | --- |
| 1 | Jacob Tullin Thams | NOR | 18.960 | 49.0, 49.0 |
| 2 | Narve Bonna | NOR | 18.688 | 47.5, 49.0 |
| 3 | Anders Haugen | USA | 17.916 | 49.0, 50.0 |
| 4 | Thorleif Haug | NOR | 17.819 | 44.0, 44.5 |
| 5 | Einar Landvik | NOR | 17.521 | 42.0, 44.5 |
| 6 | Axel-Herman Nilsson | SWE | 17.146 | invented |
| 7 | Menotti Jakobsson | SWE | 17.083 | |
| 8 | Alexandre Girard-Bille | SUI | 16.793 | |
| 9 | Nils Lindh | SWE | 16.737 | |
| 10 | Franz Wende | CZE (Czechoslovakia) | 16.480 | |
| 11 | Sulo Jääskeläinen | FIN | 16.418 | |
| 12 | Nils Sundh | SWE | 16.397 | |
| 13 | Tuure Nieminen | FIN | 16.262 | |
| 14 | LeMoine Batson | USA | 16.200 | |
| 15 | Kléber Balmat | FRA | 15.500 | |
| 16 | Harry Lien | USA | 14.917 | |
| 17 | Luigi Faure | ITA | 14.010 | |
| 18 | Peter Schmid | SUI | 13.437 | |
| 19 | Mario Cavalla | ITA | 12.605 | |
| 20 | Karel Koldovský | CZE (Czechoslovakia) | 12.501 | |
| 21 | Andrzej Krzeptowski | POL | 12.458 | |
| 22 | Gilbert Ravanel | FRA | 12.397 | |
| 23 | Hans Eidenbenz | SUI | 10.313 | one fall |
| 24 | Xaver Affentranger | SUI | 7.813 | one fall |
| 25 | Martial Payot | FRA | 7.355 | one fall |
| 26 | Josef Bím | CZE (Czechoslovakia) | 2.333 | two falls |
| – | Louis Albert | FRA | did not finish | falls in his first jump and does not jump again |

- Wikipedia's table gives Haugen 17.917; the brief and the 1974 correction's 0.095 over Haug give 17.916. The game uses **17.916**.
- **A jumper's jumps in the game.** Each has a style `s` and a length `d` that he jumps around: for the first five, `d` is the mean of his real lengths and `s = total − d / 5`. For the rest, `s = total / 2 + 0.2` and `d = 5 × (total − s)` (Nilsson: 8.77 and 41.9 m; Balmat: 7.95 and 37.8 m; Faure: 7.2 and 34 m). Each jump: length `d + 1.2 · gauss` rounded to a half metre, style `s + 0.15 · gauss`, so the order changes a little from game to game and the totals stay near the real ones.
- **Falls.** Eidenbenz, Affentranger and Payot fall in one of their two jumps with probability 0.7 (their other jump is then about 17.5, 13 and 12.5; without the fall they score near 14). Bím falls in both with probability 0.7. Albert falls in the first with probability 0.8 and withdraws ("did not finish", last on the board); if he stands he jumps both, near 13. Everyone else falls with probability 0.02 a jump. A fallen jump is marked as the player's (5.1).
- **Difficulty** moves the field's style: easy −0.45, hard +0.12 on every jump's mark.
- **Czechoslovakia's three** carry the game's `CZE` (whose 1924 name is Czechoslovakia, 9.2).
- The invented `ROSTER` of `olympics.js` is not used at Chamonix.

### 6.2 The order and the boards

- **Start order:** drawn by lot when the event begins, the same in both rounds (invented: the sources do not give it). The player is drawn among them, but never among the first four or the last four, so there is always something on the board before and after him.
- **Before each jump:** the board of those who have jumped, the mark to beat for the lead, and the longest standing jump so far.
- **After each jump:** the live board (`live()` in `olympics.js`), with no cut line in the first round and "the top three take the medals" in the second. The columns: first round `m`, mark; second round `1st`, `2nd` (metres), total to three decimals.
- **The target on the picture** during the jump ("to lead") is shown as a mark and as metres at a style of 9.0.
- R is off and there are no second tries, as in the other events. No gate choice (`mods/gate.js` stands aside when the event's rules are 1924).

### 6.3 The cards before the event

In a run of the Games, in this order, each a silent-film card (7.2), Space or a tap to go on, Esc skips all:

1. **The title:** `LES JEUX OLYMPIQUES D'HIVER — CHAMONIX 1924`, and under it the event in the player's language.
2. **The establishing shot** (no card: the picture itself, with the title's ornament in a corner): the wooden jump on the forested mountainside from across the valley, then the in-run from below, the judges' tower and the ropes, the view from the top.
3. **The place and the day:** `Le Tremplin Olympique du Mont · Les Bossons`, `Monday 4 February 1924` (in the player's language), `Clear · −4 °C · still air`.
4. **The records:** `Olympic record: none (the first Games)` and `World record: 65.0 m · Nels Nelsen, 1921`.
5. **The player:** his nation's flag of 1924 and name, "28 starters, two jumps each".

An event jumped alone shows card 3 and 4 only.

### 6.4 The Olympic record

- The longest standing jump of the event so far is kept and shown on the board before each jump as "Longest jump".
- **A standing jump by the player of 50.0 m or more, that is also the longest so far, is the Olympic record:** a card `RECORD OLYMPIQUE` with the length, a brass flourish and a louder crowd, shown over the outrun before the scorecard. Once per event (a second, longer one in the next round shows it again).
- A computer jumper who reaches 50.0 m standing gets "Olympic record" beside his row on the live board.
- On the hill, lengths are marked as in 1924: small fir twigs stuck in the snow along both edges every 5 m, a number board at 40 and at 50, and men with a measuring pole standing at the edge of the landing slope.

## 7. Film, cards and sound

### 7.1 The film look

A module of its own (`mods/olympic-film.js`), so that the jumping game, the opening, the replay and the ceremony all go through it; `alpine.js`'s 1952 sepia look is left as it is.

- **The picture:** the game's canvas in black and white with raised contrast (start: `grayscale(1) contrast(1.25) brightness(1.04)`), highlights a little blown.
- **Over it, under the HUD:** grain that jumps every frame; two or three thin vertical scratches that wander and come and go; dust specks; flicker of brightness of ±4 % at about 18 a second; dark corners; a slight gate weave (the picture shifts by a pixel or two now and then). Rounded corners on the picture's frame, as the posters and a projected film have.
- **Strength:** full in the opening, the jump, the replay and the ceremony. The boards (panels) lie over it and are not filtered.
- **Reading the jump in black and white:** the landing bar, the dial and the take-off marker are drawn in white, black and one grey, with shape and not hue carrying the meaning (the landing bar's good zone is hatched, not green). Check that a jump can be played on a phone in sunlight.
- **Off:** with `prefers-reduced-motion` the flicker, the weave and the moving scratches are off (grain still, black and white stays). A switch "Old film look" in the game's pause menu while a Chamonix jump is on, kept in the browser, turns all of it off: the event is then in colour, with the 1924 cards and boards unchanged.
- The fireworks (8.3) are in black and white too while the look is on: white bursts on a dark sky.

### 7.2 Intertitle cards and period boards

- **A card:** black, a white Art Deco border (a double line with stepped corners and a small fan or sunburst ornament at the top and the bottom), white serif lettering, centred, at most four lines; it holds for the reading time and goes on with Space or a tap; a faint flicker and grain of its own. The first line of a card may be French; the rest is in the player's language (English or Norwegian).
- **Lettering:** a display face for a card's first line and a text serif for the rest, loaded as the game's Barlow is, with Georgia behind them. Start with `Limelight` and `Playfair Display`; the coding session may pick better ones of the period.
- **The boards** (every `panel` of the event: before the jump, the live board, the result) wear the same dress while the event is on, by a class on the game's UI root (`vgp-oly-1924`): black ground, white rule lines, the serif, flags in black and white while the film look is on.
- **The HUD in the jump:** no speed, wind or gate plates, no broadcast captions, no sponsor boards. What stays: the take-off marker, the dial, the landing bar, and the length after landing as a small card (`49,0 m`).
- **The scorecard** after a jump is a card: the length, the three judges' style marks, the jump's mark.
- The director's cinema bars and synth sting are not used for 1924; cuts are hard cuts or a fade through black, and an iris-in opens the first shot.

### 7.3 Sound

All made in the browser with Web Audio, as the game's other mod sounds are; no sound files. While a Chamonix event is on, the game's own crowd, wind and music are turned down to nothing if the bundle lets a mod reach them, and what the game cannot be made to stop is noted in the History.

| Sound | When |
| --- | --- |
| Alpine wind: thin, high, steady | all through, louder at the top of the in-run and in the air |
| Wooden skis on hand-packed snow: a dry chatter that rises with speed | the in-run and the outrun |
| A brass horn, two notes | "the track is clear": the signal to start (in place of the game's light) |
| A wooden tick | each beat of the windmill |
| Cloth and wind | the flight |
| The landing: a thump and a long scrape | touchdown |
| A crowd without loudspeakers: muffled clapping and a few shouts, mittens on | a standing landing; louder for a long jump; a gasp at a fall |
| A brass flourish | the Olympic record, the gold |
| The band: brass and a drum | the ceremony (8.2) |
| Fireworks: distant thumps and crackle, with the echo of a valley | the finale (8.3) |

No starter's pistol in the jumping (the brief's pistol with white smoke belongs to the skating, should that come).

## 8. The venue

### 8.1 Le Mont, dressed

`olympic-venue.js` and `olympic-arena.js` dress the hill for `cham24`:

- **The jump:** a wooden in-run laid on the mountainside (plank sides, a timber trestle only under the table), the take-off table of packed snow on timber.
- **The mountainside:** steep, with tall dark spruce and pine close on both sides of the in-run and the landing slope (the hill is a cut through the forest), snow on the branches.
- **The judges' tower:** timber, three floors, open at the front, beside the landing slope at about 45 m, three judges in coats and hats.
- **The ropes:** hemp ropes on stakes along both edges of the landing slope and round the outrun, the crowd standing in the snow behind them (coats, hats, scarves; skis and poles stuck in the snow among them, as on Alo's poster), thicker at the outrun. No stands.
- **Flags:** the nations' flags of 1924 on wooden poles round the outrun, in bunches as on the poster; a French tricolour on the judges' tower. No rings on boards, no cauldron, no flame.
- **The valley and the range:** behind and above everything, the Mont Blanc massif: granite needles (the Aiguilles), the dome of Mont Blanc, the Bossons glacier coming down towards the hill. The village roofs and a church spire in the valley.
- **Light:** a clear winter afternoon, a low sun, long blue shadows (which read as strong greys in the film).

### 8.2 The medal ceremony

After a medal in a run of the Games. A set of its own, not the hill: **the snow-covered infield of the Stade Olympique de Chamonix**, the jumping world hidden meanwhile (as the alpine events hide it) and given back after.

- **The set:** flat snow; low wooden barriers with the crowd standing behind them in the snow; the range towering behind the town; a wooden table with a French tricolour cloth over it, three small cases on it; beside it a tall wooden flagpole with rope halyards and a cleat; a French military band of about twelve (horizon-blue greatcoats, kepis; cornets, horns, a tuba, a drum) drawn up at one side.
- **The three** stand side by side in the snow before the table, the winner in the middle, all at one height.
- **Coubertin** (`presenter: 'coubertin'`: a small elderly man, white moustache, dark overcoat, a bowler hat in his left hand) steps forward from behind the table, takes a case from the table for each in turn, the third first and the winner last, hands him his medal and shakes his hand. The medal is not hung round the neck: it is a heavy cast bronze medal without a ribbon, handed over in the hand. (All three got a medal of the same design in gilt silver, silver or bronze; the picture shows one case each.)
- **His words** are a card, not a caption (invented):
  - Gold: « Mes félicitations, monsieur. » / "You flew as the eagle on our poster, and landed as a gentleman." / "Chamonix will remember this day."
  - Silver, bronze, when the player is not the winner: « Mes félicitations, monsieur. » / "The important thing in these Games is not to win, but to have taken part." (the one line the user may want changed: it is his best-known saying, from 1908)
- **The flag:** an official at the pole hoists the winner's flag hand over hand, the cloth rising in steps with his pulls, while the band plays the winner's anthem; the others take off their caps.
- **The anthem:** a short brass-band setting (the opening phrase, 10 to 15 s, two voices and a drum) for the nine nations of the field: Norway, Sweden, Finland, the United States, Switzerland, France, Italy (the Marcia Reale of the kingdom), Czechoslovakia, Poland. For a winner of any other nation the band plays a ceremonial fanfare. All of these are old enough to be free to use; the coding session writes them as note lists and says in the History which it is not sure of.
- **The shots** (through `olympic-director.js`'s `cut`, without its bars): the set wide with the range, the three in a row, Coubertin followed to the table, the handshake close, the flag from below against the peaks, the band, a wide shot to end.
- The existing `ceremonyFor` in `olympics.js` chooses the 1924 scene by the Games; the kings' and the President's scenes are untouched.

### 8.3 The finale

The jumping is the last (and for now the only) event of Chamonix, so in a run the ceremony is followed by the Games' closing: **evening over the valley, fireworks bursting over the Mont Blanc range**, seen from the stadium, the crowd as shapes against the snow, the band's last chord, then a card: `FIN DES JEUX — Chamonix, 5 février 1924` and "The first Winter Games are over." No flame goes out. The existing fireworks of `grandClosing` in `olympic-venue.js` are the starting point.

If more Chamonix events are added later, the finale moves to the last of them by itself (`close` in `finish`).

## 9. Into the Games

### 9.1 `olympics.js`

- A new first entry in `GAMES`:

```js
{ id: 'cham24', era: 1924, city: 'Chamonix', hill: { en: 'Le Tremplin Olympique du Mont', nb: 'Le Tremplin Olympique du Mont' },
  events: [{ id: 'cham24-k71', kind: 'ind', sport: 'jump', hill: 'mont', K: 71.5, rules: 1924, name: { en: 'Ski jumping · K-71.5', nb: 'Skihopp · K-71,5' } }] }
```

- **`GAMES[1]` is used in three places to mean Lillehammer** (`finish`: the sweep and the Ukraine scene). With Chamonix first that index is Oslo: find the Games by `id` instead.
- The individual event's code (`STAGES`, `stageBefore`, `stageAfter`, `finishIndividual`, `simulate`, `showTarget`, `provisionalPlace`) assumes a qualification and two cut rounds of invented jumpers. For `rules: 1924` it is two rounds of the same 28 with the marks of section 5; the cleanest way is a small driver of its own in a new file, as `alpine-event.js` is for the alpine events, using `vgp.olympics.kit` (`panel`, `table`, `live`, `finish`).
- Texts that name the Games: `grand` ("Oslo 1952 and Lillehammer 1994: k events, k golds"), the menu's season and editions lines, `ROMAN` in `menu.js` (`1924: 'I'`), the practice page's list of editions, anything that reads `era === 1952` to mean "the old one" (`vgp.nations.name` and `flag`, `g.era < 1960` for tenths is fine as it is).
- **Saved runs:** a run saved before this goes back to Chamonix for its next event, then on from where it was. The old array form of a run (`OLD` in `olympics.js`) is read as before. `saved.grand` and the `all-golds` achievement: players who have them keep them; winning them anew needs Chamonix's gold too.
- **Achievements,** in `game.json` and where the others are declared: `chamonix-gold` ("First of the Winter Champions": gold at Chamonix 1924) and `record-olympique` ("Record olympique": a standing jump of 50 m or more at Chamonix). The existing `darlig-vaer` (a win in heavy wind) cannot be earned here: the air is still. `perfectionist` (a judge's 20) is not awarded from 1924's marks.
- `?oly=cham24` (or what fits the existing test switches) goes straight to the event, for testing.

### 9.2 Nations, names and flags of 1924

`vgp.nations.name(code, era)` and `flag(code, era, width)` take 1924 as a third era. The painters get the era instead of the `old` yes-or-no.

| Code | 1924 name | 1924 flag |
| --- | --- | --- |
| NOR, FIN, SWE, SUI, FRA, POL, AUT, JPN, EST, BUL | as today | as today (Estonia was independent, with today's flag) |
| USA | United States | 48 stars (as the game's 1952) |
| CAN | Canada | the Red Ensign of 1921 (as the game's 1952, if its shield is the same; else the 1921 shield) |
| ITA | Italy | the tricolour with the crowned Savoy shield |
| GER | Germany | black, red, gold. (Germany was not invited in 1924; a player may jump for it as a guest, as for any nation.) |
| CZE, SVK | Czechoslovakia (as the 1952 names: "Czechia (Czechoslovakia)") | Czechoslovakia's flag |
| SLO | Slovenia (Kingdom of Serbs, Croats and Slovenes) | blue, white, red in bands |
| CHN | China | the five-coloured flag of the Republic (red, yellow, blue, white, black) |
| UKR, KAZ | as today | as today (the user's decision, section 12, point 6) |
| RUS | barred, as now; the statement is unchanged | |
| GRE | field-only, as now; not in any 1924 field | |

### 9.3 The menu

- The Olympic page of `menu.js` gets a third edition, first in the row: `era1924`, "I Olympic Winter Games", its art from the two posters' manner (an orange frame, a cream band of lettering, a jumper's silhouette over white peaks, painted on a canvas; not a copy of either poster).
- The practice page lists the event under Chamonix 1924; its best result is the best final mark.
- The home card that starts or continues the Games shows 1924's flag and name when the next event is Chamonix's.

## 10. Models

**Built.** Two new files, written by the build (`vikersund-gp/models/build.py`, `--only jumper-1924` and `--only chamonix-1924`) under the rules of the README's "The models" and "The alpine models" (frame, zones, colour in the corners, a budget printed for every part, the same bytes on a second build). Metres; +x forward, +y up, +z to the right of whoever faces +x. `jumper-1924.vgm` is 8,912 triangles and 132 kB, `chamonix-1924.vgm` 5,352 triangles and 200 kB; every part is inside its budget, both files come out the same bytes twice, and the nine older files are untouched by the two new scripts.

The check pictures (`--render <folder>`) are `j24-*.png` and `c24-*.png`: every part from two sides, the jumper in the five poses with sixteen close-ups of the joints in each, the ski from the side, above and below, the binding; Coubertin in three poses (hat on and walking, handing over a case, standing with the hat in his hand), the band with its instruments, the official at the pole, the hill's set (tower with judges, crowd behind the rope, trees, trestle), the range in its baked colours from the front, and the whole ceremony set up with three 1924 jumpers before the table.

### 10.1 `chamonix-1924.vgm` (`chamonix_1924.py`)

People face +x and have their origin between the feet on the snow. Things that run along something (barrier, plank wall, trestle) run along x. Parts that stand in the snow go 0.1 to 0.5 m under y 0, so they can stand on a slope.

| Part | What | Size, origin, direction | Zones | Triangles / budget |
| --- | --- | --- | --- | --- |
| `judgeTower24` | the timber judges' tower: four corner posts, three floors with a rail each, boarded on three sides, a pitched roof with snow, a ladder, a staff on the ridge | 3 × 3 m (3.9 × 4.1 with the eaves and the ladder), floors at 0.4, 2.8 and 5.2, eaves 7.2, ridge 8.0, staff to 9.6; origin the middle of its foot; the open front is +x, the ladder leans on the +z side, the ridge runs along z | solid | 183 / 260 |
| `judge24` | a judge: long coat, a brimmed hat, a notebook and pencil held before him | 1.75 m; origin between the feet | coat paint, hat second, rest solid | 106 / 110 |
| `ropeStake24` | a square wooden stake | 1.2 m above the snow, 0.3 under it; the rope goes at 1.1 | solid | 10 / 12 |
| `barrier24` | two rails on two posts | 3.0 m along x, rails at 0.5 and 0.9, posts to 1.0; origin the middle of its foot; the rails are on the +z side | solid | 36 / 40 |
| `spectator24a`, `aUp` | a man in a long coat and a flat cap | 1.68 m (1.96 with the arms up) | coat paint, cap second, rest solid | 104, 116 / 120 |
| `spectator24b`, `bUp` | a woman in a long coat with a fur collar and a cloche hat; `Up` waves one arm | 1.64 m | as above | 112, 118 / 120 |
| `spectator24c`, `cUp` | a man in a sweater and beret, a pair of skis held upright in his right hand; `Up` raises the left arm | 1.74 m, the skis to 2.22 | sweater paint, beret second, rest solid | 114, 120 / 120 |
| `spectator24d`, `dUp` | a child in a coat and a knitted cap with a bobble | 1.31 m | as above | 100, 112 / 120 |
| `skisInSnow24` | a pair of skis and two poles stuck upright | 2.3 m; origin at the foot of the pair | solid | 24 / 30 |
| `flagPole24` | a wooden pole, a ball on top | 6.0 m, the ball to 6.11; the cloth's top corner goes at y 5.9 | solid | 18 / 20 |
| `flagCloth24` | its cloth, flat, 4 × 3 squares | 1.5 × 1.0 m; as `flagCloth52`: the origin is the top corner at the pole, it hangs down (−y) and flies to +z; uv: u how far from the pole, v 1 at the top; one-sided like `flagCloth52` (it faces +x: draw it double-sided) | paint | 24 / 24 |
| `ceremonyPole24` | the ceremonial flagpole: a tapered square mast, a truck and a gilt point, the halyard down both sides, a cleat with the rope made fast, a foot of two wooden steps | 9.0 m (9.06 with the point); the halyard runs at x 0.05, z ±0.06 from y 8.82 down; the cleat is on the +x side at 1.2; the foot is 0.9 m square and 0.36 high; origin the middle of its foot. The official stands on the +x side, facing −x | solid | 89 / 90 |
| `ceremonyTable24` | the wooden table, turned legs | 0.8 deep (x) × 1.8 long (z), 0.78 high; origin the middle of its foot; the front, where the jumpers stand, is +x | solid | 60 / 60 |
| `tableCloth24` | the cloth over it: it lies 6 mm over the top and hangs in folds to 0.20 above the snow at the front, to 0.50 at the back and to 0.46 at the two ends | in the table's frame (put it where the table is); uv over the whole cloth: u along the table from 0 at +z to 1 at −z (blue, white, red read left to right for whoever stands before the table), v 0 at the front hem to 1 at the back hem | paint, white corners | 72 / 80 |
| `medalCase24` | a small flat case, open, the lid standing up at the back, a medal on a pale lining | 9 × 9 cm, 1.4 cm thick, the lid to 10 cm; origin under the middle of the case; the lid's hinge is at −x, so the medal shows to +x | solid | 22 / 24 |
| `coubertin24` | Pierre de Coubertin's body and head: 1.62 m, white hair round a bald crown, a full white moustache, spectacles, a dark double-breasted overcoat to the knee with a velvet collar and the rosette in the lapel, a wing collar and tie. Bare-headed; without arms below the shoulder balls or legs below the coat | origin between the feet; he faces +x; the coat's hem is at 0.40 | solid: he is always himself | 355 / 380 |
| `coubertinArm24` | his upper arm, a ball at each end | 0.27 m; origin the shoulder, pointing −y; the same part for both arms (mirror z for the left) | solid | 60 / 60 |
| `coubertinForearm24` | his forearm, cuff and bare hand, the fingers a little curled, the thumb to −z | 0.215 m to the wrist, the hand to 0.31; origin the elbow, pointing −y; the grip (where a case or another hand is held) is at (0.012, −0.27, 0); mirror z for the left | solid | 93 / 100 |
| `coubertinLeg24` | a trouser leg and shoe, straight | 0.80 m; origin the hip (under the coat), pointing −y, the toe to +x; the same part for both | solid | 54 / 60 |
| `coubertinHat24` | his bowler | 28 × 24 cm, 14 high; origin the middle of the opening, the front to +x | solid | 96 / 100 |
| `official24` | the man at the pole: an overcoat open over a blazer and tie, a flat cap, light trousers; no arms | 1.72 m; origin between the feet | solid | 193 / 210 |
| `officialArm24` | one of his arms, bent a little at the elbow, a gloved fist | origin the shoulder; hanging, the fist is at (0.235, −0.585, 0), so turning the arm about z at the shoulder raises the fist along the halyard; mirror z for the left | solid | 46 / 50 |
| `bandsman24` | a French military bandsman: greatcoat with a belt, kepi, both arms raised to the instrument | 1.71 m; origin between the feet | coat and the kepi's band paint (horizon blue by the tint), the kepi's top a solid red, rest solid | 140 / 150 |
| `cornet24` | a cornet: mouthpiece, lead pipe, valve block, the loop, a bell | 0.44 m; origin the mouthpiece, pointing +x; put it at the bandsman's mouth | solid (brass) | 60 / 60 |
| `horn24` | a horn: a round coil held before the chest, its wide bell down and back at the player's right | 0.35 long, 0.5 high; origin the mouthpiece | solid | 89 / 90 |
| `tuba24` | a small tuba (a saxhorn basse): the body held before the chest, the bell up | 1.1 m high; origin the mouthpiece | solid | 85 / 90 |
| `drum24` | a side drum on a white strap, two sticks | 0.36 across; origin the back of the neck, where the strap hangs | solid | 64 / 70 |
| `pine24a` | a mountain spruce: five tiers of dark boughs, snow on each | 14 m, 5.4 across; origin the middle of its foot | solid | 81 / 90 |
| `pine24b` | a sparser pine: a long bare trunk, a broken crown of six pads of needles with snow on them, two bare limbs | 18 m, 7 across | solid | 88 / 90 |
| `trestle24` | a section of the timber trestle: three bents of two posts with cap beams, cross braces on both sides, a plank deck | 4 m along x, 3 m wide, 3 m high, posts 0.4 under the snow; origin the middle of its foot | solid | 108 / 120 |
| `plankWall24` | a section of the in-run's plank side wall: two boards on a post | 4 m along x, to 0.66 high; origin the middle of its foot; the boards are on the −z side of the post | solid | 16 / 16 |
| `lengthBoard24` | a pale board on a square stake | the board 0.54 × 0.39 m about y 1.2, the stake to 1.4; origin the foot of the stake; the board faces +x and −x | solid | 22 / 26 |
| `lengthFace24` | the board's face on both sides, each reading the right way round | 0.5 × 0.35 m at y 1.2, 0.5 mm off the board; in the board's frame; uv over the face, u from the reader's left | paint | 4 / 4 |
| `measurer24` | a man in a coat and flat cap, a 3 m measuring pole held upright in his right hand | 1.75 m, the pole to 3.0 | coat paint, rest solid | 129 / 130 |
| `massif24` | the Mont Blanc range from the valley floor: from the left the Chamonix needles (Charmoz, Grépon, Blaitière, Plan) rising to the Aiguille du Midi, the Col du Midi, Mont Blanc du Tacul and Mont Maudit as steps up to the dome of Mont Blanc, the Dôme du Goûter before it, the Aiguille du Goûter and the Aiguille de Bionnassay falling away on the right; the Bossons glacier as a broken tongue with seracs down through the forest, the Taconnaz beside it; dark forest to the tree line, granite on the needles with snow in the couloirs. One sheet of triangles with the colours and the light (low, from the right) in the corners; it has no back | 1,000 wide (x), 330 high, 150 deep; origin the middle of its foot line, the front is +z (it leans back to z −150 at the skyline); both ends fall away to the valley over the last 60 units. To be scaled by the game and drawn unlit, or lit flat | solid | 1,746 / 1,800 |
| `village24` | valley houses under snow (a front, two sides and a roof each) and the church of Saint-Michel with its bulb spire | 284 wide inside a 300 strip, the houses 6 to 11 high, the spire 40; origin the middle of its foot, the front is +z, the church at x −45; no backs | solid | 283 / 300 |

`meta.cham24` (the numbers above, for the code to read instead of repeating them):

- `tower`: `half` 1.5, `floors` [0.4, 2.8, 5.2], `rail` 1.0 (above each floor), `eave`, `ridge`, `flag` (the top of the staff), `judges` (three [x, z] places on a floor, at the front rail);
- `stake`: `height`, `rope`; `barrier`: `length`, `height`; `flag`: `pole`, `top` (where the cloth's corner goes), `cloth` [1.5, 1.0];
- `pole`: `height` 9.0, `top` 8.82 (the highest the flag's upper corner goes), `halyard` (the top of its two runs), `cleat`, `hands` [1.25, 1.95] (the heights the official's fists move between), `foot` 0.36 (the height of the steps: the official stands on the snow beside them);
- `table`: `size` [0.8, 1.8, 0.78], `top` 0.786 (the cloth's upper side, where a case lies), `cases` (three places, 0.5 m apart along z, 0.12 before the middle), `hem` [front, back, ends] above the snow;
- `coubertin`: `height`, `hips` (right, left), `leg` 0.80, `hem` 0.40, `shoulder` (the right; mirror z), `upperArm` 0.27, `forearm` 0.215, `grip` (in the forearm's frame), `leftHand` (where the left hand is with the arm hanging), `hatInHand` (`at` and `turn`, degrees about z: where the hat's origin goes when he holds it at his side), `hatOnHead`;
- `official`: `shoulders`, `hand` (the fist in the arm's frame), `height`;
- `band`: `mouth` [0.118, 1.5, 0], `neck` [0, 1.44, 0], `instruments` (which of the two each instrument hangs from);
- `lengthBoard.face` [0.5, 0.35, 1.2]; `pines` (heights); `trestle`; `plankWall`;
- `massif`: `size`, `foot` 0, `front` '+z', `treeLine` (about 100), `summits` ([x, height] of the Aiguille du Midi, Mont Blanc and the Dôme du Goûter), `bossons` ([x, height] of the glacier's snout); `village`: `size`, `front`, `church`.

**What differs from the plan's table, and why.**

- **Coubertin is seven pieces of five parts**, as the plan asked, with the budget of 700 split 380 / 60 / 100 / 60 / 100 (body, upper arm, forearm, leg, hat). One arm, one forearm and one leg, mirrored for the left, as the jumper's limbs are. The body carries a ball at each shoulder and the limbs a ball at each end, so the joints stay closed when he reaches out.
- **`officialArm24` is one part** (46), mirrored; the official's 260 is 210 + 50. The arm is in one piece with a fixed bend: hauling is a turn at the shoulder, and a second joint was not worth its triangles at the distance he is seen from.
- **`lengthFace24` has its own budget** (4) and the board 26, the plan's 30 between them. The face is two-sided so the number reads from both sides of the slope.
- **The drum's budget is 70** (the plan allows 40 to 90 an instrument); cornet 60, horn and tuba 90.
- **The bandsman's kepi is paint with the coat** (its band; the top is a solid red), so the tint that makes the coat horizon blue makes the kepi blue too.
- **The massif's front is +z and it leans back**: 150 deep is real depth, so a camera that moves sees the needles stand before the snow behind. The plan says "looking south-east"; from Chamonix the range is seen to the south and south-west, which is what was modelled (needles left, Mont Blanc right of the middle).
- **`flagCloth24` is one-sided**, as `flagCloth52` is. `massif24` and `village24` have no backs.
- **The crowd's shades are light** in the paint and second zones, so the tint is the colour; in the check pictures paint shows red and second blue.

### 10.2 `jumper-1924.vgm` (`jumper_1924.py`)

The 1924 jumper, **on the same rig, with the same part names and the same rules as `jumper.vgm` and `skis.vgm`** (README, "The models": each part in its part group's frame, limbs and boot once for the right side, a ball at every joint, zones `paint` / `solid` / `second`, no uv: the pictures are wrapped on by `jumper-kit.js`), so `jumper-models.js` can swap them in for the event and back. All ten parts are in the one file, the ski with them.

| Part | 1924 | Frame, as the modern part | Zones | Triangles / budget (modern) |
| --- | --- | --- | --- | --- |
| `head` | the modern face (`body.build_face`), bare, under a knitted cap pulled over the ears: a soft crown, a turned-up brim 4.2 cm high | the head's joint; the crown at y 0.21 | cap and brim paint (the game's `cap1924`), face second | 2,172 / 3,355 (2,684) |
| `lens` | none: a 4 mm sliver inside the skull, so the part exists and nothing shows; `meta.jumper1924.lens` is `'hidden'` | | solid | 4 / 100 (80) |
| `chest` | a thick sweater, a little loose, a ribbed hem and a roll collar up the neck | the chest joint; the hem hangs to y −0.19 over the waist | paint | 1,248 / 1,260 (1,008) |
| `hips` | the top of the breeches, up to y 0.27 under the sweater | the pelvis | paint | 816 / 960 (768) |
| `thigh` | breeches, full at the thigh and gathered into a band on the knee ball | hip to knee, 0.43 | paint | 608 / 760 (608) |
| `shin` | a long knitted stocking from the knee ball, a thick sock turned down over the boot's top (y −0.392 to −0.332) | knee to ankle, 0.42 | stocking paint, sock roll solid | 640 / 760 (608) |
| `upperArm` | a sweater sleeve | shoulder to elbow, 0.30 | paint | 448 / 560 (448) |
| `foreArm` | a sleeve, a wool mitten with a thumb and a gauntlet over the cuff from y −0.195 | elbow to wrist, 0.27, the mitten to 0.44 | sleeve paint, mitten and gauntlet solid | 896 / 1,670 (1,336) |
| `boot` | a low leather lace-up boot: a square toe, five laces, a welted sole that stands out all round | the ski's frame, the ankle at (0, 0.13, 0); the sole stands at y 0.0428 on the toe iron's plate | solid | 1,140 / 1,540 (1,232) |
| `ski` | a wooden ski, 2.40 m and 9 cm wide: tail at x −1.0, tip at +1.4 (+1.42 with the point), the shovel the last 0.52 m rising 0.21, a ridge along the top, three grooves under it at z 0 and ±0.024, a small point on the tip. The Huitfeldt binding: a toe iron through the ski with two ears, a heel plate, a leather toe strap, a heel strap round the boot's heel with a buckle | the ski's frame, the boot at the origin; the same part for both feet, not mirrored | wood paint (the game's `wood1924`), irons, straps and grooves solid | 940 / 1,395 (1,116) |

8,912 triangles against the modern jumper and ski's 9,888; no part is more than a quarter over the one it replaces (the budgets are the modern counts × 1.25), and only the chest, the hips and the shin are over it at all.

`meta.jumper1924`: `lens` 'hidden'; `ski` [−1.0, 1.4] (tail and tip: the game's own ski is −1.0 to +1.5, so the 1924 tip is 10 cm shorter); `skiWidth` 0.09; `sole` 0.0428; `grooves`; `mittenCuff` −0.195 and `sock` [−0.392, −0.332] (heights in the forearm's and the shin's frames, for the painters' cuff lines); `hem` −0.15 (in the hips' frame, where the sweater's hem lies); `capBrim` 0.042; `poses`: the five check poses as the numbers the rig takes (pelvis x and y, pelvis, chest and head pitch in degrees, each ski's x, the feet's half distance, each arm's swing, spread and elbow bend).

The five poses, all with every joint closed in the sixteen close-ups (hips and waist from four sides, shoulders, neck, knees, ankles, elbows): **standing**; **the upright flight, arms up** (pelvis 10° forward of upright over skis lying flat, chest 8° more, arms swung up 168°); **the same, arms down** (arms 28° behind the body); **the 1920s crouch** (hips back and low, pelvis 27°, chest 18° more, mittens at the knees); **the telemark** (skis 0.60 apart fore and aft, arms out to the sides).

**What differs from the plan, and why.**

- **The lens is a hidden sliver**, not an empty part: a part with no triangles would be a special case for the loader.
- **Leather, wool mittens, the gauntlet and the sock roll are `solid`**, so they keep their own colours under any nation's tint; the cap is `paint` so `cap1924` decides its colour (white for most).
- **The breeches end on the knee ball**, so the whole shin is stocking and the thigh carries the gather: nothing has to line up across the knee when it bends.
- **The ski's tip is at +1.4**, not the modern +1.5, with the binding where the modern one is, so the 2.40 m of the plan puts the boot a little behind the middle as on a jumping ski of the time. The part of the ski the game keeps stiff (0.24 either side of x 0.07) holds the whole binding.
- **Budget**: the plan says "about 15,000 triangles in all"; the modern jumper and ski are 9,888, and the rule that binds is the quarter over each part.

The stand-ins: without this file the game's own shapes are used with the 1924 painted styles (4.5), so the stand-in is the modern jumper in 1924 colours.

**Not checked by the modelling session:** nothing was tried in the running game. The painters `knit1924`, `wood1924` and `cap1924` on these shapes, the massif at the game's scale and under its fog and film look, and the ceremony's reach (Coubertin's grip meeting a jumper's mitten) are for the coding session to look at.

## 11. Who does what

Both sessions work in the same checkout (the working tree holds uncommitted work on the 1952 downhill that a worktree would not have) and never edit the same file. **Neither commits.**

| Coding session | Modelling session |
| --- | --- |
| `public/games/vikersund-gp/mods/`: `olympics.js`, `olympic-flags.js`, `olympic-hills.js`, `olympic-venue.js`, `olympic-arena.js`, `olympic-director.js`, `menu.js`, `gate.js`, `landing.js` and `record-replay.js` where 1924 needs them to stand aside, `jumper-kit.js`, `jumper-models.js`, `achievements.js`, `mods.css`, `theme.css`, and new files (`olympic-film.js`, a 1924 event driver, a windmill file) | `vikersund-gp/models/chamonix_1924.py` and `jumper_1924.py` (new), `build.py` (two new `--only` names), `vgpm.py` only if a helper is missing |
| `public/games/vikersund-gp/index.html` (new scripts, the fonts), `game.json` (achievements), the bundle `assets/index-*.js` only for the one hook of 4.4 | `public/games/vikersund-gp/assets/models/chamonix-1924.vgm`, `jumper-1924.vgm` (new) |
| `vikersund-gp/README.md`: the first line, the mods table, the list of hooks | `vikersund-gp/README.md`: rows in "The models" |
| This file: sections 2 to 9 and the History | This file: section 10 and the History |

### Coding milestones

| | What | Done when |
| --- | --- | --- |
| **C1** | The hill and the flight, no dress: profile `mont`, the 1924 physics, the windmill (beats, dial, disturbance, pose), the 1924 marks on the scorecard, reached by a test switch. | Jumps land in the windows of section 3, the marks in those of 5.2; the modern hills and an ordinary jump are as before. |
| **C2** | The event: the real field, two rounds, the boards, the Olympic record, `cham24` first in the Games and in practice, the flags and names of 1924, the menu, saved runs, the achievements, English and Norwegian. | Chamonix plays from the Olympic menu to the final board, alone and as the first event of a run that then goes on to Oslo; a run saved before this still works. |
| **C3** | Film, cards, sound: `olympic-film.js`, the intertitle cards and period boards, the 1924 HUD, the opening, all the sounds of 7.3, the pause switch. | A still from the jump could be a frame of a 1924 newsreel; nothing modern is on the picture; with the look off the event is playable in colour. |
| **C4** | The venue, the ceremony, the finale: Le Mont dressed, the stadium set, Coubertin, the flag and the band with the anthems, the fireworks; stand-ins first, the modelled parts when the files are there, `?models=0` checked. | A gold in a run plays the ceremony and the fireworks to the "28 years later" card. |
| **C5** | Tuning, touch at 390 × 844, reduced motion, the README, this file's History. | The finish line below. |

### Modelling milestones

| | What | Done when |
| --- | --- | --- |
| **M1** | `jumper-1924.vgm`: every part, the five check poses | written, pictures looked at, joints closed, inside budget, same bytes twice |
| **M2** | The ceremony's parts: `coubertin24` and his parts, `official24`, `bandsman24` and the instruments, `ceremonyPole24`, `ceremonyTable24`, `tableCloth24`, `medalCase24`, `barrier24` | as above, and a check picture of the whole ceremony set up |
| **M3** | The hill's parts: `judgeTower24`, `judge24`, the crowd, `ropeStake24`, `skisInSnow24`, the flag pole and cloth, `pine24a`/`b`, `trestle24`, `plankWall24`, `lengthBoard24`, `measurer24` | as above |
| **M4** | `massif24`, `village24`; section 10 completed with origins, directions and `meta`; the README rows | the range is recognisable beside a photograph of Mont Blanc from Chamonix |

### The finish line

Chamonix 1924 can be played from the Olympic menu through the cards, two jumps with the windmill, the boards and the final board, on a desktop window with keys and at 390 × 844 with touch, with the modelled parts and with `?models=0`, with the film look on and off, in English and Norwegian, with no errors in the console; a gold in a run plays the ceremony and the fireworks and goes on to Oslo 1952. Oslo, Lillehammer, the alpine events and an ordinary jump play as before; `npm test` passes.

## 12. Decided by the user, and still open

Decided on 2026-12-13:

1. **The nation:** any of the game's nations, as a 28th starter beside the 27 real jumpers.
2. **The flight:** a new rhythm to hold, not looks only.
3. **The film look:** black and white, at full strength, the jump included.
4. **The programme:** first in the run, ski jumping only for now.
5. From the brief: real names; the ceremony right after the event with Coubertin; no opening ceremony and no podium; fireworks after Chamonix's last event; K-71.5; the record alert at 50.0 m.

Decided by the planner, for the user to overrule: the 20-point mark as length (metres / 5) plus style (0 to 10); the beat on W or ↑; a start order drawn by lot; anthems for the nine nations of the field and a fanfare for the rest; Coubertin's words; 1924 kit on the jumper whatever the locker says; no pistol in the jumping.

6. **Ukraine and Kazakhstan in 1924: today's flags and names** (the user, 2026-12-13). Not the Soviet republics' flags and names that the game's 1952 has, and not the flags of the Ukrainian People's Republic or the Alash Autonomy. Nothing is open.

## History

| Date | Change |
| --- | --- |
| 2026-12-13 | First plan, from the user's brief, the two posters and the Wikipedia articles on the Games and the event. Nothing built. |
| 2026-12-13 | Section 10 built by the modelling session: `jumper-1924.vgm` (8,912 triangles) and `chamonix-1924.vgm` (5,352), every part inside its budget, the same bytes on a second build, the older models untouched. The section now gives each part's origin, direction, size, zones and count, the contents of `meta.cham24` and `meta.jumper1924`, and what differs from the first table (Coubertin's and the official's limbs as mirrored parts, a two-sided `lengthFace24`, the hidden lens, the range's front and depth). Nothing tried in the game yet. |
| 2026-12-13 | Sections 2 to 9 built by the coding session (C1 to C5): the hill `mont`, the windmill, the event, the film look and cards, the sounds, Le Mont dressed, the ceremony and the fireworks. Measured on normal with a scripted hand: 66.6 km/h off the table (window 60 to 68); dead-on beats 52.5 m (51 to 53); beats within 35 ms 48.5 m, final mark about 19.2 (18.9 to 19.6); loose beats 46 m, about 17.6 (17.5 to 18.5); one beat missed a jump about 16.8 (15.5 to 17); a late take-off with every beat missed 36.5 to 40 m (34 to 40). Thams finishes about 18.9 to 19.0. |
| 2026-12-13 | **Built differently, and why.** (1) The profile was tuned inside 3's windows (table to K 71.5, HS 78) and the body set to lift ×0.5, drag area 0.55, snow μ 0.12. (2) The air time is about 4.5 s, not 2.4 to 3.0: the game draws the hill at scale 3 and flies in its units, so a jump has four or five beats, not three; a missed beat counts −2 against a steady one's 0.75 to 1 (by how close to the mark it fell), so one miss costs what one of three would. (3) A steady beat carries a little (speed turned upwards, most when dead on) so timing, not only holding on, decides the length. (4) The upright flight lands at 5.5 to 6.5 m/s, past the game's modern telemark limit of 6: for 1924 the limit is 7.2 (a fall stays at 7.5) and the judges call a telemark hard past 6.6. (5) The medal ceremony is set at the stadium with the hill's world hidden, and Coubertin's words come as an intertitle card, as a 1924 film would show them. (6) Coubertin, the official and the band are jointed or placed from `chamonix-1924.vgm` when it is there; the medallists stay box figures in knitted caps (the caps found by height so they can come off), and a modelled bandsman sways as a whole without moving his arms. (7) The live board shows over the menu between jumps, as in the other events. (8) Anthems from memory and uncertain: Norway, Sweden, Finland, Italy, Czechoslovakia, Poland; France, the United States and Switzerland are confident. (9) The opening's far shot of the valley is dim under the film look. (10) Ukraine and Kazakhstan keep their flags and names of today, as the user decided (section 12, point 6). |
| 2026-12-13 | Checked in the running game (EN and NB, film on and off, with the model files and with `?models=0`, desktop and 390 × 844 with touch, no console errors): the single event and a run from the opening through two jumps, the boards, the ceremony and the fireworks to Oslo 1952; Oslo, Lillehammer and an ordinary jump as before; `npm test` passes. A gold in a run (two jumps of 50.5 m, 19.967) played the ceremony with the modelled Coubertin, official and band, the fireworks and the FIN DES JEUX card, saved `chamonix-gold`, and left the menu at Oslo 1952 with the physics as they were. Not checked: real fingers on a phone, and the sounds by ear. |
| 2026-12-13 | Two flaws at the start gate, seen by the planning session, fixed. **The start light** is gone for 1924: the game's lamp plate in the HUD, the two lamps beside the gate and the camera drone over the course are hidden. The horn's two notes give the signal, and since the player needs something to see as well, a small white-on-black card in the period's lettering stands top centre: "Wait for the horn" ("Vent på hornet") while the track is not clear, then "Piste libre !" as the horn blows, gone after about two and a half seconds. **The range** (`massif24`) was a small dark block floating over the horizon: it was scaled 4.5 at 7 km, so it was only 1.5 km high and 4.5 km wide. Now there is one copy in front of the hill and one behind it, each 16 km wide, 3.2 km high and 0.9 km deep. The model is drawn unlit with its own baked light, its front (+z) faces the hill, and it is placed 7 km out. It cannot go further: the sky's dome, 8.8 km round the camera, hides whatever stands behind it. It is wider than the model's own shape (×16 across against ×10 up) so that it fills the horizon. From the top of the in-run it runs across the whole top of the picture, needles on the left and the dome on the right, its forested foot below the snow. From the outrun it stands over the wooded crest above the in-run. In the stadium set it is 12 km wide and 1.6 km high at 5.2 km. Checked with the film look on and off; the stadium set was only looked at outside a ceremony, and there it reads darker than on the hill. |
| 2026-12-13 | **The range from the gate**, again: from the start gate it was a black band across the top 80 px, its forest and lower granite filling the frame up to the top edge. The cause was the game's own camera: at the gate it looks down the in-run, and the top of the frame is only about 6 degrees above the horizon. The copy in front of the gate is now 11 km wide and 1.7 km high, 7.4 km out, and sunk into the far valley floor until only its upper part shows, between about −3 and 4.6 degrees. The forest and the lower granite are under the snow, and the haze of the far end of the valley hides the line where it meets the ground. The model's colours are unchanged; the film look needed no lightening once the dark foot was out of sight. From the gate (800 × 600) there is now a strip of sky over the summits; the needles stand dark and sharp on the left and the white domes on the right, whole and inside the frame, with no black band. The film look shows them as white snow with grey granite, and in colour they are white and blue-white. The "Wait for the horn" card was moved down to 16 % of the height so it no longer covers the range. The copy behind the hill (seen from the outrun) and the stadium's copy are unchanged. |
