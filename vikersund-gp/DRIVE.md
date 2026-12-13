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
| What it is | A point-to-point sprint against a clock, in the open-road style: a fast heavy car, a street route with traffic, slides, near misses. Not a medal event. |
| Id | Event `oslo52-drive`, `kind: 'drive'`. Mods `drive-*.js`. Test with `?drive=1` (`&auto=1` the scripted driver, `&seed=n` the traffic). |
| Start and finish | **The Royal Palace** (the user's word): Slottsplassen, under Karl Johan's statue. Finish at Bislett's corner building. |
| The clock | **1:30.0** on normal, counting down (the user's "around 1,5 minute"); 1:45 on easy, 1:24 on hard. The scripted driver takes 1:22 to 1:26. |
| The route | **The user's own line**, drawn on an aerial photograph (`vikersund-gp/drive/route.webp`): Karl Johans gate, Universitetsgata, St. Olavs plass, St. Olavs gate, Pilestredet, Edvard Storms gate, Holbergs plass, Welhavens gate, Parkveien, Pilestredet to Bislett. 2.3 km on the ground, **drawn at two thirds of its length** so the run is a minute and a half: about 1,550 m, nine sections, two shortcuts (section 4). |
| The car | The court's black limousine, after the 1939 Buick Roadmaster, plate A-1: 2,000 kg, a straight-eight of 141 hp, rear drive, narrow tyres (section 3). No make's badge on any car. |
| Snow and ice | Packed snow everywhere (it slides, and it is meant to), loose snow by the banks, sand at some crossings, **ice patches** with a fifth of the grip, tram rails (section 3.4). |
| People | They jump for it. One who is hit tumbles into the snowbank, gets up and shakes a fist: **+5 s** on the clock. Nobody is hurt, ever. |
| Traffic | Cars, taxis, vans, lorries, a bus, trams, horse sledges, kicksleds. Set off by the car's progress, the same each attempt but for a little chance. The horn clears the way. |
| Too late | The ceremony waited. "Try again" or "Go on": the Games go on either way. |
| Physics | A car model of its own in `drive-physics.js`, fixed step of 1/120 s, deterministic, no graphics, runs in Node with a check (`vikersund-gp/drive/check.mjs`). |
| New bundle hook | None. The drive hides the jumping world and brings it back, as the alpine events do. |
| Film look | The 1952 film look of `alpine.js`, full in the opening and arrival shots, a quarter in play. |
| Base | `main`. The speed skating (Bislett's stadium, town and Princess in `skate-*.vgm`) is on a branch that is not merged: the drive uses those files when they are there and stand-ins when not (section 7.4). |

## 3. The car

Everything in this section lives in `drive-physics.js`: no graphics, no `Math.random`, a fixed step of 1/120 s, loadable in Node. The feel is the product. The car must be fun to slide, and a good run must feel earned: this milestone gets the time it needs.

### 3.1 The body

A rigid body in the road's plane: place (x, z), heading, speed along and across the body, yaw rate. Four wheels, each with its own load and its own patch of road under it. The road's slope adds gravity along and across.

| | Start value |
| --- | --- |
| Mass with three aboard | 2,000 kg |
| Wheelbase, track | 3.35 m, 1.50 m |
| Length, width, height | 5.45, 1.95, 1.70 m |
| Weight on the front axle | 53 % |
| Centre of mass above the road | 0.62 m |
| Yaw inertia | 4,200 kg m² |
| Engine | 141 hp, 380 Nm from 1,200 to 2,800 rpm, falling to 300 Nm at 3,800; a heavy flywheel (it revs up slowly, and it brakes on a closed throttle) |
| Gears | three, 2.39, 1.53 and 1.00, final 4.1; shifted by the game; reverse 2.39 |
| Wheels | radius 0.37 m, rear drive, an open differential |
| Brakes | drums, 62 % front; the handbrake holds the rear wheels |
| Steering | 34° at the wheels; the hand turns them at 110°/s at a walk and 45°/s at 100 km/h |
| Drag | `CdA` 1.25 m², rolling 0.02 |
| Top speed | 130 km/h on bare road; the snow's drag holds it near 110 |

Load moves between the wheels with acceleration, braking and cornering (the body's pitch and roll in the picture are read from the same numbers: this is a soft, tall car and it should heel).

### 3.2 The tyres

Narrow cross-ply tyres on snow. For each wheel: a slip angle and a slip ratio, one force curve for both, and a friction circle so that braking or driving force uses up cornering force.

- **The curve** rises to its peak at a slip angle of about 9° (on snow; 5° on sand, 12° on ice), then falls gently to 82 % of the peak at 30° and stays there. That gentle fall is what makes a slide holdable. A cliff there would make the car a spinner.
- **The rear axle has a spin of its own**: full throttle from a standstill spins the wheels, the revs flare, and the car goes nowhere fast. The front wheels lock when the brake asks for more than the snow gives: locked wheels do not steer.
- **The character:** nose-heavy and slow to turn in on the brakes; the tail steps out under power in first and second; lifting off mid-corner tucks the nose in; the handbrake swings the tail round for the tight ones; opposite lock and a steady throttle hold a slide.
- **Steering feel:** the front tyres' self-aligning pull turns the wheel towards the slide when the hands are off it (keys let go), so a slide half-catches itself. The game's own help comes on top of that (3.5).

### 3.3 Hitting things

| What | How it acts |
| --- | --- |
| A snowbank (the edge of every street) | Soft. The speed into it is swallowed, a quarter of the speed along it is lost, snow bursts over the bonnet. Into it at more than 50 km/h across: stuck for 1.5 s, wheels spinning. |
| A house, a tram, a lorry, a lamp post, a parked car | Hard. An impulse with little bounce (0.15); what it costs is the speed. |
| A car, a taxi, a van, a sledge | Shoved: it slides, stops, its driver sounds his horn. The limousine loses speed by the masses. |
| A person | Section 6.3. |
| Reset | R puts the car back on the route's line, standing, facing the right way: 3 s. Offered on screen when the car is stuck, backwards or still for 4 s. |

The car is never wrecked. It may show its knocks (a dented wing, a lost hubcap, snow packed in the grille), and nothing more.

### 3.4 What the wheels stand on

Each wheel reads the surface under itself, so a car with two wheels on ice pulls to one side under braking.

| Surface | Peak grip | Where | Reads as |
| --- | --- | --- | --- |
| Packed snow | 0.55 | every street | white, wheel-polished in two tracks |
| Loose snow | 0.38, and a drag of 0.08 g | the last 0.7 m before a bank; the shortcuts; Slottsplassen off the driven line | deeper, unmarked, it sprays |
| Sand on snow | 0.75 | the braking zone of four turns and both tram crossings | brown speckle |
| **Ice** | **0.12** | nine patches, 6 to 14 m long and half a street to a full street wide (section 4) | dark, blue-grey, glazed, a glint that moves with the camera |
| Tram rail | 0.25 on the rail itself; crossing a rail at less than 15° tugs the front wheels along it | Universitetsgata's crossing, the lower Pilestredet, Holbergs plass, all of Welhavens gate and the upper Pilestredet | two dark lines in the snow |
| Cobbles under thin snow | 0.50, and a rattle | Slottsbakken's foot, the yard of the second shortcut | grey showing through |

Ice on a straight does nothing to a car that is left alone. Ice in a braking zone doubles the stopping distance across it, and ice in the middle of a turn lets the car go until the snow beyond it bites, with a snap. Three of the nine patches are in braking zones, three in turns, three on straights where traffic makes the car change lane.

### 3.5 Help by difficulty

| | Easy | Normal | Hard |
| --- | --- | --- | --- |
| The clock | 1:45 | 1:30 | 1:24 |
| Opposite lock given by the game | 60 % of what the slide needs | 30 % | none |
| Wheelspin and locked wheels | the game eases the throttle and pumps the brake | the throttle only | none |
| Ice | a warning sign on the HUD 40 m before | none | none |
| Traffic | two thirds | all of it | all, and two more oncoming on Karl Johans gate and Welhavens gate |
| A person hit | +3 s | +5 s | +5 s |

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
| 1 | **Slottsplassen and Slottsbakken**, south-east | 185 m | 120 m | 30 m, then 14 | 27 → 17 m | From a standstill at the Palace steps, round the statue's foot, down the hill between the park's lindens, straight into the avenue. Open and forgiving: the throttle and the first long slide are learned here. |
| 2 | **Karl Johans gate**, south-east | 335 m | 220 m | 16 m | 17 → 12 m | The University's three buildings and the clock on the left, Studenterlunden's trees and Nationaltheatret on the right, flags and the rings on banners across the street, people three deep on both pavements. Taxis, a bus pulling out, a horse sledge in the lane. The fastest place: 95 to 110 km/h. Ice patch 1 on the straight, where the bus makes the car change lane. |
| 3 | **Universitetsgata**, north-north-east | 470 m | 300 m | 9 m | 12 → 26 m | A 105° left past the University's east wing, braked for from top speed on a falling street: ice patch 2 in the braking zone, sand after it. Then a long narrow climb with two kinks (right, then left): the National Gallery's red brick and the open square of Tullinløkka with its parked cars under snow on the left, apartment blocks on the right. A van stands double-parked. **Crossing 1** at Kristian Augusts gate, where a tram is due. Wheelspin on the climb; ice patch 3 in the second kink. |
| 4 | **St. Olavs plass and St. Olavs gate**, round and then west | 130 m | 140 m | 11 m on the ring, 9 m after | 26 → 25 m | A round place: in from the south, three quarters round **to the left** (traffic keeps right, so the ring is driven anticlockwise), out to the west. One long held slide round the snow heaps in its middle. Ice patch 4 on the ring's inside line. Then St. Olavs gate, short and narrow. |
| 5 | **Pilestredet**, the lower part, north-west | 180 m | 120 m | 10 m | 25 → 24 m | A 60° right. The old Rikshospitalet's brick wall and gate on the right. Rails in the street. Ahead the street is shut: a tram stands in a crowd, and a constable points left. Ice patch 5 in the braking zone before him. |
| 6 | **Edvard Storms gate and Holbergs plass**, west, then north | 125 m | 85 m | 8 m, the square 30 | 24 m | A 55° left into a short side street, then a 90° right across the square: two tram lines meet, a constable on his stand, cross traffic (**crossing 2**). Sand on the square. |
| 7 | **Welhavens gate**, north-west | 320 m | 210 m | 9 m, 6 between tram and bank | 24 → 32 m | Out of the square on a 35° left, then a long climbing street of apartment blocks that bends 25° left half way. Rails all the way, a tram to pass and one coming, a horse sledge. The second fast place: 80 to 95 km/h. Ice patches 6 (beside the rails, where the car pulls out to pass) and 7 (the braking zone at the top). |
| 8 | **Parkveien**, north-east | 180 m | 115 m | 8 m | 32 → 35 m | **The hairpin**: a 105° right at the top of Welhavens gate, the slowest place (25 to 35 km/h) and the handbrake's. Then the edge of Homansbyen: villas, wooden fences, gardens, parked cars under snow, children with sleds, kicksleds. Ice patch 8 on the hairpin's way out, in the shade. |
| 9 | **Pilestredet**, the upper part, north, to Bislett | 365 m | 240 m | 10 m, the last 60 m a lane 8 m wide between crowds | 35 → 42 m | A 45° left onto the tram street. The brewery's long brick wall, its gate and its chimney on the right, drays with barrels, a lorry backing out. Then the stadium's floodlight masts over the roofs, the nations' flags, the crowd behind ropes on both sides, constables waving the car in. Ice patch 9 forty metres before the line. The line is a banner across the street where Pilestredet meets Thereses gate, at the stadium's north-west corner; beyond it a bay 35 m long with a red runner at the stadium's door. |

About 1,550 m in the game: nine sections, seven turns that are braked for, four bends and the ring. Up 15 m in all.

**Two shortcuts**, both shorter and both worse:

- **Across St. Olavs plass**: instead of three quarters round the ring, straight over its middle through a gap between the snow heaps. Saves about 30 m; loose snow all the way, 3.5 m between the heaps, and a man with a shovel in the gap.
- **Through the yard at the hairpin**: in at a gateway on Welhavens gate (3.2 m wide, the `frontD` of section 10.2), across the yard between washing lines, a woodpile and a parked sledge, out by the back gate into Parkveien. Saves about 40 m and the hairpin; ice in the gateway, a boy with a sled in the yard.

The driver takes neither. A run that takes both cleanly gains 3 to 5 s.

**What is still from memory**, for the coding session to check against a map or photographs from about 1950 (Oslo byarkiv, oslobilder.no, kartverket's historical maps): which of these streets had tram rails in 1952 (the plan puts them on Kristian Augusts gate, the lower Pilestredet, Holbergs plass, Welhavens gate and the upper Pilestredet), which side of each street the landmarks stand on, and which corner of the stadium the corner building is (`vikersund-gp/models/SKATE-MODELS.md` on the skating's branch says where it is in the stadium's own frame). The route itself is not open: it is the user's.

### 4.3 The scripted driver

As the alpine events have: a driver that takes the route on its racing line with a speed plan (brake points from the grip under the wheels, a slide in the tight turns, the horn before every crossing), passes traffic in its lane and hits nothing. It gives the check its times, and `&auto=1` shows it. It is a fair but not perfect driver: a good hand beats it by 3 to 5 s.

### 4.4 The finish

The clock stops when the car's nose crosses the line. Then the bay: the player still has to stop. A car that stops with its rear door within 2.5 m of the runner, having touched nothing in the bay, has "parked like a chauffeur" (an achievement, and the arrival scene's best version). A car that slides on into the bank gets the scene anyway, with snow on the bonnet.

## 5. The check

`node vikersund-gp/drive/check.mjs`, with `load.mjs` beside it, as `vikersund-gp/alpine/` has. It passes or fails; it prints every figure against its window.

### 5.1 The car alone, on a flat plain

| Figure | Window |
| --- | --- |
| 0 to 80 km/h on packed snow, throttle held where the wheels just bite | 9 to 11 s |
| The same with the throttle flat from a standstill | 1.5 to 3 s slower |
| 80 km/h to a stop on packed snow, at the limit | 45 to 55 m |
| The same with the wheels locked | 10 to 20 % longer, and no steering answer |
| The same on ice | 150 to 210 m |
| The fastest steady circle of 30 m radius on packed snow | 42 to 48 km/h |
| Handbrake at 50 km/h with half lock | the car turns 90° in 1.0 to 1.4 s |
| A held slide of 30° on a 30 m circle (opposite lock, steady throttle) | holds for 5 s without spinning or straightening; 4 to 9 % slower than the fastest circle |
| Hands off in a slide of 20° at 60 km/h | the slide falls under 5° within 2.5 s, without swinging more than 8° the other way |
| A lane change over an ice patch of 10 m at 80 km/h | the car comes off the ice 6° to 15° out of line: caught with opposite lock, in the bank without |
| Top speed on packed snow | 105 to 115 km/h |

### 5.2 The route

| Figure | Window |
| --- | --- |
| Length along the driver's line | 1,450 to 1,650 m |
| The driver's time on normal, without traffic | 1:20 to 1:24 |
| The driver's time on normal, with traffic | 1:22 to 1:26 |
| The driver's top speed (Karl Johans gate) | 95 to 110 km/h |
| The driver's slowest turn (the hairpin into Parkveien) | 25 to 35 km/h |
| The driver's top speed on Welhavens gate | 80 to 95 km/h |
| The driver's average | 62 to 70 km/h |
| Time sliding at more than 10° | 12 to 25 s of the run |
| The driver touches | nothing |
| Each shortcut, driven by the driver when told to | gains 1.5 to 3 s |
| Twenty runs with seeds 1 to 20 | the times within 2.5 s of each other; no traffic jam that cannot be passed |

### 5.3 If a window will not hold

Change the route (a straight's length, a turn's radius, where the sand and the ice are) before the car, and the car before the windows. A window that had to move is named in the History.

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

### 6.2 People on the pavements

The crowd behind the banks and ropes is scenery (the `crowd52` figures of `alpine-1952.vgm`, arms up as the car passes, hats waved). It cannot be hit.

### 6.3 People in the street

About twenty-five in a run on normal: crossing between the banks, stepping down from the tram, pulling a sled, carrying skis to Bislett, digging out a car, two guardsmen crossing Slottsplassen, a boy chasing his cap.

- A person who sees the car coming (within 1.2 s on its present line, or 2.2 s after the horn) **jumps for the nearest bank**, and nearly always makes it.
- A person the car's body reaches at more than 8 km/h is **bowled into the snowbank**: a tumble, a hat in the air, a puff of snow; he sits up, gets to his feet and shakes his fist. **+5 s** on the clock, shown in red, and the Princess says what she thinks. Under 8 km/h he puts a hand on the bonnet and steps round.
- Nobody is hurt and nothing about it is drawn as harm. The same holds for the horses: a sledge that is hit is shoved, the horse stays on its feet.
- A person can be hit once.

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
| Camera | C: chase, close chase, bonnet | a corner button | Y |
| Back on the road | R | offered when stuck | B |
| Pause | Esc | the corner button | Start |

Keys are on or off, so the game ramps them: steering towards the key at the rates of 3.1 and back to the middle faster, throttle to full in 0.25 s, brake to full in 0.15 s. The stick and the triggers are read as they are.

### 7.2 How it reads

- **The camera** sits low and close behind (3.2 m back, 1.35 m up at rest), looks ahead along the car's velocity rather than its nose, so a slide shows as the car turned across the picture, and swings out a little to the outside of it. The field of view opens from 62° at rest to 84° at 110 km/h, the camera drops and falls back as the speed rises and jolts forward under braking. It shakes with the road, the rails and the cobbles. The bonnet view has the long bonnet, the mascot and the pennant in it.
- **Speed:** snow in the air streaking past, lamp posts, tram poles, banks, people and house fronts close on both sides, the banners overhead, the film's edges blurring above 80 km/h. Something passes the lens every half second. A street 9 m wide at 80 km/h must feel like too much.
- **The car:** it heels in turns, squats under power and dives under the brakes; the front wheels steer and all four turn; the rear wheels throw snow in two plumes that fan out in a slide; tracks stay in the snow, straight, curved, or four wide scrapes; the pennant on the wing streams; the Princess's fur hat and the chauffeur's cap show through the glass, and she sways with the car.
- **Sound**, made in Web Audio as the other events': the straight-eight (a deep burble that follows the revs and the load, the revs flaring in wheelspin), the gears' whine, snow under the tyres (a crunch that turns to a hiss in a slide and goes silent on ice), the horn (one deep note), the tram's bell and its wheels on the rails, sleigh bells, a horse, other cars' horns, shouts and cheers from the pavements that rise as the car passes, a thump into a bank, and brass at the finish.
- **The Princess** speaks in short captions, lower left, in English and Norwegian: at the start ("To Bislett, and quickly, please."), at a near miss, into a bank, at a person hit ("Oh! Do mind the people!"), on ice, with 30 s and 10 s left, and at the line. Ten or twelve lines, never two within 4 s.
- **HUD:** the time left, large, in tenths, turning amber under 20 s and red under 10; a round speedometer in the car's own style with the gear in it; the way to go (an arrow and the street's name, 80 m before each turn); a strip with the nine sections and where the car is on it; penalties as they fall; "Near miss". On easy, the ice sign.
- **Finding the way:** a constable in white gloves points at every turn, the shut streets are plainly shut, and the HUD's arrow says the rest. Nobody should lose the route on a first attempt.
- **Every clock in town tells the game's time**: the University's, a watchmaker's over his door on Pilestredet, the stadium's. They show the seconds running up to the hour.
- **Before and after:** an opening of three shots (the Palace from the foot of the hill with the car at the steps; the Princess coming down them to the open door; a map of the route drawn on a town plan of the time, with the clock) and the arrival scene (section 8.2). After a run alone, a replay of the three longest slides from the kerb, about 15 s, Space skips.

### 7.3 The world

In `drive-world.js`: stand-ins first, the modelled parts of section 10 when the files are there, `?models=0` for stand-ins only.

- **Light:** a February midday at 60° north: the sun 15° up in the south, behind the car for most of the way, so the fronts ahead are lit and the side streets lie in blue shade; thin cloud, a light snowfall, haze closing the long views at 400 m. Lamps hang unlit; a few shop windows glow.
- **The streets:** packed snow with two polished wheel tracks each way, loose snow by the banks, the banks themselves (hand-shovelled, uneven, 0.5 to 0.9 m, higher at corners), sand, ice, rails, tram wires overhead on Pilestredet, cobbles showing at two places.
- **The fronts:** built from the kit of section 10.2, each front tinted (ochre, grey-green, dull red, cream, grey-blue), with shops at the foot on Karl Johans gate, Universitetsgata and Pilestredet, their signs painted by the code (BAKERI, KOLONIAL, FRUKT & TOBAKK, MELK, URMAKER, SKOTØY, BOKHANDEL, KAFÉ, BLOMSTER, JERNVARER). Snow on every sill, cornice and roof.
- **The landmarks, in the order they pass:** the Palace and Karl Johan's statue; the lindens of Slottsbakken; the University's three buildings with the clock; Studenterlunden and Nationaltheatret; the National Gallery and Tullinløkka; St. Olavs plass's ring of fronts; the old Rikshospitalet's wall and gate; Holbergs plass; Welhavens gate's apartment blocks; Homansbyen's villas along Parkveien; the brewery with its chimney; Bislett's corner building with the rings, the lettering "DE VI. OLYMPISKE VINTERLEKER, 1952", the floodlight masts and the flags.
- **Dressing for the Games:** Norwegian flags from the fronts, the nations' flags at Bislett, fir garlands, banners with the five rings across Karl Johans gate and the upper Pilestredet.
- **Built in blocks along the route**, 60 m each, shown from 60 m behind the car to 350 m ahead (the haze hides the rest), as the downhill is. The frame rate of the downhill is held with the traffic and the people on screen.

### 7.4 Bislett, and the skating's models

The stadium's corner building, its rings and lettering, the floodlight masts, the flags and Princess Ragnhild herself are already modelled for the speed skating (`skate-venue.vgm`, `skate-people.vgm`, on the branch `claude/skate-3d-look-47127a`, described in `vikersund-gp/models/SKATE-MODELS.md` there). They are not on `main`.

- The drive **reads those two files when they are there** (`skBuilding`, `skRings`, `skLettering`, `skMasts`, `skFlags`, `skPrincess`) and builds stand-ins from the sizes in SKATE-MODELS.md when they are not: seven straight fronts of 18.1 m, 10.7 m high, round the corner.
- It does not copy them, model them again, or wait for the merge.
- The Princess in the car (`limoRider`, section 10.1) is modelled to match `skPrincess`: a long dark blue coat, a fur collar, a round fur hat.

## 8. Into the Games

### 8.1 `olympics.js`

- First in Oslo's list: `{ id: 'oslo52-drive', kind: 'drive', sport: 'drive', medal: false, name: { en: 'The drive to Bislett', nb: 'Kjøreturen til Bislett' } }`. `begin()` hands it to `vgp.driveEvent.start(state)`, as it hands the alpine events to `alpine-event.js`.
- **It is the opening of a run of the Oslo Games**, before the first event. It gives no medal and is not counted for `all-golds` or the medal table. A run remembers that it was driven (and whether she was on time) apart from its medals.
- A run that already has a medal when this lands **does not go back for it**: an opening that comes after the events would be wrong.
- Alone: on the Oslo Games' page and in Practice, with the best time kept in `vgp.drive.v1`.
- Edits to `olympics.js`, `menu.js`, `index.html` and `game.json` are kept few and additive: other branches (the skating, Olympia) change the same files.

### 8.2 Arriving

- **On time:** the film look goes to full. The car stands in the bay (or in the bank), the chauffeur opens the door, the Princess steps out onto the runner, a constable salutes, the crowd roars, brass. A card: "Bislett, 15 February 1952. Princess Ragnhild declares the VI Olympic Winter Games open." Then the time left, the persons hit, the near misses, the best time. In a run of the Games, the first event follows.
- **Too late:** the clock runs on past zero in red, and the player still has to get there. At the door: "The ceremony waited. 12 seconds late." **Try again** or **Go on**. Going on, the Games begin all the same.
- **Left the event** (Esc, Quit): as leaving any event.

### 8.3 Achievements

In `game.json` and where the others are declared.

| Id | Name | For |
| --- | --- | --- |
| `drive-on-time` | Royal Punctuality / «Kongelig presis» | arriving before the ceremony starts |
| `drive-clean` | Not a Scratch / «Uten en ripe» | on time having touched no vehicle, no person and no house |
| `drive-chauffeur` | Parked Like a Chauffeur / «Parkert som en sjåfør» | the stop at the runner (4.4) |

### 8.4 Words

The drive to Bislett / Kjøreturen til Bislett; Time left / Tid igjen; Handbrake / Håndbrekk; Horn / Horn; Ice / Is; Near miss / Nære på; Back on the road / Tilbake på veien; On time / I tide; Too late / For sent; The ceremony waited / Seremonien ventet.

## 9. What the player should be able to say afterwards

The car is heavy and it slides, and after three attempts the slides are the fun of it. The ice caught me once at the bottom of Karl Johan and never again. I learned where the tram is. I got her there with four seconds left, and I want to do it with ten.

## 10. Models

Three new files, built by `vikersund-gp/models/build.py` (`--only drive-cars`, `drive-town`, `drive-people`; what the three scripts share is in `drive_kit.py`), under the rules of the README's "The alpine models": metres, colour in the corners, the zones `paint` (the game's tint), `second` and `solid`, texture coordinates only on the parts the code paints a picture onto, a budget for every part printed by the build, the same bytes on a second build, check pictures looked at from all round. The sizes, origins and directions below are binding once a part is built: the coding session builds its stand-ins from this section and never waits for a file. Where the modelling session has to change a number, it changes it here first.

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
| `clockBracket` | A watchmaker's clock hung from the wall on an iron bracket, two faces (`clockFace`, uv, a part of its own: the code paints the dial and turns the hands) | 0.8 across, 1.1 out from the wall | 90 + 4 |
| `villa` | A Homansbyen villa of the 1860s: plastered brick, two storeys and an attic, a veranda, a hipped roof, in its garden | 13 × 11 × 9.5 to the eaves | 380 |
| `villaB` | A wooden one: board walls, carved bargeboards, a glazed porch | 11 × 10 × 8 | 340 |
| `fencePicket` | A garden's picket fence on a stone foot, snow along it; one section | 3.0 long, 1.3 high | 44 |
| `gatePost` | A pair of gate posts with an iron gate standing open | 3.4 between | 60 |
| `lmPalace` | The Royal Palace's front: a long three-storey block in pale yellow plaster with a raised middle, a portico of six columns on an arcaded base carrying the balcony, the flagstaff with the royal standard down (`second`: the King is away), wings to both sides; the steps and the terrace before it | 100 × 25 (the middle), 18 back | 1,300 |
| `lmStatue` | Karl Johan on horseback on a tall granite plinth, snow on hat, shoulders and the horse's back | 4.5 × 2.2 × 10.5 | 360 |
| `lmUniversity` | The University's middle building: a portico of four Ionic columns under a pediment at the top of broad steps, plain wings; a clock in the pediment (`clockFace`). Pale grey plaster. | 60 × 19 | 900 |
| `lmUniversityWing` | One of its two side buildings, set forward of it, plain, a pediment at its end. Used twice, mirrored. | 30 × 15, 45 deep | 300 |
| `lmTheatre` | Nationaltheatret from the Karl Johan side: yellow brick and granite, a tall arched middle between two lower wings, a curved roof behind, two statues before it (plain shapes under snow) | 46 × 22 | 800 |
| `lmBrewery` | The brewery on Pilestredet: a long brick wall with blind arches and a stepped gable, an arched gateway (3.2 wide, open right through), a tall round chimney behind (its smoke is the code's), a hoist | 70 × 12, the chimney to 38 | 700 |
| `lmHospital` | The old Rikshospitalet on Pilestredet: a long red-brick wall with railings on it, a gate lodge, an arched gate standing shut, the gable of a ward pavilion and bare trees behind | 60 × 4 (the wall), the gable to 14 | 480 |
| `lmGallery` | The National Gallery from Universitetsgata: red brick with pale stone bands, tall arched windows, a raised middle with the entrance up a flight of steps | 50 × 17 | 520 |
| `lmSquareRing` | One sixth of St. Olavs plass's ring of fronts: a five-storey front curved to the place's radius (inner radius 22 m plus the pavement's 4) | a 60° arc × 19 | 420 |
| `treeLinden` | A bare linden of an avenue, pruned, snow in its forks; an iron guard round the foot | 9 high, 6 across | 160 |
| `treePark` | A large bare park tree | 14 high, 11 across | 220 |
| `lampPost` | **Built.** A cast-iron post in dark green on the kerb: a fluted foot, a slender shaft, a swan's neck out over the street (−z) with a hooded lamp hanging from it, snow on the hood. The globe (radius 0.19, centre (0, 4.22, −0.8)) is `lampGlobe`, a part of its own in the post's frame, to draw unlit and bright. | 5.2 high, 1.07 out over the street | 53 / 60 + 24 / 24 |
| `lampSpan` | **Built.** A lamp hung in the middle of a wire across the street: a wide enamelled shade under snow, a globe under it; origin on the road under the lamp; the wire is the code's | lamp from 6.5 to 7.0 | 23 / 24 |
| `tramPole` | **Built.** A steel pole on the kerb with a bracket arm over the track (−z), a stay to hold it, and a hanger where the contact wire goes, at (0, 6.3, −3.0); the wires are the code's | 7.5 high, arm 3.2 | 38 / 40 |
| `tramStop` | A stop sign on a post, and a short bench | 2.6 high | 40 |
| `kiosk` | A round newspaper kiosk with a domed roof under snow, a counter, papers hung in the window | 2.4 across, 3.6 high | 240 |
| `phoneBox` | A red telephone box of the 1930s Oslo kind: narrow, flat-roofed, glazed in small panes | 1.0 × 1.0 × 2.3 | 110 |
| `postBox` | A red post box on the wall, a horn on it | 0.4 × 0.6 | 30 |
| `sandBox` | A wooden box of sand with a shovel in it | 1.2 × 0.7 × 0.8 | 40 |
| `snowBankA`, `snowBankB` | **Built.** A section of hand-shovelled bank, uneven, grey with sand at the foot on the street's side; origin at the middle of its foot; both ends are the same cross-section (0.62 high), so sections join in any order. The street is on its −z side. | 3.0 long, 1.3 wide, 0.7 and 0.9 high | 40, 40 / 44 each |
| `snowBankEnd`, `snowBankEndB` | **Built.** A rounded end for a bank at a gap. It joins a section at its origin: `snowBankEnd` runs out along +x, `snowBankEndB` (new) along −x, both with the street on −z, so both sides of a gap are closed without mirroring a part. | 1.4 long | 28, 28 / 28 each |
| `snowHeap` | **Built.** A heap of cleared snow (the middle of St. Olavs plass takes five) | 5 across, 2.2 high | 63 / 70 |
| `trestle` | **Built.** A wooden trestle barrier: a board in red and white on two pairs of legs, snow on it; it runs along x | 2.4 long, 1.0 high | 34 / 50 |
| `ropePost` | A post for the crowd's rope, the rope is the code's | 1.1 high | 12 |
| `streetBanner` | **Built.** A banner across a street: one sheet of 8 × 5 squares, bellied a little and sagging in the middle (uv; the code paints the rings and "VELKOMMEN TIL OSLO", moves it, and draws its two ropes); origin on the road under its middle; it hangs across x and looks along +z, so it is turned −90° to face a car coming along +x. Draw both sides. | cloth 7.0 × 1.2, its foot at 5.6 | 80 / 80 |
| `garland` | **Built.** A swag of fir with a red bow, snow along its top, to hang between two points 6 m apart on a wall that looks along +z; origin midway between the points, at their height | 6.0 long, sag 0.7 (the bow's tails to −1.25) | 60 / 60 |
| `wallFlag` | **Built.** A Norwegian flag on a staff that slants 38° up and out from a house wall (+z), frozen in a light wind along the street; origin at the staff's foot on the wall; the cloth (1.44 × 1.05) hangs from the outer end, the colours its own. Draw both sides. | staff 2.6; it reaches 2.2 out and 1.66 up | 59 / 60 |
| `runner` | The red runner at the stadium's door, a little rucked, snow at its edges | 9.0 × 1.8 | 16 |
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

### 10.3 `drive-people.vgm` (`drive_people.py`)

A person is drawn forty at a time, so each is small. **A person's frame:** +x the way he faces, +y up, origin on the ground between the feet. Coat `paint`, hat and scarf `second`, both in a light shade so the game's tint is the colour; faces, hands, boots and things carried are `solid`. Every walker comes in **five poses under the same origin**: `…StepA` and `…StepB` (the two halves of a walk), `…Look` (stopped, turned to look over the shoulder), `…Leap` (in the air, sideways to his left, arms thrown up, one knee up) and `…Down` (sitting in the snow, legs out, one arm raised in a fist).

| Part | What | Height | Budget, each pose |
| --- | --- | --- | --- |
| `pedMan…` | A man in a long overcoat and a felt hat, a briefcase | 1.80 | 130 |
| `pedWoman…` | A woman in a long coat with a fur collar, a headscarf, a net bag | 1.68 | 130 |
| `pedYouth…` | A youth in an anorak and a knitted cap with a tassel, skis and poles on his shoulder | 1.76 (the skis to 2.3) | 150 |
| `pedBoy…` | A boy in a short jacket and a cap with ear flaps, pulling a small sled on a string (the sled is `sledSmall`, a part of its own) | 1.30 | 110 |
| `sledSmall` | A child's wooden sled | 0.9 long | 30 |
| `pedHat` | A felt hat alone, for the one that flies | 0.3 | 16 |
| `kickRider`, `kickRiderPush` | A woman on a kicksled, both feet on the runners; and pushing off with one leg. The kicksled is part of her: a chair on two long steel runners, a bag on the seat. `…Leap` and `…Down` are `pedWoman`'s. | 1.65, the sled 1.9 long | 190 each |
| `kicksled` | The kicksled alone, tipped on its side | 1.9 long | 60 |
| `constable` | A constable of the Oslo police: a long dark greatcoat with two rows of buttons, a belt, a cap, white gloves. Three parts: `constable` (body, no arms), `constableArm` (an arm with the hand flat, origin at the shoulder: the code points it, raises it to stop, salutes with it), used twice. | 1.85 | 190 + 44 |
| `constableStand` | His stand at the crossing: a round wooden platform with a rail | 1.2 across, 0.5 high | 40 |
| `guardsman` | A soldier of the King's Guard: a dark uniform, a round hat with a plume at the side, a rifle at the shoulder. `guardsmanStepA`, `guardsmanStepB`, `guardsmanLeap`, `guardsmanDown` as the walkers. | 1.85 | 160 each |
| `digger` | A man bent over a shovel beside a snowed-in car; `diggerUp` straightened, looking | 1.5 bent | 140 each |
| `chauffeur` | The chauffeur standing, as `limoDriver` dressed: one hand out for the door (`chauffeurArm`, origin the shoulder) | 1.80 | 200 + 40 |
| `princessWalk…` | Only if `skate-people.vgm` is not to be relied on: nothing. The standing Princess is `skPrincess` (7.4); stepping down the Palace steps and out of the car she is moved, not posed. | | 0 |

`meta.drivePeople` gives each figure's height and the radius it is hit by, the constable's shoulders, the chauffeur's shoulder and the hand's place, the sled's string.

The check pictures: every figure in every pose from the front quarter and the side; the five poses of one walker in a row; a constable pointing, stopping and saluting; a group on a street beside `limoBody` for scale.

## 11. Who does what

Each session works in a worktree of its own, on a branch of its own, from `main`. They never edit the same file. The coding session merges the modelling branch into its own when the models are done (and earlier, for a file it wants to try).

| Coding session (Opus, medium) | Modelling session (Fable, max) |
| --- | --- |
| `public/games/vikersund-gp/mods/drive-physics.js`, `drive-town.js`, `drive-traffic.js`, `drive-world.js`, `drive.js`, `drive-event.js` (all new) | `vikersund-gp/models/drive_cars.py`, `drive_town.py`, `drive_people.py` (new) |
| `olympics.js`, `menu.js`, `index.html`, `game.json`, `mods.css` or `theme.css` (a drive section), `vgp.js` (the list in its top comment): few, additive edits | `vikersund-gp/models/build.py` (the three new `--only` names), `vgpm.py` only if a helper is missing; `drive_kit.py` (new: what the three scripts share) |
| `vikersund-gp/drive/check.mjs`, `load.mjs` (new) | `public/games/vikersund-gp/assets/models/drive-cars.vgm`, `drive-town.vgm`, `drive-people.vgm` (new) |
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

The drive plays from the Olympic menu, as the opening of a run of the Oslo Games and alone: the opening shots, a run of about a minute and a half through the nine sections with traffic, trams and people, the line, the bay, the arrival scene or "too late", and on into the first event. On a desktop window with keys and at 390 × 844 with touch, with the modelled parts and with `?models=0`, with and without the skating's files, in English and Norwegian, with no errors in the console. The check passes. A run of the Games saved before this still works. The other events and an ordinary jump play as before.

## 12. Decided by the user, and still open

Decided by the user (2026-12-13): a driving game opens the Oslo Games; Princess Ragnhild to Bislett before the ceremony starts; about a minute and a half; snow, and ice patches that are worse; Oslo as it looked in 1952; an intricate route with swinging; car physics good enough to be the fun of it; traffic on the road; people can be hit, and it costs time; the feel of an open-road racing game; cars of the time; **the start is the Royal Palace**; **the route**, drawn by the user on an aerial photograph (`vikersund-gp/drive/route.webp`, section 4.2); and the nine choices below, kept as they are ("Keep them"). Coding on Opus at medium effort, modelling on Fable at max.

Chosen by the plan and kept by the user, but for the tenth, which is new:

1. **The car is the King's A-1**, borrowed for the day. The other choice: an unnamed black court limousine.
2. **The detour's reason**: the short way is full of people on foot.
3. **Too late is not the end**: try again or go on, and no medal either way.
4. **A person hit costs 5 s** (3 on easy) and nobody is ever hurt.
5. **Traffic is the same each attempt**, with a little chance.
6. **The clocks**: 1:45, 1:30 and 1:24.
7. **The hour on the town's clocks** is 13:00 until the real hour is found.
8. **The base is `main`**, with the skating's Bislett used when it is merged.
9. **A full ceremony inside the stadium** (the march of the nations, the flame, the oath) is not in this plan: the arrival scene ends at the door.
10. **The town is drawn at two thirds of its length**, so the user's 2.3 km route is a run of a minute and a half. The other choice: the true length and a clock of about 2:20.

## History

| Date | Change |
| --- | --- |
| 2026-12-13 | First plan, from the user's brief (and the user's word that the start is the Royal Palace), olympics.com, olympedia.org and snl.no on the opening, and the Royal Court's page on its cars. Nothing built. |
| 2026-12-13 | **M1, the court's car, built** (`drive_cars.py`, `drive_kit.py`, `drive-cars.vgm`: 3,861 triangles in nine parts, 84 kB, the same bytes on a second build), from photographs of the King's A-1 (Oslo Museum's of 7 June 1945 on DigitaltMuseum, the car in Dronning Sonjas KunstStall on Wikimedia Commons, the Royal Court's page) and of other 1939 cars of its make. The photographs show an open four-door car, so it is modelled with its canvas top raised, not as a closed limousine. Section 10.1's rows for the car are corrected to what was built: two new parts for the glass (`limoGlass`, `limoDoorGlass`), the riders whole from the seat up with their origins on the seat, the door 0.83 m long and hinged at (−1.33, 0, 0.785), `meta.driveCars.limo`. The check pictures are lit as the game lights (a Lambert sum worked onto a copy and drawn flat), so they show what the game will. |
| 2026-12-13 | **M2, the street kit, built** (`drive_town.py`, `drive-town.vgm` so far: 4,311 triangles in 26 parts, 141.7 kB, the same bytes on a second build): the eight fronts, three shops and the sign, banks with two ends, the heap, lamp post and globe, span lamp, tram pole, trestle, both banners, the garland and the flag, from photographs of Pilestredet, Bogstadveien, Bislett and the winter of 1954 (Oslo Museum and Nasjonalbiblioteket on Wikimedia Commons; DigitaltMuseum answers a script with a robot check and was left alone). Section 10.2's rows for these parts say what was built; `snowBankEndB` is new. A street built from the kit was looked at from the chase camera's height, from both pavements and from above. |
| 2026-12-13 | **The route is the user's own**, drawn on an aerial photograph and matched to the street map: Karl Johans gate, Universitetsgata, St. Olavs plass, St. Olavs gate, Pilestredet, Edvard Storms gate, Holbergs plass, Welhavens gate, Parkveien, Pilestredet to Bislett's north-west corner; 2.3 km, drawn at two thirds. Section 4.2 is rewritten (nine sections, the traced points, new shortcuts: across St. Olavs plass and through a yard at the hairpin); the windows of 5.2 follow (length, average, a top speed for Welhavens gate); section 10.2 gains `lmHospital` and `lmGallery`. The user kept the plan's other choices. |
| 2026-12-13 | **M3, the traffic, built** (`drive_cars.py`, `drive-cars.vgm`: now 12,180 triangles in 38 parts, 303 kB, the same bytes on a second build, the nine M1 parts byte for byte as they were): the four cars, the taxi's sign, the van with its panel and its doors shut and open, the lorry and three loads, the bus, the streamlined tram, the old tram and its trailer, the horse standing and in two halves of a walk, the sledge with its drayman and its barrels, two cars under snow, three wheels; from photographs of Oslo's streamlined and two-axle trams, a 1935 bus, a 1930s lorry and a sleigh horse on Wikimedia Commons. Section 10.1's rows say what was built and what differs from the first table: `wheelMid` and `vanDoorsOpen` are new, the taxi's sign lies across the car, the old tram has a bow collector as the photographs show, the trams have no wheel parts, the sledge is 1.28 wide; `meta.driveCars` has an entry for every vehicle. Each was looked at from all round and from the chase camera's place in a street. |
