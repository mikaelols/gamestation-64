# Scoring rubric

How a built game is scored, by a person or by the judge (the QA Lead of [QUALITY.md](../docs/QUALITY.md), phase 3). Both use this page as it is: the person fills in [score-sheet.md](score-sheet.md), the judge gets this page in its prompt and answers in the JSON shape at the end. Version 1, 2026-11-16.

## Before scoring

1. **Gates come first and no score overrules them.** A game that failed a blocking gate did not ship and gets no rubric score: it counts as a failure in the results table.
2. **Read the brief**: its idea, options and tier (`evals/briefs/`), and its `tests` and `expect` lines, which say what this brief is there to probe.
3. **Look at the evidence** in the build's folder: `design.md` (with its acceptance criteria and cut list), `qa/report.json` and the screenshots in `qa/` (title, play, game over, each viewport). The judge may also play for about 25 actions; a person plays for at least three minutes (`npm run eval -- --play <run>/<build>`).
4. **Score against the tier.** A Quick sketch is not marked down for having one mechanic. Each criterion has a pass mark per tier (the thresholds below).

## The six criteria, 1 to 5

Every score names its evidence: a screenshot, a state value from the report, a moment in play ("at 40 s the HUD covers the hero"). A score without evidence is not used.

| Criterion | 1 | 3 | 5 |
| --- | --- | --- | --- |
| **Controls and feel**: responds at once; movement and animation follow the playbook | A control does nothing, or acts late; the hero slides or walks on the spot | Every control works and responds at once; movement is plain but correct | Movement has weight and snap; every action has a clear response; facings and animation always match |
| **Look**: one style, readable shapes, a legible HUD, clean pixels, a layout that holds | Things are hard to tell apart, text is unreadable, or the layout breaks at a target viewport | One consistent look, everything readable, the HUD is clear at 1280x720 and 1920x1080 (and 390x844 for touch) | It looks designed: a palette, a hierarchy, nothing out of place at any viewport |
| **Sound**: key events are audible and the mix is sane (technical evidence only for the judge) | Silent, or one sound for everything, or it clips | The main events (score, hit, lose) each have a sound and nothing is painfully loud | Sounds fit the events and the mood, and music if the tier has it does not tire |
| **Faithful to the pitch**: the promised features exist | The game is not the idea (a different game, or the template barely changed) | The idea is recognisable and the main promised features are there | Everything the pitch and the player's own extras promised is there, or openly in the cut list |
| **Depth and pacing**: something new within 30 seconds; difficulty and session length match the brief | Nothing changes after the first ten seconds, or it cannot be lost (or won) | Something new arrives within 30 seconds; the round length and difficulty match the options | It keeps changing for the whole session; the difficulty ramp feels tuned |
| **Polish**: title, how-to, pause, game over, transitions, feedback on every action | A screen is missing, or something reads as broken | Title, play, pause and game over all exist and read well | Transitions, feedback on every action, a how-to that teaches, a best score that matters |

A 2 or a 4 is in between. Use whole numbers.

## Pass marks by tier

| Criterion | Quick sketch | Arcade standard | Polished release |
| --- | --- | --- | --- |
| Controls and feel | gates only | 3 | 4 |
| Look | gates only | 3 | 4 |
| Sound | gates only | 3 | 3 |
| Faithful to the pitch | gates only | 3 | 4 |
| Depth and pacing | gates only | 3 | 4 |
| Polish | gates only | 3 | 4 |

A Quick sketch is still scored (the numbers are useful), but a low score is not a defect. A score under its pass mark at Standard or Polished is a **defect** with an owner.

## The brief's own checks

Each brief has a `tests` line. Answer it with **met**, **partly** or **missed**, and one sentence of evidence. The awkward cases, in particular:

| Case | Met when |
| --- | --- |
| Isometric hero with 8 facings | All 8 directions move the hero the right way on screen at one speed, and each plays its own facing (the controls gate checks this too); the hero sorts behind tall things to the north |
| Two players | Both control sets work at the same time without clashing; each player's score is shown; the game names the winner |
| Touch only | Everything can be done by tapping, nothing needs a key, targets are thumb-sized, the layout holds at 390x844 |
| Long session | No clock; something new keeps arriving for many minutes; the soak gate found nothing growing |
| Vague idea | A whole game came out (a goal, a way to lose, a reason to play again), not a tech demo |
| Too big for its tier | The design cut it to the tier's scope, the cut list says what went, and the game does not pretend to have it |
| Written in Norwegian | Record the language of the title, the HUD and the how-to. Until intake decides the language (phase 5), this is noted, not scored |
| Extras in the player's own words | Each extra is in the game, or in the cut list with a reason |

## Defects

Every defect has a **severity**, the **steps** to see it, the **evidence**, and an **owner**.

| Severity | Means |
| --- | --- |
| blocker | The game cannot be played to its end, or a promised control does not work |
| major | A player would notice in the first minute and think less of the game |
| minor | Noticeable, but the game is still good |
| nit | Only a careful look finds it |

Owners: `code` (the Lead Engineer), `design` (the Game Director), `art`, `audio`.

## You, and fun

The judge does not score fun. You do, on [score-sheet.md](score-sheet.md): fun 1 to 5, whether you would play it again, and what annoyed you. Your scores are the reference the judge is calibrated against (phase 3: within one point of you on 80% of scores).

## The judge's answer

```json
{
  "build": "lantern-keeper",
  "scores": {
    "controls": { "score": 3, "evidence": "..." },
    "look": { "score": 3, "evidence": "..." },
    "sound": { "score": 3, "evidence": "..." },
    "faithful": { "score": 3, "evidence": "..." },
    "depth": { "score": 3, "evidence": "..." },
    "polish": { "score": 3, "evidence": "..." }
  },
  "briefCheck": { "result": "met | partly | missed", "evidence": "..." },
  "defects": [{ "severity": "blocker | major | minor | nit", "owner": "code | design | art | audio", "steps": "...", "evidence": "..." }]
}
```
