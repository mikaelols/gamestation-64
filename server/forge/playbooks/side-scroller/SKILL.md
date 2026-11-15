---
name: side-scroller
description: Craft rules for games seen from the side with gravity, where the hero runs and jumps through a level that scrolls. Use for platformer, runner and climb ideas, and whenever the side-scroller template is the starting point.
---

# Side-scrollers

Everything depends on the jump. A level is only as good as the feeling of leaving the ground and landing where you meant to.

## Decisions to make

- **Run and jump only, or more.** Start with run and one jump. A second verb (a dash, a double jump, a throw) is a tier's twist, not the default.
- **How a level ends.** A flag at the far side, a height reached, or a clock survived. Then harder again, or the next level.
- **What a mistake costs.** A pit or a hazard costs a life and puts the hero back at the last safe ground, not at the level start.
- **Level length.** Five to seven screens is a 40 to 70 second run for a new player.
- **Scrolling.** The camera follows sideways and looks a little ahead in the direction of travel. It moves up and down only when the level does.

## Must have

- **The template's hero module does the jump physics**: keep it, change its numbers. It has what players expect and never name: a jump that goes higher while the button is held, a moment after leaving an edge where a jump still works (coyote time), a jump pressed just before landing that still happens (buffering), a faster fall than rise, and a top speed for falling.
- **The hero starts and stops quickly.** Full speed inside a tenth of a second on the ground, a little less steering in the air.
- **Every gap can be jumped** with room to spare: at most 70% of the longest possible jump, and at most 75% of the highest for a step up.
- **The player sees a danger before reaching it.** Nothing that hurts appears from off screen faster than the player can react; the camera looks ahead.
- **Ledges can be jumped up through** and stood on. Solid ground cannot.
- **Safe ground is remembered** only while the hero stands on wide, flat ground away from hazards, so a respawn never drops the hero into the same trap.
- **The first screen is a tutorial without words**: flat ground, a first pickup in reach, then one small gap, then the first enemy on flat ground.
- **Levels are rows of characters** in `tuning.json` (ground, a ledge, a pickup, a walker, spikes, the flag, the start), screen by screen.
- **Enemies turn at edges and walls**; they never walk off their platform.

## Asset rules

- Hero: `kind: character`, 16 by 16, `directions: 2`, `mirror: true` (the art faces right), with `idle`, `walk` and `jump`.
- Ground and ledge tiles: `kind: tile` with `variants`. The top of the ground is a lighter line, so the surface reads at a glance.
- Hazards point up or look sharp; pickups are round or star-like. Never the same shape for both.
- A backdrop that scrolls slower than the level (a scroll factor of about 0.4), darker than the ground.
- The hero's physics body is narrower than its picture: about 8 by 12 for a 16-pixel sprite.

## Numbers

| What | Start with |
| --- | --- |
| Gravity | 900 pixels a second squared, 1.3 times that when falling |
| Jump speed | 320 pixels a second: about 3.5 tiles high |
| Jump cut when the button is released | the rise is multiplied by 0.45 |
| Run speed | 100 pixels a second, reached in under 0.1 seconds |
| Air control | 65% of ground steering |
| Coyote time, jump buffer | 90 ms, 110 ms |
| Fastest fall | 300 pixels a second |
| Longest gap | 3 tiles at run speed; the template's jump covers about 4 |
| Walker speed | a quarter of the hero's at the start, at most 60% |
| Level clock | 60 to 80 seconds for a level of six screens |

## Common failures

- Using the kit's top-down actor for the hero: it sets both speeds and cancels gravity. Use the hero module.
- A jump with one fixed height. Players call it floaty or stiff.
- Leaps of faith: a landing the player cannot see when they jump.
- A respawn point inside a hazard, or in mid-air.
- Checking "on the ground" with the picture's position, not the body's `blocked.down` or `touching.down`.
- One-tile platforms over pits on the first screen.
- A level a bot cannot finish because the route needs a trick. If `bot.play()` cannot make progress, a new player cannot either.

## QA checks

- Controls: right and left move the hero the right way and face it `E` and `W`; the jump action causes the `jump` event; walking plays walk and standing plays idle.
- Play: `bot.play()` runs, jumps the first gaps and scores inside `budget.score`.
- Flow: the losing bot runs out of lives inside `budget.lose`, and the round restarts cleanly.
- Soak: two minutes of random input never leaves the hero stuck below the level: a fall always costs a life and respawns.
- Replay: arcade physics runs at a fixed 60 steps a second, so the same input gives the same run.
- Screens: the play screenshot shows the hero, ground under it, and the HUD.
