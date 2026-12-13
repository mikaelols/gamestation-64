# The people of the drive to Bislett

What `drive_people.py` builds into `public/games/vikersund-gp/assets/models/drive-people.vgm`, for `DRIVE.md` section 10.3. 38 parts, 4,583 triangles, 132,956 bytes (130 kB). Every part is inside its budget and two builds give the same bytes.

```bash
blender --background --factory-startup --python vikersund-gp/models/build.py -- --only drive-people
blender --background --factory-startup --python vikersund-gp/models/build.py -- --only drive-people --render <a folder outside the repository>
```

## The frame

+x the way a person faces, +y up, +z to his right, the origin on the ground between the feet. Coat `paint`, hat and scarf (and the youth's and the boy's mittens) `second`, both nearly white so the game's tint is the colour; `meta.drivePeople.tints` lists seven coat colours and six hat colours that suit the town. Faces, hands, trousers, boots and things carried are `solid`. The three uniforms (constable, guardsman, chauffeur) are `solid` throughout: they are not tinted.

Feet and hands end in a point and a limb has three sides: at forty to a street what reads is the outline.

## The parts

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

No Princess: the standing Princess is `skPrincess`, in the car she is `limoRider`.

## For the code

**Walking.** `StepA` and `StepB` are the two halves of a stride; `Look` is stopped, the body and head turned to look over the right shoulder; mirrored (scale z by −1) he looks over his left.

**The Leap is modelled in the air and to the figure's left.** Its lowest point is 0.22 up (`leap.lift`) and it leans and jumps toward −z (`leap.to`), arms up, one knee up. A person in the street leaps across it, so turn the Leap part until its −z points at the bank he is making for, or mirror it (scale z by −1) to jump to his right. Then the driver sees it from the front or the back, which is where it reads at 30 m. The stand-ins' own lift of 0.25 m and their tilt must go when these parts are fitted: the pose has both.

**The Down part sits upright**: hips at x = −0.12 (`down.seat`), legs out along +x, the right arm raised in a fist. Do not tip it.

**The man's hat.** `walkers.pedMan.hat.at` is where `pedHat`'s origin goes to sit on his head in each pose. `pedManDown` is bareheaded (`hat.bare`): the hat that flew is `pedHat`, tinted `second` as his was.

**The boy and his sled.** `walkers.pedBoy.string.hand` is his string hand in each pose; `sled.tie` is where the string is tied on `sledSmall`, whose origin is on the ground under its middle. `sled.behind` (1.25) is a good distance from the boy's origin back to the sled's. The string is the code's line.

**The kicksled.** The rider stands at the origin; the runners run from x = −0.85 to +1.05 (`kick.from`, `kick.to`), 0.42 apart, the handle 0.93 up. `kickRider` and `kickRiderPush` are the two halves of her kick. Knocked over she is `pedWomanLeap` or `pedWomanDown` and the sled is `kicksled`, which lies on its side over the same length.

**The constable's arms.** `constable.shoulders` are his right (index 0, +z) and his left (index 1). `constableArm` hangs along −y from its origin, the hand flat and thin in z; the same part serves both shoulders. `constable.arm.signs` gives the turns the check pictures use, as three.js `rotation` in degrees, order XYZ:

| Sign | Shoulder | Turn |
| --- | --- | --- |
| `pointLeft` | left | (88, 0, 0) |
| `pointRight` | right | (−88, 0, 0) |
| `stop` (the arm straight up, the palm to the front) | right | (0, 90, 172) |
| `ahead` (waving the car through) | right | (0, 0, 80) |

A stiff arm cannot bring its hand to the cap, so the salute is a part of its own: put `constableArmSalute` on the right shoulder, unturned, in place of `constableArm`.

**The stand** is a tub 1.2 across and 0.5 high whose floor is 0.30 up (`constable.stand.deck`): stand the constable at y = 0.30 in its middle.

