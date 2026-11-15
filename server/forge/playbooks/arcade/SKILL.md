---
name: arcade
description: Craft rules for arcade games, where a short round, a score and rising pressure are the whole point. Use when the genre is Arcade or when the player did not pick a genre.
---

# Arcade games

One simple thing to do, done under growing pressure, for a score. A round is short, the next one starts in a second, and the player always knows why they lost.

## Decisions to make

- **The verb.** One thing the player does all the time: collect, dodge, catch, shoot, stack, steer. Say it in one sentence: "You steer a drone to scoop up sparks while guard bots close in."
- **The twist.** One thing that makes this game its own: a dash with a cooldown, a combo that pays for risk, a tail that grows, a zone that shrinks. One twist, not three.
- **What ends a round.** Lives, a clock, or both, matching the round length the player chose.
- **What a score means.** Points for the verb, a multiplier for doing it well (fast, close to danger, without a miss), a best score kept between rounds.
- **How it gets harder.** Pick two of: more hazards, faster hazards, less time, a new hazard pattern, smaller safe areas.

## Must have

- **Fun in ten seconds.** The first pickup is close, the first danger is visible but far, and the first point comes within five seconds.
- **A reason for every loss.** The player sees what hit them: a flash, a sound, a pause of a few frames. Never a silent game over.
- **Risk pays.** The best scores need risk: a combo that drops when you play safe, a bonus for near misses, a pickup that sits next to danger.
- **Steps, not a slope.** Difficulty rises in levels with a banner and a sound, about every 15 to 20 seconds. Each level changes something the player can name.
- **A fast loop.** From game over to playing again takes one press and under two seconds.
- **A best score**, saved, shown on the title and the game-over screen, with "NEW BEST!" when it is beaten.
- **A fair first round.** A new player lasts at least 30 seconds; a good player can still lose inside three minutes in endless mode.

## Asset rules

- One hero, one or two kinds of pickup, two or three kinds of hazard. Each kind has its own shape and colour.
- A pickup worth more than the others looks different (a star among gems) and appears rarely.
- A new hazard kind is introduced alone, on an easy level, before it is mixed with others.

## Numbers

| What | Start with |
| --- | --- |
| First point | within 5 seconds |
| Level length | 15 to 20 seconds, or every 4 to 6 pickups |
| Lives | 3 |
| Points | 10 for the basic pickup, times the level; 50 for a rare one |
| Combo window | 1.5 to 2 seconds between pickups; multiplier up to 5 |
| Difficulty per level | plus 8% to 12% hazard speed, or one more hazard, not both every level |
| Hardest level | reached after 90 to 120 seconds; after that only the score grows |
| Quick round | 45 seconds; medium 90 seconds; endless: no clock, lives only |

Difficulty the player chose: Chill takes 25% off hazard speed and adds a life. Hard adds 25% and starts on level 2. Adaptive lowers the level by one after two quick losses and raises it after a long round.

## Common failures

- Three mechanics, none of them polished. Cut to the verb and the twist.
- Difficulty that rises too slowly: the first minute is boring. The second level must come inside 20 seconds.
- Difficulty with no ceiling: speeds grow until hits cannot be avoided. Cap every number.
- Score that only counts time alive. Give points for doing the verb.
- Random unfairness: a hazard that spawns on the player, or a pickup that cannot be reached.
- A game-over screen that needs three presses to leave.

## QA checks

- Play: `bot.play()` gets its first point inside `budget.score` and is still alive after 20 seconds.
- Flow: the losing bot reaches game over inside `budget.lose`, and one press starts a new round with the score back at zero.
- The event log of a played round shows a `level` event inside the first 25 seconds.
- Soak: two minutes of random input reach game over at least once and restart cleanly.
- Tuning: lives, level length, speeds, points and the combo window are in `tuning.json`.
