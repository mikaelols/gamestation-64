---
name: game-feel
description: How to make every action in a game feel good: feedback, timing, anticipation and impact. Use when building the play scene of any game, and when the player asked for juicy effects.
---

# Game feel

A game feels good when the screen and the speakers answer everything the player does, at once, in proportion. Feel is cheap to add and is what players notice first.

## Decisions to make

- **Which three moments matter most.** Usually: the main action (jump, shot, dash), a gain (pickup, hit on an enemy) and a loss (hit taken). These get the most feedback. Everything else gets a little.
- **How strong.** Feedback grows with importance: a pickup is a blip and a few sparks; losing a life is a shake, a flash and a pause.
- **Reduced motion.** With "Accessible" chosen, or when the player's device asks for less motion, shake and flashes are off and particles are fewer. `fx` does this by itself.

## Must have

- **Every input shows at once.** The hero moves on the same frame the key goes down. No acceleration longer than 100 ms on basic movement.
- **Every action has a sound and a picture.** `audio.sfx()` plus at least one of: particles, a pop, a flash, floating text.
- **Gains are celebrated at the place they happen**: sparks and a floating number where the pickup was, not just a changed HUD.
- **Losses are unmistakable**: a hit flash on the hero, knock-back away from what hit, a short shake, a low sound, and blinking while invulnerable. The actor's `hurt()` does the flash, the knock-back and the blinking.
- **Big moments stop time for a moment**: `fx.hitStop(scene, 60)` on a kill or a lost life.
- **Things arrive and leave with a motion**: a pop when something spawns, a fade or burst when it goes. Nothing just appears or vanishes.
- **The hero is alive when standing still**: an idle animation, never a frozen frame.
- **Forgiveness.** Input a moment too early or too late still counts: buffer a press for about 100 ms, and allow a jump for about 90 ms after leaving a ledge.

## Asset rules

- An idle animation of 2 to 4 frames for the hero and for anything that waits.
- A spin, pulse or bob on every pickup, so it reads as "take me".
- A sound id for each of: the main action, pickup, hurt, level up, round over. The default pack has all of these; give a game its own sound for its twist with `audio.define()`.

## Numbers

| What | Value |
| --- | --- |
| Screen shake | 2 to 3 pixels for a small hit, 4 to 6 for a big one, 100 to 180 ms. Never more than 8 pixels |
| Hit-stop | 40 to 80 ms. Longer feels like a stutter |
| Hit flash | 80 to 120 ms of solid white |
| Invulnerability | 1.0 to 1.3 seconds, blinking every 80 ms |
| Knock-back | 100 to 140 pixels a second, fading inside 200 ms |
| Particles | 6 to 12 a burst, living 250 to 400 ms |
| Floating text | rises 12 to 16 pixels over 600 ms and fades |
| Pop on spawn or pickup | scale to 130%, back in 140 ms |
| Jump buffer / coyote time | 110 ms / 90 ms |
| Sound volume | effects 0.15 to 0.3, music 0.06 to 0.1. Music is always quieter than effects |
| A warning before danger | 400 to 600 ms of blinking before a new hazard can hurt |

## Common failures

- Feedback only in the HUD: the score changes but nothing happens in the world.
- Too much of everything: constant shake and flashes that hide the game. Shake only on hits.
- Shake that moves the HUD so text becomes unreadable: keep shakes short.
- Sounds that stack into noise: when the same sound would play many times in one frame, play it once.
- Slippery controls: long acceleration and slow stops on basic movement. Start and stop at once unless the idea is ice.
- Effects that are created and never destroyed. `fx` reuses its particles; do the same with your own.
- Tweens left running on destroyed objects: stop them when the object goes.

## QA checks

- Controls: the hero's position changes inside the first 0.2 seconds of a held direction, and stops inside 0.25 seconds after release.
- The event log of a played round shows an `sfx` event next to every `pickup`, `hurt` and `level` event.
- Soak: tweens and objects do not pile up over two minutes.
- Screens: the play screenshot is readable with effects on: the hero and HUD are not hidden by particles.