**The chauffeur at the door.** `chauffeur.shoulder` is his right shoulder. `chauffeurArm` turned by `chauffeur.arm.door` (0, 0, 60) reaches forward for the door's edge. `chauffeur.door` is where he stands to hold `limoDoor` open at −70°, in the limousine's frame: at (−1.36, 0, 1.97), turned 45° to his left.

**Hitting.** Each figure has a `radius` (0.22 for the boy to 0.35 for the digger). `tops` gives the highest point of each pose, the skis, rifle and raised arms counted. The digger has a `box` for each part, since the shovel reaches 1.19 ahead of him.

## `meta.drivePeople`

| Field | What |
| --- | --- |
| `frame`, `poses` | The frame in words; the five pose names |
| `leap` | `lift` 0.22, `side` "left", `to` [0, 0, −1] |
| `down` | `seat`: where the hips are |
| `walkers.<name>` | `height`, `radius`, `poses` (pose → part), `tops` (pose → highest point); `pedMan.hat` (`part`, `at` per pose, `bare`); `pedYouth.skis` (their top); `pedBoy.string` (`hand` per pose, `sled`) |
| `sled` | `part`, `length`, `tie`, `behind` |
| `hat` | `part`, `across` |
| `kick` | `parts` (`ride`, `push`, `leap`, `down`, `sled`), `height`, `tops`, `radius`, `length`, `from`, `to`, `runners`, `handle` |
| `constable` | `part`, `height`, `top`, `radius`, `shoulders`, `arm` (`part`, `length`, `hand`, `tip`, `rest`, `signs`), `salute` (`part`, `shoulder`, `tip`), `stand` (`part`, `radius`, `deck`, `top`) |
| `guard` | `parts` (`post`, `StepA`, `StepB`, `Leap`, `Down`), `height`, `own` (each pose's top without the rifle), `tops`, `rifle`, `radius` |
| `digger` | `parts` (`bent`, `up`), `height`, `tops`, `radius`, `box` |
| `chauffeur` | `part`, `height`, `top`, `radius`, `shoulder`, `arm` (`part`, `length`, `hand`, `tip`, `rest`, `door`), `door` (`at`, `turn`) |
| `tints` | `coats`, `hats`: colours to tint with |

## What differs from 10.3

- **`constableArmSalute` is an extra part** (40 triangles): the plan has the one arm salute by turning, which a stiff arm cannot do. The constable is then 166 + 40 + 40 + 40 against the plan's 190 + 44.
- **The constable wears the winter fur cap with a badge**, as the photographs of Oslo's traffic police in those winters show, where the plan says "a cap".
- **The uniforms are not tinted.** The plan's rule (coat `paint`, hat `second`) is kept for the townspeople only.
- **`constableStand` is a tub, not a platform with a rail**: boarded sides 0.5 high round a floor 0.30 up. 40 triangles do not hold a rail's posts.
- **The guardsman's rifle rises above his 1.85**: to 2.01 at his post. He wears the greatcoat of a February day.
- **The chauffeur stands in a hip-length belted tunic, breeches and high boots**; `limoDriver` is seen only from the seat up, so the legs are this script's choice.
- **`pedManDown` has no hat.**
- **The woman's "net bag" is a small sack of string and brown paper**: a net does not show at this size.
- **Heights in a stride are lower than the table's**, which are met standing: the man 1.74, the woman 1.62, the boy 1.26, the guardsman 1.79. `kickRider` is 1.66 and `kickRiderPush` 1.63 against 1.65. The skis top out at 2.28 walking and 2.32 in the leap against 2.3.
- **`pedHat` is 0.33 across** against 0.3, to match the hat the man wears.
- **`digger` is 1.51 bent** and reaches from x = −0.40 to +1.19 with his shovel.

## Left undone

Nothing of 10.3. Not built, because the budgets do not hold them: fingers, feet with a sole, a rail on the stand. The check pictures (61, every figure in every pose from four sides, the constable's signs, the street beside the limousine, and each walker's five poses at the size 30 m gives) are not committed.
