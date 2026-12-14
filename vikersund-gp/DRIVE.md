# Vikersund GP: the drive to Bislett, Oslo 1952

A plan for the opening of the Oslo 1952 Games in Vikersund GP: a driving game. The player is the court's chauffeur and has a minute and a half to get Princess Ragnhild from the Royal Palace to Bislett stadion before the opening ceremony starts, through a snowed-in Oslo with trams, traffic and people in the streets. It follows the pattern of `vikersund-gp/DOWNHILL.md` and `vikersund-gp/SLALOM.md`: numbers first and checked in Node, stand-ins before models, the Games' own pieces reused. Two sessions build from this file: a **coding session** and a **modelling session** (Blender). Section 11 says who owns which files.

Nothing here is built yet. All numbers are start values, to be tuned inside the windows of section 5.3.

## 1. The day, as it was

| | |
| --- | --- |
| Day | Friday 15 February 1952 |
| Place | Bislett stadion, Oslo |
| Who opened the Games | Princess Ragnhild, 21. King Haakon VII and Crown Prince Olav were in London for the funeral of King George VI, held the same day. Sources name her the first woman to open an Olympic Games. |
| The flame | Lit in Morgedal, carried to Oslo on skis; Eigil Nansen lit the bowl at Bislett. The first flame at a Winter Games' opening. |
| The court's car | A black 1939 Buick Roadmaster with the plate A-1, the car of the King's homecoming in 1945, still in the royal fleet. |
| The hour | Not found in the sources read. The game's clocks say 13:00 until someone finds it. |

Sources: olympics.com and olympedia.org on Oslo 1952, snl.no "OL i Oslo 1952", royalcourt.no "From Berliner to Buick". The drive itself is invented: nothing says the Princess was late.

Oslo in February 1952, for the look: about 430,000 people and few private cars (imports were rationed until 1960), so the streets hold taxis, lorries, buses, delivery vans, brewery horses with sledges, blue trams, and people on foot, on skis and on kicksleds. Cars drive on the right. Snow is cleared by hand into banks along the kerbs and strewn with sand at crossings. Apartment blocks of the 1890s in plaster and brick, four and five storeys; functionalist blocks of the 1930s; the town's flags, fir garlands and the five rings across the streets.

## 2. Decisions in short

| Question | Decision |
| --- | --- |
| What it is | A point-to-point sprint against a clock, in the open-road style: a fast heavy car that drives like a modern open-world racer's, a street route with traffic, handbrake slides, near misses. Not a medal event. |
| Id | Event `oslo52-drive`, `kind: 'drive'`. Mods `drive-*.js`. Test with `?drive=1` (`&auto=1` the scripted driver, `&seed=n` the traffic). |
| Start and finish | **At the Palace's main door** (the user, 2026-12-13): the car waits in the carriage porch under the columns, where `meta.driveLandmarks` puts it, and runs out across Slottsplassen past the statue. **Finish at Bislett's middle front entrance**, under the rings and the lettering, the skating's stadium model standing at the end of the upper Pilestredet (4.4, 7.4). |
| The clock | **1:31.5** on normal, counting down; 1:46.5 on easy, 1:24.5 on hard. The scripted driver takes 1:16.6 without traffic and 1:23.8 to 1:25.8 with it. Set from the run with the open-road car (the user, 2026-12-13: "more like a normal racing game"), and 1.5 s longer since the start moved into the Palace's porch (the same margins); with the car of the first plan the user had chosen 1:55 ("Full length, 1:55"). |
| The route | **The user's own line**, drawn on an aerial photograph (`vikersund-gp/drive/route.webp`): Karl Johans gate, Universitetsgata, St. Olavs plass, St. Olavs gate, Pilestredet, Edvard Storms gate, Holbergs plass, Welhavens gate, Parkveien, Pilestredet to Bislett. 2.3 km on the ground, **drawn at two thirds of its length** so the run is a minute and a half: about 1,550 m, nine sections, two shortcuts (section 4). |
| The car | The court's black limousine in looks, after the 1939 Buick Roadmaster, plate A-1; **an open-road racer underneath**: 2,000 kg, about 300 hp, rear drive, on four sprung wheels (section 3). No make's badge on any car. |
| Snow and ice | Packed snow everywhere, with the grip of a wet road (it slides when it is made to: the handbrake, the throttle), loose snow by the banks, sand at some crossings, **ice patches** with a third of the grip, tram rails (section 3.4). |
| People | They jump for it. One who is hit tumbles into the snowbank, gets up and shakes a fist: **+5 s** on the clock. Nobody is hurt, ever. |
| Traffic | Cars, taxis, vans, lorries, a bus, trams, horse sledges, kicksleds. Set off by the car's progress, the same each attempt but for a little chance. The horn clears the way. |
| Too late | The ceremony waited. "Try again" or "Go on": the Games go on either way. |
| Physics | A car model of its own in `drive-physics.js`: a body on four springs and four tyres, a fixed step of 1/120 s, deterministic, no graphics, runs in Node with a check (`vikersund-gp/drive/check.mjs`). |
| New bundle hook | None. The drive hides the jumping world and brings it back, as the alpine events do. |
| Film look | The 1952 film look of `alpine.js`, full in the opening and arrival shots, a quarter in play. |
| Base | `main`, which now has the men's speed skating at Bislett (merged in 2026-12-13): its `skate-*.vgm` are simply there. The drive still uses stand-ins when they are missing (section 7.4). |

## 3. The car

Everything in this section lives in `drive-physics.js`: no graphics, no `Math.random`, a fixed step of 1/120 s, loadable in Node. The feel is the product.

**Changed by the user on 2026-12-13, after the first drive by hand: "It should feel more like a normal racing game", like the driving of a modern open-world game, "with incredible physics engine".** The first plan's car was a 1939 saloon on glare snow (141 hp, a grip of 0.55, 0 to 80 km/h in 10 s, 113 km/h flat out) and asked for a rally driver's hands. This section now describes the car as built after that: the same body and the same kind of model, with far more grip, power and brake, quick steering, a sprung body, and three helps that are the game's hand on the car. What is simulated and what is the game's hand is kept apart below.

### 3.1 The body

A rigid body that moves in the road's plane (along, across, yaw) and rides on its springs (heave, pitch, roll). Four wheels, each with its own spring, damper and bump stop, its own patch of road under it and its own spin. The road's slope adds gravity along and across.

| | As built |
| --- | --- |
| Mass with three aboard | 2,000 kg |
| Wheelbase, track | 3.35 m, 1.50 m |
| Length, width | 5.45, 1.95 m |
| Weight on the front axle | 53 % |
| Centre of mass above the road | 0.58 m |
| Inertia in yaw, pitch, roll | 3,400, 2,900 and 620 kg m² |
| Engine | about 300 hp: 520 Nm from 1,400 to 3,400 rpm, 480 at 4,400, 400 at the governor (5,200) |
| Gears | three, 2.60, 1.55 and 1.00, final 3.9; shifted by the game by the road's speed (up at 4,900 rpm, down at 2,100, and down at once with the throttle floored); a shift takes 0.12 s; reverse by holding the brake for a moment when standing |
| Wheels | radius 0.37 m, rear drive, a differential that holds back the wheel that spins away with 45 % of the drive |
| Brakes | 72 % front (the fronts must lock first: at 1 g the rears carry a third); the handbrake locks the rear wheels and takes the clutch out |
| Steering | 48° at the wheels at a walk (a slide can be caught for as long as the fronts can still point along it); turned at 200°/s at a walk and 70°/s at 100 km/h |
| Springs | 41 and 42 kN/m (1.4 Hz at the front, 1.5 at the rear), dampers of 3.4 and 3.3 kNs/m (about 0.4 of critical) that blow off at 5.2 kN, a front roll bar, 10 cm of bump travel and then the stop |
| Drag | `CdA` 1.6 m², rolling 0.014 on packed snow, and the snow's own drag (0.5·10⁻⁴ of the load per (m/s)²) |
| Top speed | 168 km/h on packed snow |

Each wheel's load is what its spring carries. So the dive under the brakes (1.8°), the squat under power (1.4°), the lean out of a turn (4° at the limit) and the float over the road's swells (2 cm at 100 km/h) are the same numbers that move the grip from wheel to wheel, and the picture is drawn from them. The road has bumps by what it is made of (long swells, bumps, a ripple; cobbles are short and sharp), the same at the same place every time; a tyre rounds their edges off. A wheel whose spring is fully out is off the road and carries nothing.

### 3.2 The tyres

For each wheel: a slip angle and a slip ratio, one force curve for both, and a friction circle so that braking or driving force uses up cornering force.

- **The curve** rises to its peak at a slip angle of 7.5° on packed snow, then falls gently to 88 % of the peak at 30° and stays there: a slide keeps its speed and can be held. A wheel that is locked, or spinning many times faster than the road, lets go further (to about two thirds).
- **The rear axle has a spin of its own**: full throttle in first spins the wheels and in second breaks them loose in a corner. The front wheels lock when the brake asks for more than the snow gives: locked wheels do not steer.
- **The character:** it turns in at once, grips like a road car on a wet road (0.9 g round a 30 m circle), drifts when a key and the throttle are held together (3.5), swings its tail round on the handbrake, and comes back when the key is let go.

### 3.3 Hitting things

| What | How it acts |
| --- | --- |
| A snowbank (the edge of every street) | Soft. It throws the car back onto the road a little (a bounce of 0.18) and takes an eighth of the speed along it at most; the body rocks on its springs. Into it at more than 70 km/h square on: stuck for 0.6 s, wheels spinning. |
| A house, a tram, a lorry, a lamp post, a parked car | Hard. An impulse with a bounce of 0.25; what it costs is the speed. |
| A car, a taxi, a van, a sledge | Shoved: it slides, stops, its driver sounds his horn. The limousine loses speed by the masses. |
| A person | Section 6.3. |
| Reset | R puts the car back on the route's line, standing, facing the right way: 3 s. Offered on screen when the car is stuck, backwards or still for 4 s. |

The car is never wrecked.

### 3.4 What the wheels stand on

Each wheel reads the surface under itself, so a car with two wheels on ice pulls to one side under braking.

| Surface | Peak grip | Where | Reads as |
| --- | --- | --- | --- |
| Packed snow | 1.05 | every street | white, wheel-polished in two tracks |
| Loose snow | 0.75, and a drag of 0.05 g | the last 0.7 m before a bank; the shortcuts; Slottsplassen off the driven line | deeper, unmarked, it sprays |
| Sand on snow | 1.2 | the braking zone of four turns and both tram crossings | brown speckle |
| **Ice** | **0.32** | nine patches, 6 to 14 m long and half a street to a full street wide (section 4) | dark, blue-grey, glazed, a glint that moves with the camera |
| Tram rail | 0.55 on the rail itself | Universitetsgata's crossing, the lower Pilestredet, Holbergs plass, all of Welhavens gate and the upper Pilestredet | two dark lines in the snow |
| Cobbles under thin snow | 0.96, short sharp bumps and a rattle | Slottsbakken's foot, the yard of the second shortcut | grey showing through |

Ice is a third of the grip (it was a fifth in the first plan): 100 km/h to a stop takes 133 m on it against 37 m on packed snow. Ice on a straight does nothing to a car that is left alone; in a braking zone or the middle of a turn it lets the car go until the snow beyond it bites.

### 3.5 The game's hand, and help by difficulty

Three helps are not physics and are named as what they are:

- **The limiter.** Above a walk the front wheels are never turned further past where they roll freely than 1.2 times the peak of their grip, on whatever they stand on. A key asks for all of the lock and gets the lock that the speed and the road can use, so a key at 130 km/h is a firm turn (0.9 g) and not a spin, and the wheel never scrubs.
- **Opposite lock.** In a slide the game turns the wheel towards the slide by a share of what the slide needs, and takes away the side of the limiter that would turn the nose further in. With the keys let go the tyres' own pull does most of it.
- **The catch.** A slide past 28° is pulled back, fully from 55° (it was 15° and 32° until the user asked for more drift, 2026-12-13), so a drift of 25° to 45° is the player's to hold. Past that it is pulled back and its growth damped by a yaw moment no larger than the tyres could give (18 kNm at full help); a slide's angle never grows faster than 65° a second. While the handbrake is held the slide is the player's own and the catch waits until 46°, so a handbrake turn swings out and holds at about 60° instead of spinning; 0.15 s after the handbrake is let go the catch is back.

The brake help holds each wheel's brake to what its tyre can take on what it stands on (less what its cornering already uses), so the car stops at its limit and steers while it does. The throttle help eases the throttle when the rear wheels spin past a set multiple of their grip's peak, the same in a corner as on a straight, and a little further as a slide nears the catch's edge.

**The drift.** A key and the throttle held through a bend put the tail out to about 45° and hold it at 25° to 30°, with or without a pull of the handbrake to start it; the game's opposite lock holds the angle, and when the key is let go the car is straight in under a second without swinging back. A quarter turn taken this way is quicker than one taken tidily at the same entry speed, and wider on the way out.

| | Easy | Normal | Hard |
| --- | --- | --- | --- |
| The clock | 1:46.5 | 1:31.5 | 1:24.5 |
| The game's hand (opposite lock and the catch) | all of it | three quarters | under a half |
| The rear wheels may spin | to 3 times the peak of their grip (a power slide of 25°) | to 4 times it (45°) | to 6 times it (50°) |
| Brake help | yes | yes | yes |
| Ice | a warning sign on the HUD 40 m before | none | none |
| Traffic | two thirds | all of it | all, and two more oncoming on Karl Johans gate and Parkveien |
| A person hit | +3 s | +5 s | +5 s |

On easy and normal no handbrake turn spins the car (50 to 100 km/h, held for 0.3 to 1 s: checked). On hard a tap is caught and a long hold at speed is not.

## 4. The town

In `drive-town.js`, with the car's physics in Node: the route as numbers, the surfaces, the things that can be hit, the traffic's lanes, the places where people stand, and the scripted driver.

### 4.1 Why not the short way

The Palace is a kilometre from Bislett by Wergelandsveien. That street is full of people walking up to the stadium, and so is the middle of Pilestredet, where a tram stands in the crowd, so the constables send the royal car round through the town. The opening card says so in one line.

### 4.2 The route

**The route is the user's**, drawn by hand on an aerial photograph of the town: `vikersund-gp/drive/route.webp` (north is up, about 1.2 m to a pixel, the Palace lower left, Bislett at the top). Matched against today's street map, every leg lies on a street of the same direction within 16 m, so the names below are read, not remembered.

The line as traced, in metres east and north of the start at the Palace's front (22 points, each within about 15 m):

`(0, 0) (153, −102) (362, −227) (443, −273) (460, −208) (524, −152) (600, −34) (605, 29) (663, 126) (536, 118) (431, 266) (341, 266) (339, 303) (257, 403) (153, 459) (89, 490) (87, 505) (153, 577) (209, 633) (211, 714) (188, 926) (179, 995)`

That is 2,300 m on the ground. At the car's pace on snow it would be a run of about 2:20, so **the game draws the town at about two thirds of its length**: every street, turn and landmark in its place and its order, the straights shortened. The turns keep their angles.

A street is a centre line of straights and arcs with a width, a height above the sea and a camber along it. Squares are open ground with their own edges. Side streets are shut 8 to 15 m in by a snowbank, a trestle, a parked lorry or a crowd behind a rope, so the town looks open and the route is one. The driven width is what is left between the banks.

