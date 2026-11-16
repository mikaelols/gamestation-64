# Your score sheet

Five games per eval run, about five minutes each. Every run writes its own copy of this sheet with its five games filled in (`evals/runs/<run>/score-sheet.md`); this page is the blank. Play each game with `npm run eval -- --play <run>/<build>`, then fill in its block. The six rubric criteria are in [rubric.md](rubric.md); fun is yours alone.

Scores are whole numbers, 1 to 5. Leave a line empty rather than guess.

---

## Game: ____________  (brief: ____________, tier: ____________)

| | Score | A few words |
| --- | --- | --- |
| **Fun** | | |
| Controls and feel | | |
| Look | | |
| Sound | | |
| Faithful to the idea | | |
| Depth and pacing | | |
| Polish | | |

**Would you play it again?** yes / maybe / no

**What annoyed you** (what felt wrong, not how to fix it):

-

**The brief's own check** (its `tests` line): met / partly / missed. Why:

---

When the five are done, put the numbers into the run's `scores.json` (the runner writes it with empty slots), so the results table can show your mean.
