# Evals

The fixed set of ideas every change to the forge's build pipeline is judged on ([QUALITY.md](../docs/QUALITY.md), "Evals: how we know it is better" and phase 0). A change stays when the score rises or the cost falls with no gate lost.

| File | What |
| --- | --- |
| [briefs/fixed.json](briefs/fixed.json) | 24 briefs: an idea, the dashboard's options and a tier, each with what it tests and what a good build looks like |
| [briefs/held-back.json](briefs/held-back.json) | 6 briefs kept out of tuning: run them only before a phase is called done |
| [suites.json](suites.json) | Which briefs a run builds: `baseline` (12 Standard builds, and 4 of them again with a Fable 5.2 Director), `fixed`, `held-back`, `smoke` |
| [rubric.md](rubric.md) | How a game is scored, by you or by the judge |
| [score-sheet.md](score-sheet.md) | Your sheet: fun, play again, what annoyed you |
| [results/RESULTS.md](results/RESULTS.md) | The results table: one row per pipeline version, suite and Director (live runs only) |
| `runs/` | Every run's builds: games, screenshots, reports. Not committed |

## Running it

```bash
npm run eval -- --dry                  # what the baseline would cost; nothing is built
npm run eval                           # the baseline, live: needs ANTHROPIC_API_KEY in .env.local, asks before spending
npm run eval -- --demo --suite smoke   # the runner itself, free: template games and a simulated bill
npm run eval -- --list                 # the briefs and suites
npm run eval -- --play <run>/<build>   # play one eval game in the browser, to score it
```

Other flags: `--table` (rebuild the results table), `--suite <name>`, `--briefs a,b,c`, `--director claude-fable-5-2`, `--no-pitch`, `--label "<what changed>"`, `--yes` (do not ask).

Each build goes through the same steps as one from the dashboard: the pitch, the Game Director's design, the Lead Engineer's tool loop and every gate of the headless runner. It makes no label artwork, installs nothing on the shelf and does not touch the wallet or the spending ledger in `.forge/`: eval spend shows up in the Console's cost page and in the results, not on the dashboard.

What a run leaves in `runs/<run>/`: `run.json` (everything), `report.md` (the builds, the failures ranked, Director against Director), `score-sheet.md` and `scores.json` (five games for you), and one folder per build with `pitch.json`, `design.md`, `plan.md`, `brief.json`, `game/`, `qa/` (the gate report and the screenshots), `job.json` and `result.json`.

## After a live run

1. Read `report.md`: the ranked failures are the "list of real failures" phase 0 asks for.
2. Check `cacheRead` in the engineer's usage of the first build (in `result.json`) before running more: if prompt caching does not work, a build costs about three times the estimate.
3. Play and score the five games on `score-sheet.md`, and put the numbers in `scores.json`. Then `npm run eval -- --table` puts your mean into the results table.

## Changing the set

Results only compare on the same briefs. Change a brief, add one or swap one only with a new `version` in its file, and say so in QUALITY.md's History. New held-back briefs each quarter (QUALITY.md, Risks). Original ideas only: no brief names an existing game.