| | Section | On the ground | In the game | Width | Height | What it is, and what it asks |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **The Palace's porch, Slottsplassen and Slottsbakken**, west along the Palace, then south-east | 185 m | 157 m | 6 m in the porch, then 30, then 14 | 27 → 17 m | From a standstill in the carriage porch, along the Palace's front for 6 m and a 90° left (R 17) out onto the square, round the statue's foot, down the hill between the park's lindens, straight into the avenue. Open and forgiving: the throttle and the first long slide are learned here. |
| 2 | **Karl Johans gate**, south-east | 335 m | 220 m | 16 m | 17 → 12 m | The University's three buildings and the clock on the left, Studenterlunden's trees and Nationaltheatret on the right, flags and the rings on banners across the street, people three deep on both pavements. Taxis, a bus pulling out, a horse sledge in the lane. The fastest place: 95 to 110 km/h. Ice patch 1 on the straight, where the bus makes the car change lane. |
| 3 | **Universitetsgata**, north-north-east | 470 m | 300 m | 9 m | 12 → 26 m | A 105° left past the University's east wing, braked for from top speed on a falling street: ice patch 2 in the braking zone, sand after it. Then a long narrow climb with two kinks (right, then left): the National Gallery's red brick and the open square of Tullinløkka with its parked cars under snow on the left, apartment blocks on the right. A van stands double-parked. **Crossing 1** at Kristian Augusts gate, where a tram is due. Wheelspin on the climb; ice patch 3 in the second kink. |
| 4 | **St. Olavs plass and St. Olavs gate**, round and then west | 130 m | 140 m | 11 m on the ring, 9 m after | 26 → 25 m | A round place: in from the south, three quarters round **to the left** (traffic keeps right, so the ring is driven anticlockwise), out to the west. One long held slide round the snow heaps in its middle. Ice patch 4 on the ring's inside line. Then St. Olavs gate, short and narrow. |
| 5 | **Pilestredet**, the lower part, north-west | 180 m | 120 m | 10 m | 25 → 24 m | A 60° right. The old Rikshospitalet's brick wall and gate on the right. Rails in the street. Ahead the street is shut: a tram stands in a crowd, and a constable points left. Ice patch 5 in the braking zone before him. |
| 6 | **Edvard Storms gate and Holbergs plass**, west, then north | 125 m | 85 m | 8 m, the square 30 | 24 m | A 55° left into a short side street, then a 90° right across the square: two tram lines meet, a constable on his stand, cross traffic (**crossing 2**). Sand on the square. |
| 7 | **Welhavens gate**, north-west | 320 m | 210 m | 9 m, 6 between tram and bank | 24 → 28 m | Out of the square on a 35° left, then a long climbing street of apartment blocks that bends 25° left half way. Rails all the way, a tram to pass and one coming, a horse sledge. The second fast place: 80 to 95 km/h. Ice patches 6 (beside the rails, where the car pulls out to pass) and 7 (the braking zone at the top). |
| 8 | **Parkveien**, north-east | 180 m | 115 m | 8 m | 28 → 35 m | **The hairpin**: a 105° right at the top of Welhavens gate, the slowest place (25 to 35 km/h) and the handbrake's. Then the edge of Homansbyen: villas, wooden fences, gardens, parked cars under snow, children with sleds, kicksleds. Ice patch 8 on the hairpin's way out, in the shade. |
| 9 | **Pilestredet**, the upper part, north, to Bislett | 365 m | 240 m | 10 m, the last 60 m a lane 8 m wide between crowds | 35 → 42 m | A 45° left onto the tram street. The brewery's long brick wall, its gate and its chimney on the right, drays with barrels, a lorry backing out. Then the stadium's floodlight masts over the roofs, the nations' flags, the crowd behind ropes on both sides, constables waving the car in. Ice patch 9 forty metres before the line. The line is a banner across the street where Pilestredet meets Thereses gate, at the stadium's north-west corner; beyond it a bay 35 m long with a red runner at the stadium's door. |

About 1,550 m in the game: nine sections, seven turns that are braked for, four bends and the ring. Up 15 m in all.

**Two shortcuts**, both shorter and both worse:

- **Across St. Olavs plass**: instead of three quarters round the ring, straight over its middle through a gap between the snow heaps. Saves about 30 m; loose snow all the way, 3.5 m between the heaps, and a man with a shovel in the gap.
- **Through the yard at the hairpin**: in at a gateway on Welhavens gate (3.2 m wide, the `frontD` of section 10.2), across the yard between washing lines, a woodpile and a parked sledge, out by the back gate into Parkveien. Saves about 40 m and the hairpin; ice in the gateway, a boy with a sled in the yard.

The driver takes neither. A run that takes both cleanly gains 3 to 5 s.

**As built (D2).** `drive-town.js` holds the route as pieces (`SECTIONS`: straights and arcs with widths and heights, sampled every metre), the surfaces as patches, the two shortcuts as corridors of their own, and the scripted driver. It differs from the table above in these ways:

- **Heights.** Welhavens gate climbs 24 → 28 m and Parkveien 28 → 35 m, not 24 → 32 → 35. The 5.1 car could not reach 70 km/h up the steeper street.
- **Turns.** The turns keep their angles. The radii are as wide as the streets allow (Universitetsgata's 105° left R 40, the hairpin R 13), and Slottsbakken has two gentle bends.
- **Ice.** Ice patches 2, 5, 7 and 9 sit in the braking zones before the turns, about 20 to 45 m before each.
- **The shortcut across the ring** runs from 5 m past the ring's way in to 5 m before its way out. It is loose snow, 6 m between the heaps, and it gains 3.3 s for the driver.
- **The yard** is one round arc from 55 m before the hairpin to 45 m after it. Its gateways are 4.2 m wide with ice in the first, and the yard is cobbles 11 m across. It gains 2.8 s.
- **The scale.** `ROUTE.scale` scales every straight, so the length is one number.

**The start (the user, 2026-12-13).** The car waits where `meta.driveLandmarks.parts.lmPalace.steps.carWaits` says: 10 m before the main door's wall, in the porch under the columns, heading along the front (the Palace's −x), the main door on its right. Section 1 begins with two pieces of its own (`porch: true`): 10 m along the apron, 6 m wide, and a 90° left of R 17, 6 m wide easing to the square's 30. They end where the user's line begins, so every piece after them is where it was. The Palace is no longer searched for: it stands where its `carWaits` puts the car, its floor level with the apron on a stone plinth. The porch is 36.7 m of route; the guardsmen, the sand and the cobbles of Slottsplassen and Slottsbakken moved along with it. The route is now 1,589 m to the line, and 1,624 m to the bay's end.

