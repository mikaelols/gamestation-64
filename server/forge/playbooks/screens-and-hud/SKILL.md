---
name: screens-and-hud
description: The screens every game needs around the play itself (title, how to play, pause, game over) and what a readable HUD looks like. Use when building or reviewing any game's flow and on-screen text.
---

# Screens and HUD

A game is more than its play scene. The player meets the title first and the game-over screen most often, and reads the HUD in half-second glances.

## Decisions to make

- **What the HUD shows.** Only what the player acts on: usually score, lives and one more thing (time, level, ammo, things left). At most four items.
- **Where a round's result goes.** A game-over scene with the score, the best score and what ended the round. A game that can be won has a win screen in the same style.
- **How the player learns the rules.** Three short lines on the title screen and one line of controls. No separate tutorial unless the player asked for one.

## Must have

- **Title screen**: the game's exact title, the tagline, up to three how-to lines, the controls line from `input.describe()`, the best score if there is one, and a blinking "PRESS START". `ui.titleScreen()` lays this out and leaves a band free for a picture of the hero.
- **Play starts at once** after Start: no countdown longer than a second, no second menu.
- **HUD in the corners**, inside the safe margin (`ui.margin`), on top of everything, never moving with the camera. `ui.hud()` does this. Score is top left, lives top right, the clock top centre.
- **HUD text has an outline or a panel behind it**, so it reads over any background.
- **Numbers change visibly**: the score ticks, a lost life is marked by more than the number.
- **Pause** on P shows "PAUSED" over a dimmed game and stops everything, sound included. The kit does it.
- **Game over** shows why the round ended ("TIME UP", "OUT OF LIVES"), the score, the best score with "NEW BEST!" when beaten, and "PRESS START TO PLAY AGAIN". One press starts a new round. `ui.gameOverScreen()` lays it out.
- **The last frame of play stays for a moment** (about 0.7 seconds) before the game-over screen, so the player sees what happened.
- **All words in one language**: the language of the player's idea. Short words, capitals for HUD labels.
- **Nothing on screen that the game does not do.** No "LEVEL 1" if there are no levels.

## Asset rules

- Pixel games use the kit's pixel font at sizes 8, 16, 24 or 32. Smooth games use the kit's rounded font at 20 for the HUD and 54 for titles.
- Icons for lives are optional. If used, they are manifest assets of the `icon` kind, and the count is still shown when there are more than five.
- The title may show the hero and one or two objects of the game in the free band (36% to 48% of the height). Never a wall of text.

## Numbers

| What | Value |
| --- | --- |
| HUD items | 3, at most 4 |
| Safe margin | 4% of the short side |
| Title length | fits on one line at size 24 on a 320-pixel screen: about 12 letters. Longer titles drop to size 16 |
| How-to lines | at most 3, each under 40 letters |
| Text contrast | light text on dark, with a dark outline. Never coloured text on a coloured background of similar brightness |
| Blink of the prompt | half a second each way |
| Banner (level up) | 0.9 to 1.2 seconds, fading, in the upper middle |
| Delay before game over | 0.7 seconds |
| Delay before the game-over screen takes input | 0.4 seconds |

## Common failures

- Text over text: a tagline under the hero picture, a banner over the clock.
- A HUD that covers the place where things happen (the top of an arena, the far side of a level).
- Text too small to read at the smallest zoom, or a title that runs off the screen.
- A game-over screen with no score, or one that goes back to the title and costs two presses.
- Values that are painted every frame with new text objects. Create the HUD once, call `hud.set()` when a value changes.
- A how-to that describes controls the game does not have. Build it from `input.describe()`.
- Instructions only in the cartridge description, where a player in the game cannot see them.

## QA checks

- Flow: the first screen reports `title`, Start leads to `play`, the end reports `gameover` or `win`, Start leads to `play` again.
- Screens: screenshots of title, play and game over at 1280x720 and 1920x1080: no text outside the picture, the layout centred, pixels square.
- The game-over state reports `score` and `best`.
- Pause: P freezes the frame counter and shows the paused screen; P again resumes.