**The clocks.** The route stays at 1,550 m; the clocks are set from the run, one number each (`DIFF` in `drive-town.js`): **easy 1:46.5, normal 1:31.5, hard 1:24.5** with the open-road car and the start in the porch (each 1.5 s more than before, the porch's cost, so the margins stay). On normal the scripted driver is 14.9 s under the clock without traffic (1:16.6) and 5.7 to 7.7 s under it with traffic (1:23.8 to 1:25.8); hard is about its time in traffic. Before the porch: 1:45, 1:30 and 1:23, the driver 1:14.6. History: with the car of the first plan even a perfect driver needed 1:42, the first plan's 1:30 could not hold, and the user chose "Full length, 1:55" (2:05, 1:55, 1:47); the same day the user asked for a car that drives like a normal racing game's, which is 30 s faster round the same route, and the clocks followed it. That lands normal on the minute and a half first asked for.

**What is still from memory**, for the coding session to check against a map or photographs from about 1950 (Oslo byarkiv, oslobilder.no, kartverket's historical maps): which of these streets had tram rails in 1952 (the plan puts them on Kristian Augusts gate, the lower Pilestredet, Holbergs plass, Welhavens gate and the upper Pilestredet), which side of each street the landmarks stand on, and which corner of the stadium the corner building is (`vikersund-gp/models/SKATE-MODELS.md` on the skating's branch says where it is in the stadium's own frame). The route itself is not open: it is the user's.

### 4.3 The scripted driver

As the alpine events have: a driver that takes the route on its racing line with a speed plan (brake points from the grip under the wheels, a slide in the tight turns, the horn before every crossing), passes traffic in its lane and hits nothing. It gives the check its times, and `&auto=1` shows it. It is a fair but not perfect driver: a good hand beats it by 3 to 5 s.

### 4.4 The finish

The clock stops when the car's nose crosses the line. Then the bay, 35 m of the upper Pilestredet straight at **the stadium's middle front entrance**, under the rings and the lettering (the user, 2026-12-13): the finish banner over the line, the rope posts and the crowd on both sides, the red runner along the right kerb towards the entrance, the constable at its end. The bay's end is 10 m before the front, in the gap the skating's model leaves between its heaps of shovelled snow. The player still has to stop. A car that stops with its rear door within 2.5 m of the runner, having touched nothing in the bay, has "parked like a chauffeur" (an achievement, and the arrival scene's best version). A car that slides on into the bank gets the scene anyway, with snow on the bonnet.

## 5. The check

`node vikersund-gp/drive/check.mjs`, with `load.mjs` beside it, as `vikersund-gp/alpine/` has. It passes or fails; it prints every figure against its window.

### 5.1 The car alone, on a flat plain

The windows of the open-road car (2026-12-13). The first plan's windows (0 to 80 km/h in 9 to 11 s, 80 to 0 in 45 to 55 m, a 30 m circle at 42 to 48 km/h, 105 to 115 km/h flat out) went with its car.

| Figure | Window | As built |
| --- | --- | --- |
| 0 to 100 km/h on packed snow, the wheels held at their bite | 6 to 8 s | 6.95 s |
| The same with the throttle flat and hard's help | up to 2.5 s slower | 0.4 s |
| The squat under power, the dive under the brakes | 0.7° to 2.5°, 1° to 3° | 1.4°, 1.8° |
| 100 km/h to a stop on packed snow, at the limit | 34 to 42 m | 37.2 m |
| The same with the wheels locked | 12 to 30 % longer, and no steering answer | 21.8 %, 1.8° against 28.2° |
| The same on ice | 110 to 150 m | 133 m |
| The fastest steady circle of 30 m radius | 55 to 64 km/h | 58.3 km/h, 0.89 g |
| The lean out of that turn | 3° to 6.5° | 4.2° |
| A key held at 40 to 130 km/h (normal) | at least 0.7 g, the slide never past 50° | 0.84 g, 41° |
| A tap of the handbrake at 70 km/h, full lock (normal) | the tail out 28° to 50°, caught | 43° |
| The handbrake held a second at 70 km/h (normal) | the tail out 45° to 75°, caught, never backwards | 62° |
| Handbrake turns at 50, 70 and 100 km/h, held 0.3, 0.6 and 1 s, easy and normal | none spins | 0 of 18 |
| A tap at 100 km/h on hard | caught | 48° |
| Full throttle on full lock from 55 km/h | normal: a slide of 30° to 55°, no spin; hard: 8° to 60°, no spin | 44°, 50° |
| A drift through a quarter turn at 50, 70 and 100 km/h, on the throttle alone and off the handbrake (normal) | the tail out 35° to 55°, 20° or more on average, no spin | 43° to 46°, 25° |
| The key let go at the end of that turn | straight within 1.2 s, no more than 8° the other way | 0.87 s, 3.5° |
| The same turns on easy | the tail out 15° to 45° at most | 41° |
| Hands off in a slide of 25° at 80 km/h | under 5° within 1.5 s, no more than 8° the other way | 0.55 s, 2.7° |
| A lane change over 10 m of ice at 100 km/h, on the keys | no spin, the slide under 30° | 18.8° |
| Top speed on packed snow | 158 to 176 km/h | 167.8 km/h |
| At 100 km/h on packed snow | the body floats 0.8 to 5 cm, no wheel off the road | 2.0 cm |
| Standing | the springs carry the weight, 53 % in front, and the car sits still | |

### 5.2 The route

| Figure | Window |
| --- | --- |
| Length along the driver's line | 1,450 to 1,650 m |
| The driver's time on normal, without traffic | 12 to 18 s under the normal clock (1:16.6 under 1:31.5; before the porch 1:14.6 under 1:30; the first plan's car: 1:45) |
| The driver's time on normal, with traffic | 5 to 10 s under the normal clock (1:23.8 to 1:25.8) |
| The driver's top speed (Karl Johans gate) | 125 to 145 km/h (134; was 95 to 110) |
| The driver's slowest turn (the hairpin into Parkveien) | 28 to 40 km/h (37) |
| The driver's top speed on Welhavens gate | 95 to 115 km/h (107) |
| The driver's average | 70 to 80 km/h (74.9; was 50 to 60) |
| Time sliding at more than 10° | under 5 s of the driver's run: it keeps the car tidy, and the slides are the player's (was 5 to 25 s) |
| The driver touches | nothing |
| Each shortcut, driven by the driver when told to | gains 1 to 3 s (2.1 and 1.2 s; a faster car gains less) |
| Twenty runs with seeds 1 to 20 | the times within 3 s of each other (2.1 s); no traffic jam that cannot be passed; the driver touches nothing and nobody |

### 5.3 If a window will not hold

Change the route (a straight's length, a turn's radius, where the sand and the ice are) before the car, and the car before the windows. A window that had to move is named in the History.

### 5.4 The town as built

`node vikersund-gp/drive/check.mjs town` (and the whole check) builds the town in headless Edge or Chrome and runs the rules of `drive/rules.js` on what the game drew (`plan`, recorded by `drive-world.js`'s builders). Where neither browser is there it says so and skips; the other checks stand.

| Rule | Window |
| --- | --- |
| The scripted paths (seed 1, every 0.2 s): no vehicle or person in a house, a landmark, a yard wall, a parked car, a tree's trunk, a post or a bank (people and parked cars excepted from the banks) | no fault |
| The parked and standing things | none in a house or furniture |
| One ground: two road surfaces within 4 cm of each other at a point | none outside the shortcuts' junctions |
| The ground under the roads | at least 5 cm below everywhere |
| The views: every 10 m of every street, 36 ways at the eye, a house, a landmark, a yard wall or a tree's crown (taken as a 5 m square) before the haze leaves 5 % (270 m) | at most one way at any point, at most six points: a single 10° way is a gap between bare crowns |
| No blank side: each side wall of a front, from the street back, covered 0.6 m out by a neighbour, a landmark or the corner's other wing, or dressed as a fire wall | none bare more than 1.5 m |

`drive/stills.mjs` takes the pictures to look at (`--what top,opening,route,arrival,ring,yard`, `--every`, `--sizes`, `--models 0`) and `drive/probe.mjs` runs a script in the page (with `shots` to put the camera anywhere, `vgp.drive.debug.look`).

## 6. Traffic and people

In `drive-traffic.js`, deterministic from a seed, no graphics, in Node with the rest.

### 6.1 Vehicles

Traffic keeps to the right. Each vehicle is set off when the limousine passes a point on the route, with a little chance from the seed (±1 s, a different car body or colour), so the route can be learned and no two attempts are quite the same. About sixteen moving vehicles in a run on normal, and as many parked.

| Vehicle | Speed | What it does |
| --- | --- | --- |
| Saloons and small cars | 25 to 40 km/h | In lane, both ways. Brake for a tram, a sledge or a person. |
| Taxi | 30 to 45 km/h | One pulls out from the kerb on Karl Johans gate; one waits at Bislett. |
| Delivery van | 25 km/h | One stands double-parked on Universitetsgata, its doors open: the lane is half shut. |
| Lorry | 20 to 30 km/h | One backs out of the brewery's gate as the car comes (it stops if the horn sounds in time). One with crates on Karl Johans gate. |
| Bus | 30 km/h | Pulls out from its stop on Karl Johans gate. |
| Tram, the streamlined kind and the old kind with a trailer | 25 km/h, stops at its stops | On its rails, never off them, never gives way. People step down from it into the street at the stop on Pilestredet. |
| Horse and sledge | 8 km/h | In the lane on Karl Johans gate and on Welhavens gate: to be passed. The horse shies at the horn (it stops, the sledge slews half a metre). |
| Kicksled | 12 km/h | Along the edge on Parkveien. Counts as a person. |

**Crossings.** At crossing 1 a tram is due. At crossing 2 a constable stands on his stand with cross traffic moving: if the horn sounds while the car is 60 to 25 m away he stops the cross traffic and waves the car through; if not, a van and a tram cross as the car arrives.

**The horn** (H, or the right button's upper half on touch). Vehicles ahead in the car's lane move a metre to the right and slow; people in the street look round and get a second more to clear it; horses shy. It does nothing to trams.

**As built (D4).** `drive-traffic.js` holds about twenty vehicles, eleven parked cars under snow and twenty-five people, each set off by the car passing a point, with a set-off delay from the seed (0.4 to 1.6 s). It differs from the table above in these ways:

- Things live in the route's own frame (along, across); a vehicle that reaches the end of its stretch carries straight on, off the route, and is gone after 90 m. The small car round St. Olavs plass leaves by another street.
- The trams: one crosses at crossing 1, one comes the other way on the lower Pilestredet, one to pass and one coming on Welhavens gate, and one **stands at its stop** on the upper Pilestredet while people step down (not one that stops and goes on: the street was too narrow to pass a moving tram with a car coming). Trams are drawn blue and cream.
- Hard adds two saloons coming the other way (Karl Johans gate and Parkveien); easy drops every third moving vehicle that is not a tram.
- The car against a vehicle: oriented boxes, an impulse between the two masses (a tram or a parked car as a wall); it counts as a knock and moves no time but the crash's.
- The scripted driver's eyes (4.3) read the traffic: it moves its line within the street to pass, never into the lane of what comes the other way before the pass is done, follows when there is no room, passes crossing things only behind them, and sounds the horn in short toots for people, crossings, the constable and the brewery's gate.
- `&seed=n` in the address picks the traffic; without it a run takes one of the twenty seeds the check drives.

### 6.2 People on the pavements

The crowd behind the banks and ropes is scenery (the `crowd52` figures of `alpine-1952.vgm`, arms up as the car passes, hats waved). It cannot be hit.

### 6.3 People in the street

About twenty-five in a run on normal: crossing between the banks, stepping down from the tram, pulling a sled, carrying skis to Bislett, digging out a car, two guardsmen crossing Slottsplassen, a boy chasing his cap.

- A person who sees the car coming (within 1.2 s on its present line, or 2.2 s after the horn) **jumps for the nearest bank**, and nearly always makes it.
- A person the car's body reaches at more than 8 km/h is **bowled into the snowbank**: a tumble, a hat in the air, a puff of snow; he sits up, gets to his feet and shakes his fist. **+5 s** on the clock, shown in red, and the Princess says what she thinks. Under 8 km/h he puts a hand on the bonnet and steps round.
- Nobody is hurt and nothing about it is drawn as harm. The same holds for the horses: a sledge that is hit is shoved, the horse stays on its feet.
- A person can be hit once.
- As built (D4): someone in the street takes a moment to see the car, 0.3 s for most and up to 1.3 s for a few (from the seed), and 0.1 s after the horn. A car coming fast and straight without the horn can catch the slow ones; the scripted driver catches nobody.

**Near misses.** Passing a vehicle or a person within 0.6 m at more than 50 km/h shows "Near miss" («Nære på») and counts on the result card. It moves no time.

## 7. The run on screen

### 7.1 Controls

| | Keys | Touch (390 × 844) | Gamepad, if one is plugged in |
| --- | --- | --- | --- |
| Steer | A / D or ← / → | a steering zone on the left, as the alpine events have | left stick |
| Throttle | W or ↑ | the right button, held | right trigger |
| Brake, and reverse when standing | S or ↓ | the lower right button | left trigger |
| Handbrake | Space | a small button above the brake | A |
| Horn | H | a small button above the throttle | X |
| Camera | C: chase, close chase, bonnet, inside | a corner button | Y |
| Back on the road | R | offered when stuck | B |
| Pause | Esc | the corner button | Start |

Keys are on or off. A steering key asks for all of the lock, and the car's own steering (3.5, the limiter) makes that the lock the speed and the road can use; the wheels turn at the rates of 3.1 and go back to the middle faster. Throttle to full in 0.12 s, brake in 0.08 s. The stick and the triggers are proportional. (The first build cut the keys' lock with the speed in `drive.js`; the limiter does it now, by the grip under the wheels.) The chase camera sits closer and lower than in the first build (7.2 m back, 2.5 m up; 5.4 and 1.85 in the close view), widens from 58° to 82° with the speed, swings after the car so a slide shows its side, falls back as the car gathers speed and comes up on it under the brakes.

### 7.2 How it reads

- **The camera** sits low and close behind (3.2 m back, 1.35 m up at rest), looks ahead along the car's velocity rather than its nose, so a slide shows as the car turned across the picture, and swings out a little to the outside of it. The field of view opens from 62° at rest to 84° at 110 km/h, the camera drops and falls back as the speed rises and jolts forward under braking. It shakes with the road, the rails and the cobbles. The bonnet view has the long bonnet, the mascot and the pennant in it; it is fixed to the car's body, as a camera bolted on (no lag, no swing, no shake: the user, 2026-12-14). The inside view is the chauffeur's eyes on the left: the windscreen's pillars, the roof's lining, a walnut dashboard with two dials and the clock, and the steering wheel, drawn by the code (the model has no inside: a `limoDash` part, about 1.6 m across, 0.35 m high, with the wheel 0.42 m round, would replace them); the chauffeur's figure is hidden while it is on.
- **Speed:** snow in the air streaking past, lamp posts, tram poles, banks, people and house fronts close on both sides, the banners overhead, the film's edges blurring above 80 km/h. Something passes the lens every half second. A street 9 m wide at 80 km/h must feel like too much.
- **The car:** it heels in turns, squats under power and dives under the brakes; the front wheels steer and all four turn; the rear wheels throw snow in two plumes that fan out in a slide; tracks stay in the snow, straight, curved, or four wide scrapes; the pennant on the wing streams; the Princess's fur hat and the chauffeur's cap show through the glass, and she sways with the car.
- **Sound**, made in Web Audio as the other events': the straight-eight (a deep burble that follows the revs and the load, the revs flaring in wheelspin), the gears' whine, snow under the tyres (a crunch that turns to a hiss in a slide and goes silent on ice), the horn (one deep note), the tram's bell and its wheels on the rails, sleigh bells, a horse, other cars' horns, shouts and cheers from the pavements that rise as the car passes, a thump into a bank, and brass at the finish.
- **The Princess** speaks in short captions, lower left, in English and Norwegian: at the start ("To Bislett, and quickly, please."), at a near miss, into a bank, at a person hit ("Oh! Do mind the people!"), on ice, with 30 s and 10 s left, and at the line. Ten or twelve lines, never two within 4 s.
- **HUD:** the time left, large, in tenths, turning amber under 20 s and red under 10; a round speedometer in the car's own style with the gear in it; the way to go (an arrow and the street's name, 80 m before each turn); a strip with the nine sections and where the car is on it; penalties as they fall; "Near miss". On easy, the ice sign.
- **Finding the way:** a constable in white gloves points at every turn, the shut streets are plainly shut, and the HUD's arrow says the rest. Nobody should lose the route on a first attempt.
- **Every clock in town tells the game's time**: the University's, a watchmaker's over his door on Pilestredet, the stadium's. They show the seconds running up to the hour.
- **Before and after:** an opening of three shots and the arrival scene (section 8.2). After a run alone, a replay of the three longest slides from the kerb, about 15 s, Space skips (not built).
- **The opening, as built (the user, 2026-12-13, adjusted to the Palace as built, which has no steps):** (a) 5.5 s: the Palace from the foot of Slottsbakken through a long lens, pushing in a little, the statue before it, the car waiting at the porch, snow falling, "Friday 15 February 1952 · The Royal Palace, Oslo. The Games open at Bislett at noon." as a caption; (b) from inside the arcade: the Princess (`skPrincess`) comes out of the main door and through the middle arch to the car, the chauffeur (`chauffeur` with `chauffeurArm`) holding the rear door, which shuts on her seated (`limoRider`), 9.5 s; without her model 3.5 s of the chauffeur at the open door; (c) 5.5 s: a town plan on paper, the route drawn on in red from the Palace to the stadium, the streets' names beside it, a clock face with the time allowed swept in red and written under it. Then the cut to the chase camera and "Throttle to go". Any key or a tap skips (the key that skips does not start the car for 0.4 s). The opening plays on the first try of the event, and in a drive alone (Practice, `?drive=1`); `&auto=1`, a retry of the event and **Again** go straight to the car. In `drive.js` (`startOpening`, `openingFrame`, `drawPlan`) and `drive-world.js` (`intro(t)`, `palaceAt`).

### 7.3 The world

In `drive-world.js`: stand-ins first, the modelled parts of section 10 when the files are there, `?models=0` for stand-ins only.

- **Light:** a February midday at 60° north: the sun 15° up in the south, behind the car for most of the way, so the fronts ahead are lit and the side streets lie in blue shade; thin cloud, a light snowfall, haze closing the long views at 400 m. Lamps hang unlit; a few shop windows glow.
- **The streets:** packed snow with two polished wheel tracks each way, loose snow by the banks, the banks themselves (hand-shovelled, uneven, 0.5 to 0.9 m, higher at corners), sand, ice, rails, tram wires overhead on Pilestredet, cobbles showing at two places.
- **The fronts:** built from the kit of section 10.2, each front tinted (ochre, grey-green, dull red, cream, grey-blue), with shops at the foot on Karl Johans gate, Universitetsgata and Pilestredet, their signs painted by the code (BAKERI, KOLONIAL, FRUKT & TOBAKK, MELK, URMAKER, SKOTØY, BOKHANDEL, KAFÉ, BLOMSTER, JERNVARER). Snow on every sill, cornice and roof.
- **The landmarks, in the order they pass:** the Palace and Karl Johan's statue; the lindens of Slottsbakken; the University's three buildings with the clock; Studenterlunden and Nationaltheatret; the National Gallery and Tullinløkka; St. Olavs plass's ring of fronts; the old Rikshospitalet's wall and gate; Holbergs plass; Welhavens gate's apartment blocks; Homansbyen's villas along Parkveien; the brewery with its chimney; Bislett's corner building with the rings, the lettering "DE VI. OLYMPISKE VINTERLEKER, 1952", the floodlight masts and the flags.
- **Dressing for the Games:** Norwegian flags from the fronts, the nations' flags at Bislett, fir garlands, banners with the five rings across Karl Johans gate and the upper Pilestredet.
- **The rows of fronts (as built, 2026-12-14):** each row is measured along its face line and filled with fronts that fit (the narrow ones on bends, so a straight front stands out of the curve by less than 0.6 m); a row's open end gets a corner block (`frontCorner`), set on the chord of the fronts' line so its wing meets the next house; the leftover of a row is a yard wall. Every crossing is a cross street with a back street behind the houses (`drive-town.js`, 7.3), the trams and the cross traffic on drawn paths in them; a row of fronts stands on the far side of each back street, on 26 m past its ends. The shut side streets end in a house across them. A side wall that has no neighbour against it is a **fire wall**: plastered, weathered darker at the foot, a coping along the top, and on some an advertisement painted on the plaster (SJOKOLADE, KAFFE, SKI-SMØRING, SÅPE). Behind the villas of Parkveien a wood of bare trees runs out to the haze. The haze is thicker than first drawn (exp2 0.0064), the sky's horizon its colour.
- **One ground:** the roads are one surface each, the patches (ice, sand, cobbles) mixed into the road's own colours; side roads and cross streets sink under the main road where they meet it; the rails are bars 7 cm wide, 3 cm proud; the ground falls away under the roads.
- **Built in blocks along the route**, 60 m each, shown from 60 m behind the car to 350 m ahead (the haze hides the rest), as the downhill is. The frame rate of the downhill is held with the traffic and the people on screen.

### 7.4 Bislett, and the skating's models

The stadium's corner building, its rings and lettering, the floodlight masts, the flags and Princess Ragnhild herself are modelled for the speed skating (`skate-venue.vgm`, `skate-people.vgm`, `skate-city.vgm`, described in `vikersund-gp/models/SKATE-MODELS.md`), on the branch `claude/skate-3d-look-47127a`, not on `main`.

- **The files come with the skating (2026-12-13):** first taken unchanged from the skating's branch; since `main` with the skating was merged in, they are simply `main`'s files.
- **The stadium stands in its own frame at the route's end** (`T.stadium` in `drive-town.js`): the bay's end at (129, −7.5) of the stadium's frame, the route's last heading along its −x, straight at the corner building's middle front (x 118.9). The drive draws what shows from outside: `skBuilding` (with the people, lamps and heaps of snow before it), `skRings`, `skLettering`, `skFlags`, `skTerraces` (the outer wall and the terraces' backs), `skRoofs`, `skMasts`, `skMastLamps`, `skLamps`, `skLampGlobes`. Left out: `skCrowd` and `skCrowdRim` (they want the skating's painted crowd), `skPavilion`, and `skate-city.vgm`'s town and hills, which would stand on the drive's own streets. No street of the drive comes inside the stadium's outline.
- **Stand-ins** (with `?models=0`, or the files or parts missing): in the same frame, the three middle fronts as one block 10.7 m high with its face at x 118.9, the stands' back as a low block, the middle entrance's frame, four masts. The old stand-in corner building beside the line and its stands are gone.
- The Princess in the car (`limoRider`, section 10.1) is modelled to match `skPrincess`: a long dark blue coat, a fur collar, a round fur hat. Without `skPrincess` she stays in her seat.

## 8. Into the Games

### 8.1 `olympics.js`

- First in Oslo's list: `{ id: 'oslo52-drive', kind: 'drive', sport: 'drive', medal: false, name: { en: 'The drive to Bislett', nb: 'Kjøreturen til Bislett' } }`. `begin()` hands it to `vgp.driveEvent.start(state)`, as it hands the alpine events to `alpine-event.js`.
- **It is the opening of a run of the Oslo Games**, before the first event. It gives no medal and is not counted for `all-golds` or the medal table. A run remembers that it was driven (and whether she was on time) apart from its medals.
- A run that already has a medal when this lands **does not go back for it**: an opening that comes after the events would be wrong.
- Alone: on the Oslo Games' page and in Practice, with the best time kept in `vgp.drive.v1`.
- Edits to `olympics.js`, `menu.js`, `index.html` and `game.json` are kept few and additive: other branches (the skating, Olympia) change the same files.
- As built (D6): the event carries its own words for the menus (`where`, `format`, `onTime`, `late`), so `olympics.js`'s tables are untouched; `runAt` skips an event with `medal: false` when its Games already have a result in the run; `finish()` gives such an event no medal and keeps `run.drive = { onTime, time }`; `all-golds` and its count leave it out; `restoreGame()` leaves the drive. In Practice the drive has a free run beside Compete, and the Leaderboard lists its best time.

### 8.2 Arriving

- **On time:** the film look goes to full. The car stands in the bay (or in the bank), the chauffeur opens the door, the Princess steps out onto the runner, a constable salutes, the crowd roars, brass. A card: "Bislett, 15 February 1952. Princess Ragnhild declares the VI Olympic Winter Games open." Then the time left, the persons hit, the near misses, the best time. In a run of the Games, the first event follows.
- As built (D6, and the user's 2026-12-13): the camera stands on the pavement by the rear door, the film goes to full, the crowd cheers, the chauffeur comes round to the rear door and it swings open (`limoDoor` on its hinge), the Bislett constable salutes, the Princess (`skPrincess`) steps out onto the runner, walks along it and on to the middle entrance under the rings, and goes in; the camera follows her from behind and the street's side. Her pace is stately but she is in within about seven seconds wherever the car stopped. Then the card (about 10.5 s after the car stood; 3.4 s without her model). The card is `olympics.js`'s own result sheet with the opening's sentence as its headline and the time left, persons hit, knocks, near misses and the best time as its board.
- **Too late:** the clock runs on past zero in red, and the player still has to get there. At the door: "The ceremony waited. 12 seconds late." **Try again** or **Go on**. Going on, the Games begin all the same.
- **Left the event** (Esc, Quit): as leaving any event.

### 8.3 Achievements

In `game.json` and where the others are declared.

| Id | Name | For |
| --- | --- | --- |
| `drive-on-time` | Royal Punctuality / «Kongelig presis» | arriving before the ceremony starts |
| `drive-clean` | Not a Scratch / «Uten en ripe» | on time having touched no vehicle, no person and no house |
| `drive-chauffeur` | Parked Like a Chauffeur / «Parkert som en sjåfør» | the stop at the runner (4.4) |

As built: the names are English only, as every achievement of the game is (`game.json` has no Norwegian titles).

### 8.4 Words

The drive to Bislett / Kjøreturen til Bislett; Time left / Tid igjen; Handbrake / Håndbrekk; Horn / Horn; Ice / Is; Near miss / Nære på; Back on the road / Tilbake på veien; On time / I tide; Too late / For sent; The ceremony waited / Seremonien ventet.

## 9. What the player should be able to say afterwards

The car is heavy and it slides, and after three attempts the slides are the fun of it. The ice caught me once at the bottom of Karl Johan and never again. I learned where the tram is. I got her there with four seconds left, and I want to do it with ten.

## 10. Models

Four new files, built by `vikersund-gp/models/build.py` (`--only drive-cars`, `drive-town`, `drive-landmarks`, `drive-people`; what the scripts share is in `drive_kit.py`; the landmarks were given a file of their own when the modelling was split, 10.4), under the rules of the README's "The alpine models": metres, colour in the corners, the zones `paint` (the game's tint), `second` and `solid`, texture coordinates only on the parts the code paints a picture onto, a budget for every part printed by the build, the same bytes on a second build, check pictures looked at from all round. The sizes, origins and directions below are binding once a part is built: the coding session builds its stand-ins from this section and never waits for a file. Where the modelling session has to change a number, it changes it here first.

Budgets are ceilings. The whole of a street scene (fronts, furniture, banks, a dozen vehicles, forty people) must stay drawable at the downhill's frame rate, so a part that reads well under its budget stays under it.

### 10.1 `drive-cars.vgm` (`drive_cars.py`)

**A vehicle's frame:** +x forward, +y up, +z to its right; the origin on the road under the middle of the wheelbase. Wheels are parts of their own, modelled once, with the origin at the wheel's centre and the axle along z. Bodies have no wheels and no gaps where the wheels go (the arches are modelled). `paint` is the body colour (the code tints it: black, dark green, maroon, grey, beige, dark blue); glass, chrome, tyres, lamps and snow are `solid`. Every vehicle has snow on its roof and bonnet, more on the parked ones.

| Part | What | Size (length × width × height) | Budget |
| --- | --- | --- | --- |
| `limoBody` | **Built.** The court's car as the photographs show the King's A-1 (Oslo Museum's picture of 7 June 1945; the car itself in Dronning Sonjas KunstStall): a 1939 open four-door car with a boot at the back, its tan canvas top raised for February. A long bonnet with a chromed ridge and a bright spear along each side, a low grille in two halves of upright bars, bullet headlamps faired into the bonnet's sides, two yellow fog lamps on the front bumper, a spot lamp at each corner of the divided windscreen, separate rounded wings with a spare wheel under a cover in each front one and a mirror on it, running boards, a bright strip the length of the body, a rounded sloping boot with its handle, hinges and plate lamp, red lamps on the rear wings, bumpers with guards, a mascot on the bonnet's nose, the pennant's staff on the right front wing. The windows are real openings onto the inside: brown leather benches, the scuttle, a floor, the top's lining. The right rear door is cut out (it is `limoDoor`). Black (`solid`, with the sky worked into the corners where the paint looks up); canvas, chrome, leather `solid`. No maker's name or badge. | 5.45 × 1.95 × 1.70 (front at x 2.50, tail at −2.95); wheelbase 3.35, track 1.50; origin on the road under the middle of the wheelbase | 2,990 / 4,200 |
| `limoGlass` | **Built, new.** The body's glass as a part of its own, in place: the windscreen's two panes, the left doors' windows, the right front door's, the rear window in the canvas. Draw it see-through and from both sides (the riders are seen through it), or leave it out. | as the body | 30 / 60 |
| `limoWheel` | **Built.** A 7.00-16 tyre with the wide white wall of the photographs, on a black wheel with five slots (they show it turning) and a chromed cap. The same colours all the way round. Origin at its centre, axle along z, outer face at +z (turn it half round for the left side). | radius 0.37, 0.18 wide | 178 / 180 |
| `limoPlate` | **Built.** The number plate, front and rear in one part, both in place on the car (uv, each plate the whole picture, u from the reader's left; the code paints "A-1"). The front one sits on the bumper at the car's left, as on the car. | 0.34 × 0.11 each; front at (2.475, 0.47, −0.36), rear at (−2.815, 0.60, 0) | 4 / 4 |
| `limoPennant` | **Built.** The royal standard's cloth, flat, 6 × 4 squares (`paint`; uv: u 0 at the staff, v 1 at the top; the code paints and waves it, and draws both its sides). Origin at the staff's foot on the wing, (1.95, 0.905, 0.66) on the car; the cloth flies back from the staff's top. The staff is part of `limoBody`. | cloth 0.30 × 0.20, its top 0.42 above the origin | 48 / 48 |
| `limoRider` | **Built.** The Princess seated, whole from the seat up and with her lap and legs (the open door shows them): the dark blue coat, the fur collar and the round fur hat of `skPrincess`, brown hair behind (the chase camera sees the back of her head), gloved hands in her lap. Faces +x. Origin on the seat under her, (−1.48, 0.62, 0.31) on the car, so the code can sway her. | 0.57 wide, 0.96 high over the seat (her feet 0.20 under it), her knees 0.49 forward | 220 / 220 |
| `limoDriver` | **Built.** The chauffeur seated from the seat up: a dark uniform, a peaked cap with a shining peak, hair behind, gloved hands at ten to two on a large thin wheel with three spokes and its column (parts of him). Origin on the seat under him, (−0.36, 0.62, −0.38) on the car: the car is left-hand drive. | 0.68 wide, 0.98 high over the seat; the wheel's column reaches 0.74 forward | 229 / 240 |
| `limoDoor` | **Built.** The right rear door, hinged at its rear edge (a "suicide" door, as the car has), with its window frame, handle, strip and leather inside; origin on the hinge line at the road's height, (−1.33, 0, 0.785) on the car, so the code can swing it: `rotation.y` 0 is shut, −70° is wide open. Its lower rear corner is cut away for the wing, as on the car. | 0.83 long (x −0.50 to −1.33 on the car) × 1.175 high (0.38 to 1.555), 0.05 thick | 160 / 160 |
| `limoDoorGlass` | **Built, new.** The door's pane, with the door's origin; draw it as `limoGlass`. | 0.75 × 0.46 | 2 / 4 |
| `carSaloon` | **Built.** A small rounded post-war saloon with a fastback tail and a split windscreen: headlamps in the nose, a low grille of bright bars, a rear window in two halves, red lamps, bumpers, a blank plate at each end. Four `wheelSmall`. | 4.40 × 1.60 × 1.55 (front at x 2.02, tail at −2.38); wheelbase 2.40, track 1.30 | 580 / 650 |
| `carRound` | **Built.** A small rear-engined car with a round back: a split rear window with louvres under it, separate wings with the headlamps in the front ones, no grille. Four `wheelSmall`. | 4.05 × 1.54 × 1.50 (front 1.92, tail −2.13); wheelbase 2.40, track 1.29 | 574 / 600 |
| `carUpright` | **Built.** A small upright British-style saloon: a tall narrow body, a short bonnet, an upright grille of bars in a bright surround, the headlamps between it and the separate wings. Four `wheelSmall`. | 3.90 × 1.45 × 1.60 (front 1.765, tail −2.135); wheelbase 2.29, track 1.14 | 538 / 550 |
| `carPrewar` | **Built.** A large 1930s saloon: an upright grille, free-standing headlamps, long wings, running boards, a trunk on the back, bumpers with guards. The taxi (with `taxiSign`) and many private cars. Four `wheelMid`. | 4.90 × 1.80 × 1.70 (front 2.23, tail −2.67); wheelbase 2.85, track 1.46 | 656 / 750 |
| `taxiSign` | **Built.** The lit roof sign for `carPrewar`: a small box on a foot, lying across the car so that it is read from in front and from behind. Its origin is under its middle on the roof; it goes at (0.05, 1.70, 0) on the car. uv on the two faces that look forward and back, each the whole picture, u from the reader's left (the code paints "DROSJE"); every other face takes the picture's corner at (0.02, 0.02), so leave that corner the sign's ground colour. | 0.12 long × 0.40 wide × 0.14 high | 20 / 20 |
| `van` | **Built.** A delivery van with a short bonnet and a tall box, and the inside of the box (floor, walls, a tray and a basket) for when the doors stand open. Four `wheelMid`. `vanPanel` (uv, a part of its own in the van's frame): the board on each side, each the whole picture, u from the reader's left (the code paints a baker's or a laundry's name). The rear doors are two parts in the van's frame, of which the code draws one: `vanDoors` shut, or `vanDoorsOpen` (new) with both leaves swung out 100°. | 4.60 × 1.75 × 2.05 (front 2.15, tail −2.45); wheelbase 2.70, track 1.42. The panels 2.30 × 0.72 (x 0.10 to −2.20, y 1.02 to 1.74). The doorway 1.24 wide, y 0.62 to 1.78; open, the leaves reach x −3.00 and z ±0.73 | 396 / 600, 4 / 4, 14 / 40, 28 / 40 |
| `lorry` | **Built.** A bonneted lorry: cab, long bonnet with an upright grille and free-standing headlamps, a flat wooden bed with low boards and a headboard, twin rear wheels (six `wheelLorry`). A load's origin goes at (−1.65, 1.12, 0). | 6.40 × 2.20 × 2.30 (front 3.05, tail −3.35); wheelbase 3.80, track 1.70 in front, the rear pairs at z ±0.74 and ±0.985. The bed 3.32 × 2.12 inside, its floor at 1.12, its boards 0.40 high | 496 / 750 |
| `loadCrates`, `loadBarrels`, `loadSacks` | **Built.** Three loads for the bed, each with snow on it; origin the middle of the bed's floor, +x towards the cab. Crates in two layers and one more on top, some askew. Four big hooped barrels standing at the cab's end of the bed. Sacks: a layer, and five more lying on it. | crates 3.25 × 1.97 × 1.20; barrels 2.08 × 1.92 × 1.06 (x −0.59 to 1.49: the tail end of the bed stays bare); sacks 3.10 × 1.84 × 0.96 | 90, 160, 158 / 160 each |
| `wheelSmall`, `wheelMid`, `wheelLorry` | **Built.** Wheels for the three small cars (radius 0.31), for `carPrewar` and the van (`wheelMid`, new: radius 0.35), and for the lorry and the bus (radius 0.46; their rear ones stand in pairs). A tyre, a painted disc with dark slots (they show it turning), a bright cap; the same colours all the way round. Origin at the centre, axle along z, outer face at +z (turn it half round for the left side). | radius 0.31, 0.14 wide; radius 0.35, 0.16 wide; radius 0.46, 0.22 wide | 98 / 100, 98 / 100, 118 / 120 |
| `bus` | **Built.** A town bus with its engine in front under a short bonnet (a grille of bright bars, headlamps on the wings), a row of windows, a folding door at the front on the right, a box for the destination over the screen, two windows in the back, ventilators on the roof. `paint` to the waist; `second` over it: the posts, the band over the windows, the back. Six `wheelLorry`. `busSign` (uv, in the bus's frame): the board in the box and a small one on the back, each the whole picture, u from the reader's left. | 9.40 × 2.45 × 2.90, and 2.98 over the ventilators (front 3.75, tail −5.65); wheelbase 5.50, track 1.95 in front, the rear pairs at z ±0.80 and ±1.045. The door x 2.30 to 1.50, its step at 0.50. The boards 1.12 × 0.22 at (2.53, 2.75, 0) and 0.60 × 0.18 at (−5.632, 2.38, 0) | 502 / 850, 4 / 4 |
| `tramNew` | **Built.** The streamlined tram of 1937 as the photographs show it: a long body rounded at the nose and drawn out to a boat tail, skirts over its two bogies (the dark trucks and the undersides of the wheels show under them), one headlamp low in the nose, a box for the line over the screen, two double doors on the right side only, two red lamps on the tail, a bow collector on its frame. Light blue (`paint`) to the windows' sills, cream (`second`) on the posts and the band over the windows, a grey roof with snow along it. No wheel parts. `tramSign` (uv, in the tram's frame): the board in the box and a small one at the tail, each the whole picture, u from the reader's left. | 15.4 × 2.5 × 3.3 (4.9 at the collector's bow; its ends at x ±7.70); bogies at ±3.6; the doors x 4.95 to 3.95 and 0.75 to −0.75, their step at 0.36; the bow touches the wire at (0.45, 4.9, 0). The boards 0.80 × 0.22 at (7.672, 2.60, 0) and 0.42 × 0.18 at (−7.632, 2.54, 0) | 626 / 950, 4 / 4 |
| `tramOld` | **Built.** An older two-axle tram: a saloon with four big windows a side under a lantern roof (a clerestory), a platform at each end with an open entrance on both sides and a step under each, the platforms glazed in front, a headlamp in the front dash and a red lamp in the rear one, the truck with its wheels and axle boxes, the motorman at his controller on the front platform (part of it), and a bow collector on a frame, as the photographs of Oslo's two-axle trams show (the first table had a pole). `paint` to the waist, `second` over it. No wheel parts. | 9.8 × 2.2 × 3.4 (4.9 at the bow; its ends at x ±4.90); axles at ±1.6; the saloon x ±2.60; the platforms' floor at 0.74; the entrances x 2.66 to 3.40 and −2.66 to −3.40, a step at 0.40; hitches at (±5.05, 0.52, 0); the bow touches the wire at (−0.65, 4.9, 0) | 682 / 700 |
| `tramTrailer` | **Built.** Its trailer: the same body a little shorter and lower, with no collector, no lamps and no motorman, its platforms open above the dash, a drawbar forward to the motor car. Coupled hitch to hitch, its origin is 9.70 behind the motor car's. | 9.0 × 2.2 × 3.2 (its ends at x ±4.50; the drawbar reaches 4.80); axles at ±1.5; the saloon x ±2.40; the entrances x 2.46 to 3.20 and −2.46 to −3.20; hitches at (±4.65, 0.52, 0) | 467 / 500 |
| `horse` | **Built.** A heavy draught horse in harness: a collar, a breeching round its quarters, blinkers, a dark red blanket with a pale border, black points and white feathered feet, a white blaze. Three parts with the same origin (the ground under its middle), facing +x: `horse` standing with its head down in the nosebag, `horseStepA` and `horseStepB` (the two halves of a walk, its head up, the nosebag slung at the collar's right). All `solid`. | 2.5 × 0.72 × 1.8 standing, 1.9 walking (x −1.15 to 1.34; the slung bag reaches z 0.48). Its hooves stand 2 to 3 cm into the snow | 392, 390, 390 / 420 each |
| `sledge` | **Built.** A long goods sledge: two runners turned up in front, three bunks, a floor with a board along each side, a seat and a footboard, the drayman on it (a peaked cap, a scarf, a leather apron over his knees; he is part of it), the reins from his hands over the horse's back to its collar, straight shafts to the horse's shoulders, a bell under each. The horse's origin goes at (3.45, 0, 0) on the sledge, the load's at (−0.50, 0.47, 0). | 3.56 × 1.28 × 1.71 with the drayman (x −1.76 to 1.80; the floor at 0.47, the side boards to 0.70, the runners 1.04 apart); the shafts reach to x 4.20, 2.40 forward of it | 386 / 420 |
| `sledgeBarrels` | **Built.** Six hooped barrels on their sides, two abreast, roped down, snow along their tops; origin the middle of the sledge's floor. What the sledge's side boards hide of them is left out: it is a load for the sledge and not for the ground. | 2.40 × 1.17 × 0.68 | 156 / 160 |
| `carSnowed` | **Built.** A parked car under a night's snow: the shape of `carSaloon` rounded off, in a drift that lies round its foot; its side windows, a strip of paint along each side (`paint`) and the tops of its tyres show. Origin as the car's. | 4.57 × 1.88 × 1.66 (x −2.42 to 2.15) | 138 / 140 |
| `carSnowedB` | **Built.** The same for `carPrewar`, with its windscreen swept clear. | 5.18 × 2.06 × 1.79 (x −2.82 to 2.36) | 154 / 160 |

`meta.driveCars` gives, for every vehicle: `part`, `size`, `front` and `rear` (x), the wheels (`wheel: { part, radius, width, at: [centres] }`, with `part: null` and no centres for what has none), the lamps (`lamps: { head, tail }`), the outline for collisions (`box: [min, max]`, and `boxes` where one box is too coarse: the lorry's cab and bed, the streamlined tram's middle and its narrow ends, the sledge and its horse), and for the limousine the door's hinge, the seat points of rider and driver, the plate's two places and the pennant's foot.

**The court's car, as built (M1).** `meta.driveCars.limo` is `{ parts: { body, glass, door, doorGlass, plate, pennant, rider, driver }, size, front, rear, wheelbase, track, wheel: { part, radius, width, at: [four centres] }, lamps: { head, fog, tail }, box: [min, max], door: { hinge, open, from, to, sill, top }, seats: { rider, driver, height }, steer, plates: { size, front, rear }, pennant: { foot, staff, cloth, squares }, exhaust, bonnet: { top, nose }, roof: { from, to } }`, every point in the car's frame. What differs from the first table, and why:

- **An open car with its top up, not a closed limousine.** The photographs show the A-1 as a four-door open car (a phaeton) with a boot: four side windows, a blind canvas quarter behind them and a small window in the back of the top, where the first table had a six-window body. Its top is tan canvas, which also gives the camera behind the car something other than black to look at.
- **The glass is two parts of its own** (`limoGlass`, `limoDoorGlass`). 7.2 wants the Princess's hat and the chauffeur's cap seen through the glass and the format has no see-through colours, so the windows are openings and the inside is modelled. From the chase camera the rear window shows the backs of both heads.
- **The riders are whole from the seat up**, not from the chest: with real windows and a door that opens, a chest that ends in nothing would show. Their origins are on the seat.
- **The door is 0.83 m long, not 1.05**: the car's rear door ends over the wheel arch.
- **A spare wheel in each front wing** (the table had one), **wide white walls** (it had a narrow band), fog lamps, spot lamps and mirrors: as the photographs show.
- **What the photographs show and the model does not:** the staff of the standard stands at the bonnet's nose on the car, and here on the right front wing as the table has it (from behind, the wing is where it is seen); the car's wheelbase is longer (3.56 m, the car 5.6 m) than the table's 3.35 and 5.45, which are kept; the red emblem on the nose and the script on the spare covers are left off (no maker's badge); the grille's bars are 13 a side, far fewer than the car's; the top's bows and stitching, the door's hinges and the wipers are not modelled. No snow lies on it but a dusting on the canvas: it has just left the Palace's garage.

**The traffic, as built (M3).** The file is 38 parts, 12,180 triangles, 303 kB; the M1 parts are byte for byte what they were. `meta.driveCars` has an entry for each of `carSaloon`, `carRound`, `carUpright`, `carPrewar` (with `wheelbase`, `track`, and on `carPrewar` `taxiSign: { part, at, size }`); `van` (`parts: { panel, doors, doorsOpen }`, `doors: { at, half, foot, top, open, reach }`, `panel: { from, to, foot, top }`); `lorry` (six wheel centres, `boxes`, `bed: { at, size, boards, loads }`); `bus` (six wheel centres, `parts: { sign }`, `door: { from, to, side, step }`); `tramNew` (`parts: { sign }`, `bogies`, `gauge`, `collector: { at, top, width }`, `doors: [{ from, to, side, step }]`, `boxes`); `tramOld` and `tramTrailer` (`axles`, `gauge`, `platform`, `doors`, `hitch: { front, rear }`, and on the motor car `collector` and `trailer`); `horse` (`steps`, `step`); `sledge` (`shafts`, `runners`, `floor: { at, size }`, `load`, `horse: { at, part, steps }`, `boxes`); `carSnowed` and `carSnowedB` (`of`, `box`); and `tints`, the colours the check pictures were made in (`cars`, `van` and `lorry` as lists for `paint`; `bus` and `tram` as `{ paint, second }`). Every point is in the vehicle's own frame. `stand()` in `drive_cars.py` puts a vehicle together from its entry, as the code should. What differs from the first table, and why:

- **Three wheels, not two.** `wheelMid` (radius 0.35) is new, for `carPrewar` and the van: on the small cars' wheels a large pre-war saloon looked like a toy. The lorry and the bus have twin rear wheels, so six centres each.
- **The van's open doors are a part** (`vanDoorsOpen`), not a rotation: two leaves on two hinges would be two parts and two pivots. The code draws `vanDoors` or `vanDoorsOpen`; behind the open ones the inside of the box is modelled.
- **The taxi's sign lies across the car** (0.12 long, 0.40 wide), where the first table had it lengthwise: the camera behind a taxi reads it.
- **The trams stand on their rails and have no wheel parts.** Their trucks and what shows of their wheels are modelled dark on the body; `wheel.at` is empty for them, as for the horse, the sledge and the cars under snow.
- **The old tram's collector is a bow on a frame, not a pole,** with its top at 4.9 like the streamlined tram's: the photographs of Oslo's two-axle trams show bows, and one wire height serves both. Its platforms are glazed in front and open at the sides, the trailer's open all round. A motorman stands on the motor car's front platform, because the camera sees onto it through the entrance as the car goes by.
- **The bus and the trams are two colours:** `paint` to the waist or the windows' sills, `second` over it (in the check pictures the bus is red and cream, the trams light blue and cream).
- **The horse is 2.5 m long with its tail** (the table had 2.4) and all `solid`. It stands with its head down in the nosebag and walks with its head up, so the standing part is lower. `step`, 0.85 m, is how far it goes on the road between one walking pose and the other.
- **The sledge is 1.28 wide and 1.71 high with its drayman** (the table had 1.4 and 1.6): the barrels lie between side boards that hide their undersides. The reins are the sledge's and end where the horse's collar is, in every pose: the horse must stand at `sledge.horse.at`.
- **The loads:** the standing barrels fill 2.1 m of the bed's 3.3, at the cab's end; the lying ones are 0.68 high (the table had 0.8), two abreast between the sledge's boards.
- **The cars under snow are bigger than the cars** (4.57 × 1.88 and 5.18 × 2.06): the drift lies round them.
- **Plates are blank and nobody sits in the traffic.** Every vehicle but the limousine carries a plain light plate; the glass is dark panes (the format has no see-through colours), and the only people are the drayman and the old tram's motorman. No vehicle has a maker's name or badge and none copies one make: each is the general shape of its kind in Oslo around 1950.
- **What lies on a skin** (the posts between windows, doors, plates) stands 4 to 12 mm off it on the cars and 2 cm on the bus's posts and on the trams, which are seen from further away. With the camera's near plane at 0.3 m a 24-bit depth buffer still tells 2 cm apart at 200 m and 4 mm at 100 m; a nearer plane makes them flicker sooner.
- **What the photographs show and the models do not:** the streamlined tram's nose and tail are rounded, with curved glass, and here they are seven flat sections each; no door opens (the people who step down from a tram are placed by `doors`); mirrors, wipers, hand rails, the old tram's number and destination boards and the netting under its platforms are not modelled; the lantern roof's small panes are one dark strip; the horse's mane and tail are single shapes and it has no traces (the shafts are the sledge's).

The check pictures show each vehicle on its wheels from the front quarter, the side, the rear quarter and above; the limousine also with the door open, and beside a `carSaloon` and a man for scale. The traffic is also looked at in the street from where the chase camera sits: behind a van, a lorry and a sledge, a bus and the old tram with its trailer coming the other way, beside both trams.

### 10.2 `drive-town.vgm` (`drive_town.py`)

**A front's frame:** the origin at the middle of its foot on the pavement's back line; it faces **+z** (the street); x runs along the street; the house reaches 11 m back (−z) with its roof, both side walls and its back, so a corner shows no hole. Plaster is `paint` in a light shade (the code's tint is the colour), its ornament lighter and its ground floor darker in the same tint; stone, brick, woodwork, glass, iron and snow are `solid`; curtains and blinds `second`. A window is a surround with its panes in it (a top light over two casements on the old blocks, a wide pane and a narrow one on the functionalist ones); about one in six has a lit, warm pane, three in ten a blind or a curtain. Snow lies on sills, courses, cornices, roofs and chimneys. The ground floor of every front has plain windows and a door: shops are laid over it.

| Part | What | Size (wide × high to the cornice) | Budget |
| --- | --- | --- | --- |
| `frontA` | **Built.** An 1890s apartment block, four storeys (floors at 4.4, 8.2 and 12.0), six windows a floor: a rusticated ground floor with the street door, pediments over the first floor's windows and straight heads over the second's, a sill course under every row, two iron balconies, a heavy cornice, a pitched roof with three gabled dormers and two chimneys | 16 × 16.5 (ridge 20.1, chimneys to 21.6) | 365 / 420 |
| `frontB` | **Built.** The same family, five storeys, seven windows a floor: two shallow bays (0.6 proud) through three floors with a balcony on top of each, three balconies with iron rails between them, four dormers | 20 × 19.5 (ridge 22.9) | 506 / 520 |
| `frontC` | **Built.** Four storeys in bare red brick with a pale band at every row of window heads, white frames, snow on the sills, a plastered ground floor (`paint`), three chimneys, plain | 14 × 15.5 (ridge 18.7) | 228 / 320 |
| `frontD` | **Built.** Five storeys, six windows a floor, two balconies; a gateway through it to the yard from x 2.75 to 5.95, 3.6 high, open right through the 11 m of house (walls and a ceiling in the passage, both leaves standing open) | 18 × 19 (ridge 22.6) | 431 / 460 |
| `frontE` | **Built.** Four storeys, eight windows a floor, under a mansard roof (slate below the break, snow above) with four dormers; the middle 5.9 m stands 0.4 forward under a stepped gable with a round window | 22 × 16 (gable to 20.3) | 485 / 500 |
| `frontCorner` | **Built.** A corner block: two fronts of 16 m at a right angle. **Origin at the foot of the corner; one front runs along +x and looks out along −z, the other runs along +z and looks out along −x; the house fills the +x, +z quarter** (11 m deep, the yard's side closed). The corner is cut off at the ground, 2.1 m back along each front, for a shop's door; above it a round bay (radius 1.95, overhanging the origin by 1.0 m from 4.4 m up) on a corbel, with three windows a floor, its own cornice, a slate dome under snow and a spire. One roof over the L, hipped at the corner, four dormers, four chimneys. | 16 + 16 × 17, the spire to 26 | 766 / 800 |
| `frontFunkA` | **Built.** 1930s functionalism, five storeys: smooth plaster, four wide windows a floor joined into a band, a coping and a flat roof under snow, a rounded stair tower (3.5 wide, 1.3 proud, 16.9 high) with a strip of glass up it and the door at its foot | 18 × 16 | 226 / 300 |
| `frontFunkB` | **Built.** The same, six storeys: two columns of balconies with plastered fronts and rounded outer ends (1.15 proud), a door under a thin canopy | 24 × 19 | 370 / 380 |
| `shopA`, `shopB`, `shopC` | **Built.** A shop front to lay over a ground floor, origin as a front's: piers, a fascia for the sign under a ledge of snow, windows set back over a plinth with goods on a shelf behind the glass, a door set back over a step. The painted woodwork is `second` (the code's tint: dark green, oxblood, navy, brown, grey). `shopA`: one large window and a door, lit; `shopB`: two windows with a door between, unlit; `shopC`: two windows and the door at its end (for the house at a corner), a rolled awning under snow, lit. | 8 × 3.8 (the snow to 3.96), 0.25 proud of the wall (its ledge 0.41) | 74, 90, 108 / 110 each |
| `shopSign` | **Built.** A sign board, origin at its middle, looking along +z (uv 0 to 1 across and up; the code paints the name). Its place on a shop is `meta.driveTown.shop.sign`. | 6.0 × 0.7 | 2 / 2 |
| `clockBracket` | **Built.** A watchmaker's clock on a house wall: a drum with a dial to each side, hung under an iron arm that a stay and a brace hold, a strut to the wall, a drop under the drum, snow on the drum and along the arm. **Origin on the wall at the height of the dials' centre; the wall looks along +z; the dials look along +x and −x** (up the street and down it). The drum's own faces are the dial's colour (`clock.paper`) out to its rim. | The drum 0.8 across and 0.32 thick, its centre 0.7 out from the wall, so the clock reaches 1.09 out. With the drop under the drum and the plate on the wall it goes from 0.57 under the origin to 1.19 over it. | 86 / 90 |
| `villa` | **Built.** A Homansbyen villa of the 1860s in plastered brick on a stone foot: two tall storeys (floors at 1.0 and 5.0), round-headed windows upstairs, a tower at the left end of the front a storey higher than the eaves under its own low roof, a glazed veranda with the upper floor's balcony on its roof and steps down to the garden, a low hipped roof with deep eaves, two chimneys. **A front's frame, at the house's own street wall:** the origin at the middle of the foot of that wall, it faces +z, the house reaches back along −z. Plaster is `paint` (`tints.villas`), blinds and curtains `second` (`tints.blinds`). | 13.0 × 11.0, eaves at 9.5 (ridge 12.0, chimneys to 13.35). The tower (x −6.5 to −2.3) stands 0.9 forward and reaches 14.2. The veranda (x 0.9 to 6.3) stands 2.2 forward, its balcony at 4.4; the steps (x 3.6) reach z 3.44. With its eaves the box is x ±7.07, z −11.57 to 3.44. | 377 / 380 |
| `villaB` | **Built.** A wooden villa in the Swiss style on a stone foot: board walls, white corner boards and window frames, two storeys (floors at 0.9 and 4.5), a pitched roof with wide overhangs and carved bargeboards, a gabled wing forward of the front with a finial, a glazed porch in the angle beside it with coloured top lights and steps down to the garden, two chimneys. The same frame as `villa`. The boards are `paint`, blinds and curtains `second`. | 11.0 × 10.0, eaves at 8.0 (ridge 11.1, chimneys to 12.4). The wing (x −4.6 to −0.4) stands 1.4 forward, the porch (x −0.4 to 3.6) 2.0; the steps (x 1.6) reach z 2.86. With its roof the box is x ±6.02, z −10.67 to 2.86. | 336 / 340 |
| `fencePicket` | **Built.** One section of a garden's picket fence: twelve pointed pales on two rails over a low stone foot, snow lying on the foot. Origin at the middle of its foot; it runs along x; the street is on its **+z** side. Pales and rails are `second` (`tints.fences`: dark green, oxblood, navy, brown, grey). The pales are single sheets: draw both sides. | 3.0 long, 1.3 high; the foot 0.35 high and 0.26 thick | 44 / 44 |
| `gatePost` | **Built.** A pair of granite gate posts under caps of snow, and an iron gate in two leaves standing open into the garden. Origin midway between the posts on the fence's line; the street on **+z**, the leaves swing into −z. The leaves are flat ironwork: draw both sides. | 3.4 between the posts, each 0.55 square: 4.5 over all. Posts 1.62, their snow to 1.9. A leaf is 1.66 long and stands open 96°; the leaves reach z −1.77. | 52 / 60 |
| `treeLinden` | **Built.** A linden of an avenue in winter: a straight stem in a tall guard of five iron bars and two hoops, five pruned limbs that end in knuckles, a broom of long shoots from every knuckle and the leader, snow along the limbs' tops and in the fork. Origin on the ground under the stem. Twigs are slivers and the guard's bars are flat: draw both sides. | 9.0 high, 5.9 across. Stem radius 0.17, forking at 3.0. The guard: radius 0.27 at the ground, 0.36 at its top, 1.95 high. | 160 / 160 |
| `treePark` | **Built.** A big old tree of a park in winter: a thick stem that divides into three great limbs and a leader, nine boughs, twigs at their ends and along them, snow along the great limbs' tops and in the fork. Origin on the ground under the stem. Draw both sides. | 14.0 high, 10.4 × 10.8 across. The stem's radius is 0.6 at the ground and 0.46 at 0.9 m; it forks at 3.4. | 218 / 220 |
| `lampPost` | **Built.** A cast-iron post in dark green on the kerb: a fluted foot, a slender shaft, a swan's neck out over the street (−z) with a hooded lamp hanging from it, snow on the hood. The globe (radius 0.19, centre (0, 4.22, −0.8)) is `lampGlobe`, a part of its own in the post's frame, to draw unlit and bright. | 5.2 high, 1.07 out over the street | 53 / 60 + 24 / 24 |
| `lampSpan` | **Built.** A lamp hung in the middle of a wire across the street: a wide enamelled shade under snow, a globe under it; origin on the road under the lamp; the wire is the code's | lamp from 6.5 to 7.0 | 23 / 24 |
| `tramPole` | **Built.** A steel pole on the kerb with a bracket arm over the track (−z), a stay to hold it, and a hanger where the contact wire goes, at (0, 6.3, −3.0); the wires are the code's | 7.5 high, arm 3.2 | 38 / 40 |
| `tramStop` | **Built.** A tram stop on the kerb: a steel post with a blue enamel plate set across the pavement, so that it is read from both ways along the street (a white strip on it where the stop's name is, no words), a frame with the timetable on the post's pavement side, and a short bench under snow. Origin at the post's foot; **the street is on −z**; the plate, the frame and the bench are on +z. | 2.6 high. The plate 0.56 × 0.42, from 2.08 to 2.5 up. The bench from x 0.5 to 1.8, z 0.4 to 0.78, its seat at 0.52. | 38 / 40 |
| `kiosk` | **Built.** A newspaper kiosk, **eight-sided** (10.2 said round): a stone step, a panelled foot, glass all round with the papers hung in it, slender posts that carry a wide roof, a low dome under snow with a copper spike. The hatch, lit, looks along **+z** over a shelf; the door is at the back; two placards lean at its foot beside the hatch (dark bars for the headlines, no words). Origin on the ground under its middle. The painted woodwork is `second` (`tints.woodwork`). | 2.4 across the corners of its step and roof (2.24 across the flats), 3.6 to the spike's tip. The body is 1.9 across the corners; the roof's edge is at 2.78 to 2.93. | 237 / 240 |
| `phoneBox` | **Built.** A red telephone box of the 1930s: steel, narrow, a flat roof that stands out a little under its snow, glass in small panes (three by four) on three sides over panels with louvres, a plain back, a white band on every side where the lettering is (no words), a concrete foot. Origin on the ground under its middle; the door looks along **+z**. | 1.0 × 1.0 × 2.3 | 104 / 110 |
| `postBox` | **Built.** A red post box for a wall: a canted top under snow, the slot, a gold horn under a crown, a white plate for the hours (no words). **Origin at the middle of its back, on the wall; it looks along +z.** Hang it with its origin 1.35 up (`postBox.hang`). | 0.4 × 0.6, 0.22 deep | 26 / 30 |
| `sandBox` | **Built.** A wooden box of sand on the pavement, open, its top sloping to the front, the sand heaped in it with snow on two sides of the heap, a shovel standing in the sand. Origin on the ground under its middle; it lies along x, its low side to **+z**. | 1.2 × 0.7; 0.8 high at the back, 0.62 at the front; the sand to 0.86, the shovel to 1.48 | 38 / 40 |
| `snowBankA`, `snowBankB` | **Built.** A section of hand-shovelled bank, uneven, grey with sand at the foot on the street's side; origin at the middle of its foot; both ends are the same cross-section (0.62 high), so sections join in any order. The street is on its −z side. | 3.0 long, 1.3 wide, 0.7 and 0.9 high | 40, 40 / 44 each |
| `snowBankEnd`, `snowBankEndB` | **Built.** A rounded end for a bank at a gap. It joins a section at its origin: `snowBankEnd` runs out along +x, `snowBankEndB` (new) along −x, both with the street on −z, so both sides of a gap are closed without mirroring a part. | 1.4 long | 28, 28 / 28 each |
| `snowHeap` | **Built.** A heap of cleared snow (the middle of St. Olavs plass takes five) | 5 across, 2.2 high | 63 / 70 |
| `trestle` | **Built.** A wooden trestle barrier: a board in red and white on two pairs of legs, snow on it; it runs along x | 2.4 long, 1.0 high | 34 / 50 |
| `ropePost` | **Built.** A square post for the crowd's rope, painted red, a cap of snow on it. Origin at its foot. The rope is the code's: it goes round the post at `ropePost.rope`, 0.96 up. | 1.1 high, 0.078 square | 12 / 12 |
| `streetBanner` | **Built.** A banner across a street: one sheet of 8 × 5 squares, bellied a little and sagging in the middle (uv; the code paints the rings and "VELKOMMEN TIL OSLO", moves it, and draws its two ropes); origin on the road under its middle; it hangs across x and looks along +z, so it is turned −90° to face a car coming along +x. Draw both sides. | cloth 7.0 × 1.2, its foot at 5.6 | 80 / 80 |
| `garland` | **Built.** A swag of fir with a red bow, snow along its top, to hang between two points 6 m apart on a wall that looks along +z; origin midway between the points, at their height | 6.0 long, sag 0.7 (the bow's tails to −1.25) | 60 / 60 |
| `wallFlag` | **Built.** A Norwegian flag on a staff that slants 38° up and out from a house wall (+z), frozen in a light wind along the street; origin at the staff's foot on the wall; the cloth (1.44 × 1.05) hangs from the outer end, the colours its own. Draw both sides. | staff 2.6; it reaches 2.2 out and 1.66 up | 59 / 60 |
| `runner` | **Built.** The red runner at the stadium's door: carpet rolled out on the snow, rucked in two places, snow trodden in over its edges in two places. Origin on the ground at its middle; it lies along x. | 9.0 × 1.8. It lies 0.03 over the ground, the rucks to 0.09; the snow reaches 0.12 past its edges. | 16 / 16 |
| `clockFace` | **Built.** The clock's two dials, a part of its own in `clockBracket`'s frame: a square to each side, 3 cm proud of the drum (uv 0 to 1 across and up, each read from its own side; the code paints the dial and turns the hands). | two squares of 0.56, their centres at (±0.19, 0, 0.7) | 4 / 4 |
| `yardWoodpile` | **Built (a yard extra).** A winter's wood: split birch stacked a metre high, the logs' ends to both long sides as wedges of pale wood, a thick cap of snow. Origin on the ground under its middle; it lies along x. | the stack 2.4 × 0.6 × 1.02; with its snow 2.48 × 0.7 × 1.3 | 58 / 60 |
| `washLine` | **Built (a yard extra).** A washing line: two posts with a crossbar each, two lines between them, a prop under one, and three sheets on them that have frozen stiff as the wind left them (blown towards +z). Origin on the ground midway between the posts; it runs along x. Posts, lines and sheets are single faces: draw both sides. | the posts 5.0 apart and 2.0 high, the lines at z ±0.38; with the sheets and the prop it reaches z −0.45 to 0.91 | 52 / 60 |
| `finishBanner` | **Built.** The banner over the line, as `streetBanner` but of 9 × 5 squares (uv; the code paints "BISLETT") | cloth 10.0 × 1.3, its foot at 5.8 | 90 / 90 |

`meta.driveTown` gives every front's width, cornice height and depth, the places on each front where a shop, a sign, a flag, a garland or a clock may be put, the gateway's opening on `frontD` and `lmBrewery`, the Palace's steps (where the car waits and where the Princess starts), and the clocks' centres and radii.

**The street kit, as built (M2).** `meta.driveTown` so far is `{ fronts: { <name>: { width (the corner: wing, cut, faces, bay), cornice, top, depth, floors, door, gate: { from, to, height, through }, shops, flags, garlands, clock } }, tints: { fronts, blinds, woodwork }, shop: { width, height, proud, sign, signSize, parts }, bank: { length, width, join, end, heights, street, ends }, heap, lamp: { post: { height, globe, radius, street }, span }, tramPole: { height, arm, wire, street }, banners: { <name>: { cloth, foot, squares } }, garland, flag, bothSides }`. Every place on a front is `{ at: [x, y, z], turn }` in the front's frame: where the thing's origin goes and the `rotation.y` (degrees) that lays it on that wall, so the corner block's two fronts are used like any other. `top` is the highest point (a chimney, the spire). What differs from the first table, and what the code needs to know:

- **Nothing on a wall is cut into it.** A surround lies 6 cm proud of the wall, its panes 5 cm proud of that, a sill's snow before them; a shop's glass lies 16 cm proud, before everything on the ground floor behind it. The depth buffer has to tell 5 cm apart at 350 m: a near plane of 0.3 m or more does, a logarithmic depth buffer does.
- **Snow on a ledge is drawn as its edge**, a white strip that the street sees from below, not only as a top that nobody under it can see. Roofs are white all over; a pitched roof is hidden from the pavement opposite by its cornice, so from the street a house ends in its cornice, its dormers' gables and, at a street's end, its roof and chimneys.
- **A second bank end** (`snowBankEndB`), so a gap is closed at both sides without mirroring.
- **The corner block looks out along −z and −x** (the first table said only that its fronts run along +x and +z). Laid at a street corner with `rotation.y` 0 it stands in the +x, +z quarter.
- **Shops are lit or not by part**, not by a flag: `shopA` and `shopC` have a lit display, `shopB` a dark one.
- **What the photographs show and the kit does not:** the fronts of Pilestredet and Bogstadveien carry far more ornament than a budget of 300 to 800 triangles holds (pilasters, quoins, carved spandrels, arched heads, iron lace on the balconies: here an iron balcony is a dark screen); shop windows carry painted lettering on the glass and awnings out in summer; gable walls carry painted advertisements; the backs of the houses are blank walls.

The check pictures: every part alone; a street of 60 m built from the kit with banks, lamps, a tram and people in it, seen from the chase camera's height; Slottsplassen; the University from Karl Johans gate; St. Olavs plass from above and from the car.

**The rest of the town's kit, as built** (from `vikersund-gp/models/DRIVE-TOWN-KIT.md`, which has the frames and what the code needs to know in full): 17 parts after the street kit's 26, so `drive-town.vgm` is 43 parts, 6,169 triangles, 211,936 bytes, the street kit's parts byte for byte as they were. `meta.driveTown` gained `villas` (each with its `footprint` and `garden`: the plot, the fence's line `fence` 7.0 or 6.5 m before the house's wall, the `gate` and the fence `sections`, all `{ at, turn }` in the villa's frame), `fence`, `gate`, `trees` (`hit`: the radius the car hits), `clock` (the dials' `centres` and `radius`, the `paper` colour), `tramStop`, `kiosk`, `phoneBox`, `postBox` (`hang` 1.35), `sandBox`, `ropePost` (`rope` 0.96), `runner`, `yardWoodpile`, `washLine`, `tints.villas`, `tints.fences`, and five more names in `bothSides` (`fencePicket`, `gatePost`, `treeLinden`, `treePark`, `washLine`). Three things for the code: **no clock is hung at `fronts.frontB.clock` or `fronts.frontE.clock`** (a balcony is in the way of both; the game leaves those two out); **`clockFace` is the watchmaker's pair of dials only** (the University's clock is `lmClockFace`, 10.4); and **the yard behind `frontD`'s gateway is not seen from the chase camera** (the passage is too long for the angle), so the yard extras earn their triangles only where a camera looks along the passage.

### 10.3 `drive-people.vgm` (`drive_people.py`)

A person is drawn forty at a time, so each is small. **A person's frame:** +x the way he faces, +y up, origin on the ground between the feet. Coat `paint`, hat and scarf `second`, both in a light shade so the game's tint is the colour; faces, hands, boots and things carried are `solid`. Every walker comes in **five poses under the same origin**: `…StepA` and `…StepB` (the two halves of a walk), `…Look` (stopped, turned to look over the shoulder), `…Leap` (in the air, sideways to his left, arms thrown up, one knee up) and `…Down` (sitting in the snow, legs out, one arm raised in a fist).

**Built** (M3 of the people; `vikersund-gp/models/DRIVE-PEOPLE.md` has every part, the meta's fields and what differs): 38 parts, 4,583 triangles, 132,956 bytes, every part inside its budget, the same bytes on a second build.

| Part | What | Triangles | Budget | Height |
| --- | --- | --- | --- | --- |
| `pedManStepA`, `StepB`, `Look` | A man in a long overcoat and a felt hat, a briefcase in his right hand | 129 each | 130 | 1.80 standing (`Look`), 1.74 in a stride |
| `pedManLeap` | In the air, the briefcase thrown up | 130 | 130 | to 2.48 |
| `pedManDown` | Sitting, bareheaded, the briefcase beside him | 111 | 130 | 1.17 (the fist) |
| `pedWomanStepA`, `StepB`, `Look` | A woman in a long coat with a fur collar, a headscarf, a net bag of parcels in her left hand | 127 each | 130 | 1.68 standing, 1.62 in a stride |
| `pedWomanLeap`, `pedWomanDown` | The bag flying; the bag on its side in the snow | 129 each | 130 | to 2.09; 1.14 |
| `pedYouthStepA`, `StepB`, `Look` | A youth in an anorak and a tasselled cap, skis and poles on his right shoulder | 143 each | 150 | 1.76 himself, the skis to 2.28 |
| `pedYouthLeap`, `pedYouthDown` | The skis trailing from his right hand; the skis under him | 141, 143 | 150 | to 2.32; 1.14 |
| `pedBoyStepA`, `StepB`, `Look`, `Leap`, `Down` | A boy in a short jacket and a cap with ear flaps, a hand back for the sled's string | 110 each | 110 | 1.30 standing, 1.26 in a stride |
| `sledSmall` | A child's wooden sled, red sides | 28 | 30 | 0.9 long, 0.2 high |
| `pedHat` | The man's felt hat alone | 15 | 16 | 0.33 across |
| `kickRider` | The woman on a kicksled, both feet on the runners, a bag on the seat | 187 | 190 | 1.66; the sled 1.9 long |
| `kickRiderPush` | Pushing off with one leg | 187 | 190 | 1.63 |
| `kicksled` | The kicksled alone, tipped on its side | 58 | 60 | 1.9 long |
| `constable` | A constable: a long dark greatcoat, two rows of buttons, a belt, a fur cap with a badge. No arms | 166 | 190 | 1.85 |
| `constableArm` | An arm, a white gauntlet, the hand flat. Origin at the shoulder | 40 | 44 | 0.76 long |
| `constableArmSalute` | **Not in 10.3.** A right arm bent to the cap. Origin at the shoulder | 40 | 44 (assumed) | |
| `constableStand` | His stand, black and white | 38 | 40 | 1.2 across, 0.5 high |
| `guardsman` | A guardsman at his post: greatcoat, belt, a round black hat with a plume on its right, the rifle on his left shoulder | 160 | 160 | 1.86 himself, the rifle to 2.01 |
| `guardsmanStepA`, `StepB` | Marching | 160 each | 160 | 1.79, the rifle to 1.95 |
| `guardsmanLeap`, `guardsmanDown` | The rifle out to the side in his left hand; the rifle in the snow | 158, 146 | 160 | to 2.23; 1.20 |
| `digger` | A man bent over a snow shovel, the blade on the ground ahead of him | 140 | 140 | 1.51 |
| `diggerUp` | Straightened, a hand on the shovel, looking | 134 | 140 | 1.71 |
| `chauffeur` | The chauffeur standing, as `limoDriver` dressed. His left arm is part of him, his right is not | 196 | 200 | 1.80 |
| `chauffeurArm` | His right arm, a brown glove, the hand flat. Origin at the shoulder | 40 | 40 | 0.75 long |
| `princessWalk…` | Not built, as planned: the standing Princess is `skPrincess` (7.4), in `skate-people.vgm`. In the car she is `limoRider`. | 0 | 0 | |

What differs from the plan, and what the code does about it: **`Leap` parts are modelled in the air and to the figure's left** (lowest point 0.22, jumping toward −z): the game turns each so that its left points at the bank he makes for, which puts him face or back to the driver, and the stand-ins' own lift and tilt are gone. **`Down` parts sit upright**: not tipped. **`Look` is over the right shoulder.** **The salute is a part of its own, `constableArmSalute`**, put on the right shoulder unturned in place of `constableArm`; the arm's other signs are turns (`constable.arm.signs`, three.js degrees, order XYZ). **The constable stands at y = 0.30 in his `constableStand`**, a tub, not a platform with a rail. **The uniforms are not tinted**; the townspeople take `paint` (coat) and `second` (hat, scarf). `pedManDown` is bareheaded: his hat is `pedHat`, which the game lays on the snow beside him.

`meta.drivePeople` gives each figure's height and the radius it is hit by, the constable's shoulders, the chauffeur's shoulder and the hand's place, the sled's string.

The check pictures: every figure in every pose from the front quarter and the side; the five poses of one walker in a row; a constable pointing, stopping and saluting; a group on a street beside `limoBody` for scale.

### 10.4 `drive-landmarks.vgm` (`drive_landmarks.py`)

**A file of its own** (the plan had the landmarks in `drive-town.vgm`): when the modelling was split over four sessions the landmarks went to one of them, which wrote `drive_landmarks.py`, `drive-landmarks.vgm` with `meta.driveLandmarks`, and the one line for `--only drive-landmarks` in `build.py`. It imports its helpers from `drive_town.py`. The world reads it as a fourth model file. `vikersund-gp/models/DRIVE-LANDMARKS.md` has the photographs worked from, every meta field and what was left undone. **Built:** eleven parts, 5,639 triangles, 172.3 kB, the same bytes on a second build.

A landmark's frame is a front's: the origin at the middle of its foot on the pavement's back line, it looks along +z (the street), x along the street. Plaster is `paint` (`meta.driveLandmarks.tints`); no landmark uses `second`. `meta.driveLandmarks.parts.<name>` has `width`, `depth`, `height`, `top` and a collision `outline` for every part, and each its own places (the Palace's arcade, steps and `carWaits`; the terrace's `radius`; the University's `wings`; the brewery's `gateway` and `chimney`; the ring's `centre`).

| Part | Triangles (ceiling) | What it is, and its frame |
| --- | --- | --- |
| `lmPalace` | 1,125 (1,140) | The Palace's front to Slottsplassen, 100 m, 18 m deep. The origin is the middle of the main wall's foot; the arcade under the columns stands 6.4 m forward of it, the end pavilions 0.8 m. |
| `lmPalaceTerrace` | 160 (160) | The half ring of balustrade round the statue at the square's east end, two lamp standards, six steps down the hill. The origin is the half ring's middle (where the statue stands); the steps go down along +z. Radius 30 m. |
| `lmStatue` | 347 (360) | Karl Johan on horseback. The origin is the middle of the plinth's foot; he rides along +z (away from the Palace). 10.5 m high. |
| `lmUniversity` | 900 (900) | The University's middle building: the temple front, a wing to each side, two statues before the wings. 60 m wide, 18 m deep; the porch and steps come 8.6 m forward of the wings' wall. |
| `lmUniversityWing` | 297 (300) | One of the two side buildings, built as the west one: its end (30 m) to the street on +z, its long side (45 m) with the pedimented middle and three doors on +x, towards the square. Mirror it in x for the east one. |
| `lmClockFace` | 2 (4) | The University's clock: a square dial of 1.8 m, in `lmUniversityWing`'s frame (it goes where the west building goes, not mirrored). uv 0–1 across the square, twelve o'clock at v = 1: the code paints the dial and turns the hands. |
| `lmTheatre` | 791 (800) | Nationaltheatret. Its long north side (46 m) is on +z, towards Karl Johans gate; the main front with the columns looks along −x; the stage house is at +x. 24 m deep. Two statues stand before the main front, at x = −32. |
| `lmGallery` | 510 (520) | The National Gallery from Universitetsgata, 50 m, 14 m deep; the middle stands 1.2 m forward and the steps 3.4 m. |
| `lmHospital` | 480 (480) | The old Rikshospitalet's wall on Pilestredet, 60 m: the wall, the gate (shut), the lodge, a ward pavilion 9 m behind the wall, three bare trees. Built to be seen from the street side only: the wall, the lodge and the pavilion have no backs. |
| `lmBrewery` | 619 (700) | The brewery on Pilestredet, 70 m, 12 m deep, the chimney 21 m behind the street wall. |
| `lmSquareRing` | 408 (420) | One sixth of St. Olavs plass's ring of fronts: six flat stretches of 10° on a radius of 26 m. The origin is the middle of the arc's foot; the place's centre is at (0, 0, 26). Six pieces turned 60° apart close the ring. |

What differs from the plan's rows (which were in 10.2): **the Palace has no steps** (`steps.treads` 0): the arcade under the columns is an open carriage porch with the main door inside it, so the meta says where the Princess starts (the door), the arch she walks out through, and where the car waits (10 m before the middle arch); **the steps and the balustrade are at the square's far end**, round the statue: the extra part `lmPalaceTerrace` (radius 30 m, steps down the hill), paid for out of the Palace's budget; **the University's clock is not in its pediment** (which holds bronze figures) but in a window of the west side building's end: `lmClockFace`, a square the code paints a dial on; **the side buildings' pediments face the University's square**, not the street; **Nationaltheatret's column front faces −x** (east, down the street), its long north side is to Karl Johans gate; **the hospital has no backs** and is to be seen from the street only; **St. Olavs plass's old fronts are three storeys, 15 m**, not five and 19; the statue's die is 2.9 m wide; the Palace's pediment is 26.05 m high. No landmark carries lettering.

**Placed in the game (as built):** `drive-town.js`'s `landmarks(T, meta)` sets each where 4.2 puts it, turned to its street, and moves it along (and back) until its outline is clear of every street by 0.8 m; the check (`check.mjs`, 10.4) asks that every one finds a place, that none comes nearer a kerb than 0.5 m, and that the brewery's gateway is where its lorry backs out. As placed: **the Palace** faces down the route with its main wall 50 m behind the start (Slottsplassen's paving runs 30 m behind the start, so the car waits at the foot of the square, not 10 m from the arch, and faces down the hill, not along the front: the route's start is the route's); **the terrace and the statue** 47 m to the left of the route at 50 m, where the half ring clears the way down; **the University** with its wings' ends on Karl Johans gate's pavement at 223 and 317 m and the middle building 49 m back, the clock on the west wing; **Nationaltheatret** on the right at 180 m; **the National Gallery** on the left of Universitetsgata at 460 m; **the hospital's wall** on the right of the lower Pilestredet at 844 m; **the brewery** on the right of the upper Pilestredet with its gateway at 1,422 m, where the lorry backs out; **St. Olavs plass's ring**: 4 of its 6 pieces, the two others standing where streets leave the place (the stand-in fronts fill there). Fronts and trees keep out of every landmark's outline. A landmark that found no place would be drawn as its stand-in.

### 10.5 Fitted into the game (as built)

`drive-world.js` reads the four files and draws each part where its stand-in was; each falls back to its stand-in when its file or part is missing, and `?models=0` keeps every stand-in.

- **The town's kit:** the fronts (`frontA` to `frontE`, `frontFunkA`, `frontFunkB`, picked at random, tinted from `tints.fronts` and `tints.blinds`) stand with their foot on the pavement's back line in blocks along every street that has houses; shops on the ground floors of the busy streets (`tints.woodwork`); five watchmaker's clocks at most, never on `frontB` or `frontE`, their dials showing the run's time like the University's; Homansbyen's villas (`villa`, `villaB`, `tints.villas`) in their gardens behind picket fences on the pavement's back line with an open gate, a park tree behind; lindens along Slottsbakken and in Studenterlunden with park trees behind them, each turned its own way; lamp posts with their globes; the snow heaps on St. Olavs plass; the red runner at the stadium's door. The fronts, villas, trees and lamps are merged into one mesh for each 60 m of route; the kit's flat pieces are drawn from both sides.
- **The rest of the kit, placed (7.3, D5's dressing).** Nothing new stands where the car can reach: every piece is on a pavement behind the bank's line, or overhead, so no hit is added and the scripted runs are unchanged.
  - **Banks:** `snowBankA` and `snowBankB` in 3 m sections along every kerb where the route has banks (the collision line is their foot, as with the ribbons they replace), closed by `snowBankEnd` and `snowBankEndB`; five `snowHeap` on St. Olavs plass.
  - **Cross streets:** an open mouth at each crossing (Kristian Augusts gate, Holbergs plass), where the cross traffic comes out, and two side streets shut by the bank and three `trestle`s (Universitetsgata at 540 m on the right, Welhavens gate at 1,097 m on the left). `frontCorner` stands at a mouth's corners where its L is clear of the streets (crossing 1 and both shut streets; at Holbergs plass the square leaves room for one); the fronts keep out of the mouths and the corners. This holds with `?models=0` too: the stand-in fronts now leave the same gaps.
  - **Furniture**, each on a free spot of pavement near its place, never within 3.5 m of where people cross: four `kiosk`s, four `phoneBox`es, a `sandBox` before every patch of ice and every strewn hill (13), three `tramStop`s, `tramPole`s every 25 m on both kerbs of the streets with rails with the contact wire hung between them, `lampPost` with `lampGlobe` (as before), `lampSpan` on a wire across the streets with houses on both sides every 45 m, `postBox` on one front in five on the busy streets, `clockBracket` with `clockFace` (as before, never on `frontB` or `frontE`).
  - **The Games:** `wallFlag` and `garland` at the places the fronts' meta gives (half the flags, two garlands in five) on Karl Johans gate, Universitetsgata, Holbergs plass, Welhavens gate and the upper Pilestredet; `streetBanner` (its own picture of the cloth's shape) at the three places of the old banners, its ropes to a pole on each pavement; `finishBanner` over the line; `runner` at the door.
  - **Bislett's lane:** `ropePost`s every 3 m on both pavements for the last 120 m with the rope between them, and a crowd behind it, about two deep, of the walkers' `Look` poses in the coats' and hats' tints, facing the street.
  - **The yard:** two `washLine`s and three `yardWoodpile`s beside the way through it.
  - **Trams:** the crossing tram at Kristian Augusts gate and the one to pass on Welhavens gate are `tramNew` (its sign painted), the two coming on the lower Pilestredet and Welhavens gate `tramOld` with `tramTrailer` hitched; the traffic's boxes are now their lengths (15.4 and 19.2 m), and the scripted driver's runs stay in their windows. The tram at the Bislett stop and the one stopped by the constable stay `tramOld` alone.
  - **The boy's sled on its string**, from his hand as each pose holds it (`walkers.pedBoy.string.hand`) to the sled's tie.
  - **Not placed:** `frontD`'s gateway over the yard's way in. The yard leaves Welhavens gate along a gentle arc that stays inside the street for its first 15 m, so a passage square through a house's front cannot meet it without changing the course; the gap stays. `shopSign` (the shops carry no names yet). `frontCorner` at the route's own turns: they are arcs of 13 to 90 m radius, and a right-angled block either stands into the street or leaves the corner empty.
  - **Draw calls:** everything is merged per 60 m of route by material (as the fronts were), so the dressing adds triangles, not draw calls: 55 to 118 calls and 102,000 to 164,000 triangles a frame (it was 53 to 102 and 97,000 to 133,000). Instancing would add calls here, not save them.
- **The traffic** (10.1): each vehicle centred on its box in `drive-traffic.js`; saloons and small cars are `carSaloon`, `carRound` or `carUpright` (`tints.cars`), the taxi `carPrewar` with its sign (painted TAXI), the van with its doors shut or, double-parked, open, the lorry with a load (the brewery's with barrels), the bus in its two colours with a painted destination board, the horse and sledge with the horse stepping every 0.85 m and standing when the sledge stands, the cars parked under snow `carSnowed` and `carSnowedB`. Wheels turn by the distance driven. **Trams are `tramOld`** (9.8 m, inside the traffic's 11.5 m box; `tramNew` is 15.4 m and would stick out of it), without a trailer.
- **The people** (10.3): walkers in their five poses (the stride by the distance walked, `Look` when they stand), the man's hat, the youth with skis, the boy with his sled behind him (no string drawn), the woman on her kicksled (the sled tipped beside her when she is knocked off it), the guardsmen in theirs.
- **The constable at Holbergs plass** stands on his stand on the corner pavement 16 m before the crossing, facing the car: a hand up to the cross traffic when the horn has asked him (6.1), then he waves the car through.
- **The arrival** (8.2): the chauffeur gets out and stands at the rear door holding it (`chauffeur.door`, his arm turned by `chauffeur.arm.door`), the driver's seat empty; **a second constable by the stadium's door salutes** (`constableArmSalute`). **The Princess stays in her seat:** her standing model is `skPrincess`, in the skating's `skate-people.vgm`, which is not on this branch. The code steps her out of the door onto the runner when that file is there; that is not seen yet.
- **The camera's near plane is 0.3 m** (was 0.1), for the 5 cm layers on the walls.
- **The Palace's sentry boxes and lamp standards are moved by the drive** (the user, 2026-12-13): `drive_landmarks.py` stands them before the arcade (sentries at x ±11.2, z 8.6; lamps at ±6.9, z 9.4), which since the start moved into the porch is the driven lane, the chase camera's line to the car and the way the car turns out. `drive-world.js` (`PAL_MOVE`, `palaceMoved`) moves them whole, every vertex of the part past z 7 with its nearest place, against the main wall beyond the arcade's ends: the sentry boxes to x ±14.3, z 0.9, the lamps to x ±17.2, z 1.3, at least 7 m from the lane. The model file is unchanged. The two guardsmen stand before their boxes.


## 11. Who does what

Each session works in a worktree of its own, on a branch of its own, from `main`. They never edit the same file. The coding session merges the modelling branch into its own when the models are done (and earlier, for a file it wants to try).

| Coding session (Opus, medium) | Modelling session (Fable, max) |
| --- | --- |
| `public/games/vikersund-gp/mods/drive-physics.js`, `drive-town.js`, `drive-traffic.js`, `drive-world.js`, `drive.js`, `drive-event.js` (all new) | `vikersund-gp/models/drive_cars.py`, `drive_town.py`, `drive_landmarks.py`, `drive_people.py`, `drive_kit.py` (new) |
| `olympics.js`, `menu.js`, `index.html`, `game.json`, `mods.css` or `theme.css` (a drive section), `vgp.js` (the list in its top comment): few, additive edits | `vikersund-gp/models/build.py` (the four new `--only` names), `vgpm.py` only if a helper is missing; `drive_kit.py` (new: what the three scripts share) |
| `vikersund-gp/drive/check.mjs`, `load.mjs` (new) | `public/games/vikersund-gp/assets/models/drive-cars.vgm`, `drive-town.vgm`, `drive-landmarks.vgm`, `drive-people.vgm` (new) |
| `vikersund-gp/README.md`: the first table and the mods table | `vikersund-gp/README.md`: rows in "The alpine models" table, or a table of its own beside it |
| This file: sections 2 to 9, 12 and the History | This file: section 10 and the History |

### Coding milestones

| | What | Done when |
| --- | --- | --- |
| **D1** | The car as numbers: `drive-physics.js` and the first half of the check (5.1). | Every window of 5.1 holds. This milestone gets the time it needs: if the car is not fun on a flat plain, nothing after it helps. |
| **D2** | The route as numbers: `drive-town.js` with its sections, surfaces, banks, shortcuts and the scripted driver; the second half of the check without traffic. | The windows of 5.2 that need no traffic hold. |
| **D3** | The run on screen with stand-ins: `?drive=1`, taking over from the jumping game and handing back, the whole route as plain fronts and banks, the camera, the keys, the HUD's clock and speed, the line and the bay. | The route can be driven from the Palace to Bislett on keys with a time shown; `&auto=1` shows the driver's run at its Node time; leaving gives back an ordinary jump; the downhill's frame rate is held. **Stop here and drive it.** Tune the car and the camera by hand before going on, and write what changed in the History. |
| **D4** | Traffic and people: `drive-traffic.js`, the crossings, the horn, the collisions, the penalties, near misses; the rest of the check. | Every window of 5.2 holds; a run on normal meets about sixteen vehicles and twenty-five people; nothing blocks the route for good. |
| **D5** | The world and the feel of 7.2 and 7.3: light, snowfall, plumes, tracks, the car's heel and dive, sound, the Princess's lines, the clocks, the landmarks' places, the dressing, the opening and the replay. Touch at 390 × 844, and a gamepad. | Stills from the run look like Oslo in a photograph of 1952; something passes the lens every half second; a slide is heard and seen before it is felt on the clock. |
| **D6** | The event: `drive-event.js`, `olympics.js`, the arrival scene, too late, the result card, practice, the achievements, English and Norwegian. The models merged in and fitted. | The finish line below. |

### Modelling milestones

| | What | Done when |
| --- | --- | --- |
| **M1** | The limousine: `limoBody`, `limoWheel`, `limoPlate`, `limoPennant`, `limoRider`, `limoDriver`, `limoDoor`, and `meta.driveCars` for it. The car is on screen for the whole game and is looked at from 3 m: it gets the most care of any part. | written, check pictures looked at from all round and from the chase camera's place, inside budget, same bytes twice. Commit, so the coding session can take it early. |
| **M2** | The street kit: the eight fronts, the shops and signs, banks, heap, lamp posts, tram poles, trestle, banners, garland, flags. | as above, and the 60 m street picture reads as Oslo |
| **M3** | The traffic: the four cars, the taxi sign, van, lorry and loads, bus, both trams and the trailer, horse and sledge, the snowed-in cars, the wheels. | as above |
| **M4** | The people: all of 10.3. | as above; the five poses of a walker read at 30 m |
| **M5** | The landmarks: the Palace, the statue, the University and its wings, the theatre, the National Gallery, the old Rikshospitalet, the brewery, St. Olavs plass's ring, the villas and fences, the trees, kiosk, telephone box and the rest of 10.2. | as above; Slottsplassen and Karl Johans gate are known at a glance |

### The finish line

The drive plays from the Olympic menu, as the opening of a run of the Oslo Games and alone: the opening shots, a run of about a minute and a half (1:31.5 on normal) through the nine sections with traffic, trams and people, the line, the bay, the arrival scene or "too late", and on into the first event. On a desktop window with keys and at 390 × 844 with touch, with the modelled parts and with `?models=0`, with and without the skating's files, in English and Norwegian, with no errors in the console. The check passes. A run of the Games saved before this still works. The other events and an ordinary jump play as before.

## 12. Decided by the user, and still open

Decided by the user (2026-12-13): a driving game opens the Oslo Games; Princess Ragnhild to Bislett before the ceremony starts; about a minute and a half (the user chose 1:55 for the first plan's car and then asked for the faster car, see point 6); snow, and ice patches that are worse; Oslo as it looked in 1952; an intricate route with swinging; car physics good enough to be the fun of it; traffic on the road; people can be hit, and it costs time; the feel of an open-road racing game; cars of the time; **the start is the Royal Palace**; **the route**, drawn by the user on an aerial photograph (`vikersund-gp/drive/route.webp`, section 4.2); and the nine choices below, kept as they are ("Keep them"). Coding on Opus at medium effort, modelling on Fable at max.

Chosen by the plan and kept by the user, but for the tenth, which is new:

1. **The car is the King's A-1**, borrowed for the day. The other choice: an unnamed black court limousine.
2. **The detour's reason**: the short way is full of people on foot.
3. **Too late is not the end**: try again or go on, and no medal either way.
4. **A person hit costs 5 s** (3 on easy) and nobody is ever hurt.
5. **Traffic is the same each attempt**, with a little chance.
6. **The clocks**: 1:45, 1:30 and 1:23 (1:46.5, 1:31.5 and 1:24.5 since the start moved into the porch, point 14), set from the run with the open-road car. Before it: 2:05, 1:55 and 1:47, decided by the user on 2026-12-13 ("Full length, 1:55") for the car of the first plan.
7. **The hour on the town's clocks** is 13:00 until the real hour is found.
8. **The base is `main`**, with the skating's Bislett used when it is merged.
9. **A full ceremony inside the stadium** (the march of the nations, the flame, the oath) is not in this plan: the arrival scene ends at the door.
10. **The town is drawn at two thirds of its length** (1,550 m), and the run is a minute and a half on normal. The other choices were the true length, or a shorter route.

Decided by the user on 2026-12-13, after the town was dressed: "Do the three opening shots. But also the game should start by the door of the royal palace, and end at bislett stadium front entrance. Here you can use the model of the stadium that is built."

11. **The start is at the Palace's main door**, in the carriage porch, the car where the landmarks' file says it waits; route section 1 begins there, the rest of the route is the user's line as before.
12. **The finish is Bislett's middle front entrance**, the skating's stadium model (its files taken onto this branch unchanged), the Princess walking in at the door.
13. **The three opening shots** of 7.2, adjusted to the Palace as built (no steps: she comes out of the door and through the arch), skippable, on the first try only.
14. **The clocks** keep their margins: 1:46.5, 1:31.5 and 1:24.5.

## History

| Date | Change |
| --- | --- |
| 2026-12-13 | First plan, from the user's brief (and the user's word that the start is the Royal Palace), olympics.com, olympedia.org and snl.no on the opening, and the Royal Court's page on its cars. Nothing built. |
| 2026-12-13 | **The route is the user's own**, drawn on an aerial photograph and matched to the street map: Karl Johans gate, Universitetsgata, St. Olavs plass, St. Olavs gate, Pilestredet, Edvard Storms gate, Holbergs plass, Welhavens gate, Parkveien, Pilestredet to Bislett's north-west corner; 2.3 km, drawn at two thirds. Section 4.2 is rewritten (nine sections, the traced points, new shortcuts: across St. Olavs plass and through a yard at the hairpin); the windows of 5.2 follow (length, average, a top speed for Welhavens gate); section 10.2 gains `lmHospital` and `lmGallery`. The user kept the plan's other choices. |
| 2026-12-13 | **D1 built**: `drive-physics.js` (the car, a fixed step of 1/120 s in two substeps, each wheel's spin stepped implicitly, one tyre curve for both slips) and `vikersund-gp/drive/check.mjs` with every window of 5.1 inside. Changed from the plan, in 3.1: the torque curve to match 141 hp; a worn differential's friction (a truly open one made the held slide impossible); 66 % front brakes; shifting by the road's speed; rolling 0.016 plus the snow's drag. In 3.2: the self-aligning pull turns the wheel 85 % of the way into the slide, not half. In the check: the held slide is set up already sliding and then held (a thrown slide depends on the hand that throws it), and the steady circle is felt for from 30 km/h up. No window moved. |
| 2026-12-13 | **D2 built**: the route as numbers in `drive-town.js` (pieces, surfaces, the two shortcuts, a racing line by least bending inside the banks, a speed plan, the scripted driver) and the route's section of the check, every figure inside. The car could not run the two-thirds route in 1:20, so under choice A (the parent session's ruling while the user decides between A and B) the clocks are set from the run: normal 1:53, easy 2:12, hard 1:46. Windows moved in 5.2: the driver's times are relative to the normal clock; Welhavens gate's top speed 70 to 90 km/h; the average 50 to 60 km/h; the driver's sliding 5 to 25 s; a shortcut's gain up to 3.5 s. Changed in 4.2: Welhavens gate and Parkveien are less steep (24 → 28 → 35 m); ice patches 2, 5, 7 and 9 are moved into the braking zones; the yard is one round arc. A hit counts only above 0.5 m/s into the bank. |
| 2026-12-13 | **D3 built**: `drive-world.js` (the streets, banks, ice, sand, rails, fronts in 60 m chunks shown near the car, lamps, trees, the landmarks, the banners and the limousine, all stand-ins) and `drive.js` (`?drive=1`, `&auto=1`; keys, touch, gamepad; chase, close and bonnet cameras; the HUD; the Princess's lines; sound; the film look; the pause). Changed from the plan in 7.1: a held steering key turns the wheel less the faster the car goes (full lock at a standstill, a quarter at 90 km/h and over), as a key cannot be held half-way; the bay ends in a soft wall, so a car that overruns is stopped in the snow. The camera keeps its own state, as the jumping game sets the camera every frame. Not tuned by hand at the wheel: the keys were checked by a key-tapping proxy in Node and by pressed keys in the browser. |
| 2026-12-13 | **D4 built**: `drive-traffic.js` (the vehicles, the trams, the people, the horn, the constable, the brewery's lorry, knocks, near misses and the +5 s for a person hit), the scripted driver reading the traffic, the traffic drawn as stand-ins, and the traffic's part of the check (twenty seeds: every one finishes, 4.6 to 7.0 s under the normal clock, 2.42 s apart, nothing touched). The clocks set from the run with traffic (choice A): easy 2:14, normal 1:55, hard 1:49. Changed in 6.1: the tram on the upper Pilestredet stands at its stop; things leave the route at the end of their stretch; hard adds two oncoming cars. In 6.3: a person's moment to see the car. No window moved; one added (nothing touched with traffic). |
| 2026-12-13 | **M1, the court's car, built** (`drive_cars.py`, `drive_kit.py`, `drive-cars.vgm`: 3,861 triangles in nine parts, 84 kB, the same bytes on a second build), from photographs of the King's A-1 (Oslo Museum's of 7 June 1945 on DigitaltMuseum, the car in Dronning Sonjas KunstStall on Wikimedia Commons, the Royal Court's page) and of other 1939 cars of its make. The photographs show an open four-door car, so it is modelled with its canvas top raised, not as a closed limousine. Section 10.1's rows for the car are corrected to what was built: two new parts for the glass (`limoGlass`, `limoDoorGlass`), the riders whole from the seat up with their origins on the seat, the door 0.83 m long and hinged at (−1.33, 0, 0.785), `meta.driveCars.limo`. The check pictures are lit as the game lights (a Lambert sum worked onto a copy and drawn flat), so they show what the game will. |
| 2026-12-13 | **M1 fitted**: the modelling branch merged; `drive-world.js` draws the A-1 from `drive-cars.vgm` when it is there (body, see-through glass from both sides, the plates painted "A-1", the royal standard fluttering with the speed, the Princess swaying with the turns, the chauffeur, the right rear door on its hinge for the arrival, the wheels at the meta's centres) and the stand-in with `?models=0`. The physics' wheelbase and track were already the model's. |
| 2026-12-13 | **D5, in part**: the rear wheels throw snow in two plumes that fan out in a slide, and every wheel leaves a track in the snow (four wide scrapes in a slide, none on ice); the trams ring their bells, the sledges' bells jingle, other cars hoot when shoved, the pavements cheer on Karl Johans gate and the last stretch; the Princess has lines for a car, a tram, a person and a near miss. Touch checked at 390 × 844 (throttle, steering, the Princess's first line). **Not built from D5**: the opening's three shots, the replay of the slides, the constable at every turn, the shop signs and flags, the gears' whine and the tram wires. |
| 2026-12-13 | **D6 built**: `drive-event.js` (the errand's card, the run, the arrival, the opening's card or "the ceremony waited" with Try again and Go on, the three achievements); the drive first in Oslo's events (`olympics.js`), in Practice and on the Leaderboard (`menu.js`), the achievements in `game.json`, the script tags, the top comment of `vgp.js` and the README's table. A saved run that already has an Oslo result goes on without it; one that has not starts Oslo with it. The scripted driver's runs no longer set the best time. Changed in 8.2: the arrival is a door opening and a cheer, without the Princess stepping out or the constable (no figures for them yet). |
| 2026-12-13 | **The clocks are the user's** ("Full length, 1:55"): easy 2:05, normal 1:55, hard 1:47, with the 1,550 m route and the 5.1 car kept. Why: the nine turns alone take about a minute on snow, so 1:30 could only be had by halving the town or giving the car more grip, and the user kept the town and the sliding car. Sections 2, 3.5, 4.2, 5.2, 11 and 12 follow. The windows of 5.2 stay relative to the normal clock (now 1:45 to 1:49 without traffic, 1:47 to 1:51 with it); the average's window (50 to 60 km/h) holds at 53 km/h. |
| 2026-12-13 | **The open-road car** (the user, after driving D6 by hand: "It should feel more like a normal racing game", like a modern open-world game's driving, "with incredible physics engine"). `drive-physics.js`: the body now rides on four springs with dampers, bump stops and a roll bar, and each wheel's load is what its spring carries (dive, squat, lean and float are simulated and drawn); grip on packed snow 0.55 to 1.05 and on ice 0.12 to 0.32; 141 to about 300 hp; brakes that stop from 100 km/h in 37 m with a brake help that holds each wheel at its grip; 48° of lock; and the game's hand, named as such in 3.5: the limiter, opposite lock, the catch. Sections 3, 5.1 and 5.2 are rewritten for it; the parent session's earlier ruling that the 5.1 windows stay is overtaken by the user's words. What follows from it: the scripted driver (`DRV` in `drive-town.js`) takes 1:14.6 instead of 1:45.3; **the clocks are 1:45, 1:30 and 1:23** (the user's 1:55 was for the slower car and would leave half a minute spare); the traffic keeps pace (`PACE` 1.4 in `drive-traffic.js`: every vehicle and person 1.4 times as fast, so each meeting happens where it was drawn), the driver looks as far ahead as it needs to stop, never stays in the way of what is coming when no line is clear, and the saloon on the last street sets off when the car is past the tram; the keys ask for full lock and the camera sits closer and lower (`drive.js`); the body's motion is drawn from the springs (`drive-world.js`). A key-only stand-in (keys on or off, a tap of the handbrake into the tight bends) gets round in 1:14 to 1:22 on every difficulty without a reset. Not done: nobody has driven this car by hand yet. |
| 2026-12-13 | **More drift** (the user, after driving the open-road car: "I want more drift"). Nothing in the tyres or the grip changed; the game's hand lets go further. The catch comes in at 28° and is full at 55° (was 15° and 32°); the throttle help allows the same wheelspin in a corner as on a straight (it allowed 0.6 of it) and takes back less as a slide grows; the rear wheels may spin to 3, 4 and 6 times their grip's peak on easy, normal and hard (were 1, 2.5 and 4). On normal a key and the throttle held through a quarter turn now put the tail out to 43° to 46° and hold 25° or more (was 17° to 25° and 9° to 16°), and the car is straight 0.9 s after the key is let go. Three windows of 5.1 moved with it (a key held: under 50°, was 30°; a tap of the handbrake: 28° to 50°, was 18° to 40°; full throttle on full lock: 30° to 55°, was under 25°) and three were added for the drift. No handbrake turn spins the car on easy or normal, as before. The scripted driver's run and the clocks are unchanged (it does not slide). The key-only stand-in at full pace: 1:15 to 1:19 on every difficulty, no reset, three or four brushes of a bank on normal and hard (none before): a drift uses the road's width. |
| 2026-12-13 | **M2, the street kit, built** (`drive_town.py`, `drive-town.vgm` so far: 4,311 triangles in 26 parts, 141.7 kB, the same bytes on a second build): the eight fronts, three shops and the sign, banks with two ends, the heap, lamp post and globe, span lamp, tram pole, trestle, both banners, the garland and the flag, from photographs of Pilestredet, Bogstadveien, Bislett and the winter of 1954 (Oslo Museum and Nasjonalbiblioteket on Wikimedia Commons; DigitaltMuseum answers a script with a robot check and was left alone). Section 10.2's rows for these parts say what was built; `snowBankEndB` is new. A street built from the kit was looked at from the chase camera's height, from both pavements and from above. |
| 2026-12-13 | **M3, the traffic, built** (`drive_cars.py`, `drive-cars.vgm`: now 12,180 triangles in 38 parts, 303 kB, the same bytes on a second build, the nine M1 parts byte for byte as they were): the four cars, the taxi's sign, the van with its panel and its doors shut and open, the lorry and three loads, the bus, the streamlined tram, the old tram and its trailer, the horse standing and in two halves of a walk, the sledge with its drayman and its barrels, two cars under snow, three wheels; from photographs of Oslo's streamlined and two-axle trams, a 1935 bus, a 1930s lorry and a sleigh horse on Wikimedia Commons. Section 10.1's rows say what was built and what differs from the first table: `wheelMid` and `vanDoorsOpen` are new, the taxi's sign lies across the car, the old tram has a bow collector as the photographs show, the trams have no wheel parts, the sledge is 1.28 wide; `meta.driveCars` has an entry for every vehicle. Each was looked at from all round and from the chase camera's place in a street. |
| 2026-12-13 | **The rest of the town's kit (M4), the landmarks (M5) and the people built**, in three sessions on three branches: 17 parts more in `drive-town.vgm` (now 43 parts, 6,169 triangles; `DRIVE-TOWN-KIT.md`), `drive-landmarks.vgm` as a file of its own (11 parts, 5,639 triangles, with the extra part `lmPalaceTerrace`; `DRIVE-LANDMARKS.md`), `drive-people.vgm` (38 parts, 4,583 triangles, with the extra part `constableArmSalute`; `DRIVE-PEOPLE.md`). Their notes are folded into 10.2 to 10.4. |
| 2026-12-13 | **The models merged in and fitted (D6)**: the four model branches merged into the coding branch (one conflict, in this file's History, both sides kept). `drive-world.js` draws the town's kit, the landmarks, the traffic and the people where their stand-ins were (10.5), each with its stand-in to fall back on; `drive-town.js` places the landmarks (`landmarks()`, checked in `check.mjs`); the constable at Holbergs plass stops the cross traffic with his hand and waves the car through; at the arrival the chauffeur holds the door and a constable salutes. The Princess stays seated: `skPrincess` is the skating's. Not used yet: the street furniture, the flags, garlands and kit banners, the corner block, the kit's banks, `tramNew`. The camera's near plane is 0.3 m. Seen in the browser at each landmark and at the arrival; the frame rate was not measured (the pane was hidden): with the models a frame draws 53 to 102 calls and 97,000 to 133,000 triangles, the downhill's start 58 and 106,000, the stand-ins 43 to 70 and 73,000 to 82,000. |
| 2026-12-13 | **The rest of the kit placed** (7.3, the dressing of D5): the kit's banks and ends, the heaps, kiosks, telephone and sand boxes, post boxes, tram stops, tram poles and their wire, span lamps, trestles at two shut side streets, the corner blocks at the crossings' and side streets' mouths, flags and garlands on the fronts, the kit's street and finish banners, Bislett's rope with a crowd behind it, the yard's woodpiles and washing lines, `tramNew` and `tramOld` with its trailer (the traffic's tram boxes now 15.4 and 19.2 m), the boy's sled string (10.5). All of it stands behind the bank's line or overhead: nothing new is hit. Not placed: `frontD`'s gateway over the yard (the yard leaves the street along an arc, not through a front), `shopSign`, corner blocks at the route's arcs. The check passes unchanged; in the browser at 136 to 152 frames a second against the downhill's 163. |
| 2026-12-13 | **The Palace's door to Bislett's front entrance, and the opening** (the user: "Do the three opening shots. But also the game should start by the door of the royal palace, and end at bislett stadium front entrance. Here you can use the model of the stadium that is built"). The skating's three model files and SKATE-MODELS.md taken from `claude/skate-3d-look-47127a` unchanged (the branch not merged). Section 1 begins in the porch (10 m and a 90° left of R 17, 6 m wide; the route 1,589 m); the Palace stands where its `carWaits` puts the car, level with the apron on a plinth. The stadium in its own frame at the route's end (`T.stadium`), drawn from the skating's parts or stand-ins; the old stand-in corner building gone. The arrival: the Princess along the runner and in at the middle entrance, the camera after her. The opening's three shots (7.2), skipped by any key or a tap, on the first try only. The clocks 1:46.5, 1:31.5 and 1:24.5 (1.5 s each for the porch); the check: every figure inside. |
| 2026-12-13 | **No town at the Palace** (the user, approved through the planning session): the porch's opening in the street gets no corner blocks, so no house stands across from the porch or beside the Palace's wing; Slottsplassen and the upper Slottsbakken are park. `treePark` in a loose belt behind the Palace and round both its ends (out to 130 m along it and 95 m behind) and in groups round the square out to 270 m, never before the Palace's front nor within 45 m of Karl Johans gate, where the town's fronts begin; stand-in trees with `?models=0`. Two guardsmen at their posts under the porch's outer arches. The route, the driver's run and the clocks unchanged (the check: every figure inside). |
| 2026-12-13 | **The porch cleared** (the user, approved through the planning session): the Palace's sentry boxes and lamp standards, which stood in the porch's lane and between the chase camera and the car, moved by the drive against the main wall beyond the arcade (10.5), the guardsmen with them; the model file unchanged. Seen clear at the start and through the first turn at 1280 × 720, 740 × 950 and 390 × 844, and in the opening's second shot. The route, the run and the clocks unchanged. |
| 2026-12-13 | **`main` merged in, with the speed skating** (the user: "commit and deploy"): the drive stays the first event of Oslo's list, with no medal, and the skating follows in `main`'s order; the drive is on `main`'s new Practice page (its Free run and best time in Oslo's column, no medal dot); both sides' scripts, sport names, venue and format words, README rows and model names kept. The stadium and the standing Princess come from the skating's files, the stand-ins kept for when they are missing. |
| 2026-12-14 | **The user's six faults, fixed along the whole route** (the user played the deployed drive): (1) the glitches in the opening were the patches of sand and cobbles drawn as separate ribbons over the road: now one ground (7.3); (2) the first tram drove through a car and the National Gallery: the first crossing moved 12 m on, past the Gallery, every crossing a cross street with a back street, the trams and the cross traffic on drawn paths with rails, the parked cars off the crossings; (3) the red car into a building: the named lanes kept Karl Johans gate's width into narrower streets; they follow the street's width now; (4) the empty areas: the haze thicker, the ground without its steps, the back streets' rows on past their ends, a house across the shut side streets, a wood behind the villas; (5) the roads on top of each other: one ground, the side roads sunk under the main road; (6) the half buildings: rows measured along their faces, corner blocks at every open end, fire walls on every side wall without a neighbour (59), the shut side street at St. Olavs gate moved 6 m on so a corner block stands on each side. The rules of 5.4 in `check.mjs`; the walker on St. Olavs plass moved, the tram poles kept off the parked cars; the constable at Holbergs plass on the corner of the cross street's mouth, clear of the banks. The user also asked for the bonnet camera to stay put and an inside view (7.1, 7.2). |
