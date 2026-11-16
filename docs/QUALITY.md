# Game quality plan

How the Cartridge Forge ([FORGE.md](FORGE.md)) gets from "a game that loads" to "a game worth playing". Version 7, 2026-11-16.

**Phase 1 is built** (15 November 2026): the engine and the kit, the templates with their bots, the headless runner and its gates, the first playbooks, a Lead Engineer with tools and a Game Director who writes a design instead of code contracts. [What phase 1 built](#what-phase-1-built) says what exists, what was read differently from this plan and what was cut. **Phase 0 is prepared** (16 November 2026): the eval set, the rubric, the score sheet and an eval runner with a dry run are in `evals/`, so the baseline can start the day a key exists ([Evals](#evals-how-we-know-it-is-better)). **The baseline itself has not run. Everything else is still a plan, and nothing is measured**: no live build has run, because there is no API key yet. The plan covers what is wrong with game creation today, who should make a game (the agents), what they need (an engine, playbooks, art, sound, tools) and how we know the result is good (QA and an eval set). What it does to cost is tracked in [PRICING.md](PRICING.md).

## The short version

1. **Nobody has run the live pipeline yet**, so today's quality is unknown. Step zero is a baseline on a fixed set of ideas: the set and the runner are built, the run waits for an API key.
2. **The ceiling was low by design.** Until phase 1, games were drawn with shapes and emoji, written by builders who could not see each other's code or run anything, and checked by pressing a few keys. Prompting could not fix that.
3. **Give the team an engine and a kit.** Phaser plus a small Gamestation kit (input, sprites and animation, isometric maths, sound, save, test hooks), and a working template per perspective to start from.
4. **Write the craft down as playbooks**, one per perspective, genre and craft topic. This is where "an isometric hero needs eight facings of walk frames" lives: as a rule the Art Director must follow and QA can check.
5. **A small studio, not a crowd.** Game Director, Art Director, Audio Director, Lead Engineer, QA Lead. Each owns one artifact. The Producer is code.
6. **Engineers get tools.** They read, edit and run the game, look at screenshots, and fix what they see.
7. **Real art and sound through a manifest.** The Art Director lists every sprite, facing and animation; code generates, checks and packs them; the game runs on placeholders until they arrive. OpenAI's image models, which already paint the labels, make most of the art. Walk cycles in many directions are the unsolved part and get a test of four routes.
8. **An independent QA that plays and looks.** Bots give hard gates, a separate judge scores screenshots against a rubric, and you score a sample by hand.
9. **Measure every change** on the same set of ideas, and keep what raises the score per dollar.
10. **It costs more.** A Standard game probably lands at $4 to $8 and 12 to 25 minutes, against about $2 and 10 minutes before phase 1 (about $2.70 and 8 to 20 minutes after it). These are estimates until measured.

Built so far: points 3, 4 (the first playbooks) and 6, the bots and gates of point 8, of point 5 the Producer, the Game Director and the Lead Engineer, and for point 9 the eval set and its runner (not yet run live).

## What phase 1 built

Built on 15 November 2026 without an API key. Everything here is verified by tests, by the template bots and by the headless runner; nothing is verified by a live build.

| Piece | Where | State |
| --- | --- | --- |
| Engine | Phaser 4.2.1, pinned in `server/forge/engine.js` and as an exact version in `package.json`; each game gets its own copy as `kit/phaser.min.js` | built |
| Kit | `server/forge/kit/`: `boot`, `input`, `assets`, `actor`, `iso`, `audio`, `ui`, `fx`, `tuning` (with `save` and `ramp`), `qa` | built |
| Templates | `server/forge/templates/`: `single-screen` (Spark Sweep), `top-down` (Hedge Hustle), `side-scroller` (Dusk Dash), `isometric` (Glimmer Grove) and `grid-puzzle` (Frost Glide) | built; each passes every gate |
| Headless runner | `server/forge/runner/`, `npm run qa`: seven gates, screenshots, a report per run | built |
| Playbooks | `server/forge/playbooks/`: `gs64-kit`, `phaser`, `single-screen`, `top-down`, `side-scroller`, `isometric-2to1`, `grid-puzzle`, `arcade`, `game-feel`, `controls-and-touch` and `screens-and-hud` | written |
| Lead Engineer | `server/forge/agents/lead-engineer.js`, `loop.js`, `tools.js`: `view`, `create`, `str_replace`, `run_checks`, `playtest`, `screenshot`, `phaser_docs`, `hand_over` | built; live behaviour unverified |
| Game Director | `server/forge/agents/game-director.js`: writes `design.md` with its scope, cut list and acceptance criteria; signs off | built; live behaviour unverified |
| Producer | `server/forge/live.js`: stages the template, runs the loop, the gates, the rounds of changes and the budget | built |
| Demo mode | A themed template game, put through the real gates | built |

**Read differently from this plan**

* **How games load the engine.** Each game carries its own copy, loaded by a plain script tag before the game's modules, so `Phaser` is a global and nothing is imported from outside the game folder. The copy comes from `node_modules`, so `package-lock.json` fixes the bytes.
* **Engine documentation.** The plan named Phaser's docs MCP server. The installed package ships the same guides as skill files for exactly the pinned version, and its type definitions, so `phaser_docs` reads those: offline, free and testable. The MCP server stays an option for development.
* **The server-side playtest** was listed under phase 0. The engineer's tools needed it, so it is built now: playwright-core driving the Edge or Chrome that is installed.
* **Bots.** Each game ships a `bot.js` that says how this game is played: how to do well, how to lose, what each action button must cause. The gates themselves are in the runner, where the engineer cannot change them. The engineer keeps the bot in step with the game, which is a known soft spot until the independent QA Lead of phase 3 exists.
* **Fix rounds.** A failed gate goes straight back to the engineer inside its own loop: a hand-over is only accepted when every blocking gate passes. The tier's rounds (0, 1, 2) are now rounds of changes the Director may ask for after seeing the result.
* **A failed gate never ships.** When the turns run out and a blocking gate still fails, the build fails and the coins are returned. The old pipeline let such a game through.
* **Who picks the view.** Intake is not built (phase 5), so the Director picks the template and the movement in its design, from a catalogue in its brief.
* **Dashboard.** The team panel shows the parts of the game that the one engineer is making, not one helper per file. Phases and events are unchanged.
* **One clock, one dice.** In every kit game `Math.random` is the kit's seeded generator, and a test run owns the clock, `Date.now` included (Phaser's tweens read it). That is what makes the next point possible.
* **A seventh gate: replay.** The same seed and the recorded input must give exactly the same game. Required for templates, a warning for built games.
* **A rule turned into a gate.** An isometric hero who walks 8 ways must have 8 facings, each with idle and walk frames: the manifest check and the controls gate both fail without them.

**Cut from phase 1, and where it went**

* ZzFX and library sound: phase 2. The kit has its own small synth with a default pack of 20 effects and three loops.
* Real art: phase 2, as planned. Every picture is a placeholder shape that the kit draws from the manifest entry, so a phase 1 game looks like its template.
* `delegate` and the Gameplay Engineers for Polished builds: not built. Polished gets more turns instead.
* The `difficulty` module beyond `ramp()`, and focus navigation for gamepads in `ui`: not built.
* Playbooks not written yet: the genres other than arcade (`platformer`, `shooter`, `racing`, `puzzle`, `sports`, `adventure`) and the craft topics `difficulty-and-pacing`, `pixel-art`, `sound`, `two-players` and `accessibility`.
* The asset gate (phase 2), the judge (phase 3), intake questions and the originality check at intake (phase 5). Until then the Director's instructions carry the "original games only" rule.
* The Phaser docs MCP entry in `.mcp.json`: not added, because it changes your Claude Code setup. Say the word.
* The baseline, and "live games beat the baseline": phase 0 needs an API key. Everything of phase 0 that needs no key was built in version 7. **Nothing about live quality or live cost is measured.**

**How to check it.** `npm test` runs the kit, the checks, the playbooks and the tools, the pipeline with a scripted client (and once with the real headless browser), demo mode, every template through every gate, and the pricing tables. `npm run qa -- isometric --out qa-out` shows the gates on one template and keeps the screenshots.

## Where game creation stood, and what phase 1 changed

| Area | Before phase 1 | What it cost us | After phase 1 |
| --- | --- | --- | --- |
| Evidence | The live path had only run against a scripted fake (`server/forge/test-live.mjs`). | No baseline. We do not know which problems are real. | Unchanged. The fake now emits tool calls and the gates are real, but no live build has run. |
| Technology | "No build step, no libraries, no CDN, no network calls, no external assets", graphics "drawn procedurally" with "emoji text". | No sprites, no animation frames, no tilemaps, synth beeps only. The shelf's own showpiece, Vikersund GP, is a 920 KB three.js build: a different league. | Phaser 4 and the kit: sprites, animations by facing, depth, cameras, physics. The art is still placeholder shapes until phase 2. |
| Builders | One request per file, and the reply was the file. They could not read the other files or run the game. | Integration depended on the Director writing a perfect contract. Fixes were whole-file rewrites. | One Lead Engineer with tools: it reads, edits, checks, test-plays and looks at the game. |
| Director | Designer, architect and reviewer in one. It wrote exact exports for the builders and reviewed line counts and check results. It never saw the game run. | The dearest model spent its tokens on plumbing, and its mistakes cascaded into every file. | Writes `design.md` and signs off. It gets the hand-over, the test report and two screenshots. |
| QA | A three-second smoke test. `finish` let a game through with known errors once the fix rounds were used up. | Nothing checked that the controls match the label, that you can win or lose, how it looks, or whether it is fun. | Seven gates by code, and a failed gate never ships. Nothing judges looks or fun yet (phase 3). |
| Craft knowledge | About forty lines of general rules. | Nothing about perspectives, genres, game feel, or what a set of assets must contain. | The first playbooks, handed out four to six per game. |
| Scope | Tiers set builder counts and fix rounds, not content. | Nothing stopped an idea that is too big for its budget. | The tier's scope is in the Director's brief and the design must state a cut list. Code does not measure the scope. |
| Intake | The idea plus general options. No question about perspective, movement or art resolution. | The biggest technical choices are guesses. | Unchanged. The Director picks the template. |
| Recovery | A late failure throws the whole run away. | The player is refunded and we pay. | Unchanged, except that a failed gate goes back to the engineer while turns are left. |

Worth keeping, and kept: the phases and the live dashboard, cost metering and spending caps, the static checks, staging and install, the preview step, coin holds, the offline tests and demo mode.

## What is known to work

Anthropic published results from a harness built for this kind of job (["Harness design for long-running application development"](https://www.anthropic.com/engineering/harness-design-long-running-apps), 2026). The parts that matter here:

* One agent alone built a retro game maker in 20 minutes for $9. It looked fine and the game did not respond to input. A planner, a generator and an evaluator took 6 hours and $200 and produced something playable.
* Models grade their own work too kindly. A **separate evaluator**, tuned to be sceptical and given hard thresholds, made the difference. It tested the running app in a browser, not by reading code.
* The **planner says what and why, not how.** When it wrote implementation detail, its errors cascaded into the build.
* Every part of a harness encodes a guess about what the model cannot do alone, and those guesses go stale. Their advice: "find the simplest solution possible, and only increase complexity when needed."
* Claude cannot hear. Audio checks stay technical.

We make small games, not full applications, so the scale is far smaller. The shape carries over.

### What developers report, September to November 2026

**Reddit could not be read for this plan.** The site blocks Anthropic's crawler, so `r/aigamedev` and `r/ClaudeGameDev` are missing here. What follows comes from Hacker News threads, developers' own write-ups and public tool tests. Vendor posts are marked as such in the sources. Threads you save or paste can be added.

**Broad agreement**

* **Code is the reliable part. Feel, taste and fun are not.** Agents are strong at scaffolding, tooling, tests, refactors and prototypes, and weak at game feel, polish, level design and new mechanics. A person still supplies the taste.
* **The agent has to run and see the game.** The same practices keep coming up: headless runs, screenshots compared with the previous build, simulated input, one seeded source of randomness, player actions recorded as commands that can be replayed, tuning numbers kept outside code, and game logic kept apart from rendering.
* **Verification grows with the game:** types, lints, headless simulations, a test for every fixed bug, bots for balance. Then a human plays and reports what feels wrong, not how to fix it.
* **Text-first stacks suit agents:** Godot (text scene files and a headless command line) and web stacks such as Phaser and three.js. Unity and Unreal are harder for agents to read and drive.
* **Small steps, each verified.** Long sessions lose context, and people who stop understanding their own code abandon the project.
* **Art: single pictures are easy, consistent animation is not.** The working recipe is the same everywhere: lock one approved reference, generate a whole strip in one request, normalise the frames, and budget for cleanup. Pick a style the tools can really produce, and test that before anything else.
* **More process is not a better game.** A widely used Claude "game studio" template (49 agents, 39 thousand stars) reports its own blind test: a one-page brief against 30 documents written over 58 minutes. Both produced a running game, and two reviewers and a playtester ranked the heavy process last.

**Where opinion splits**

* **Whether AI-made games are welcome.** A November thread on indie development with AI was about a third positive, a third mixed and a third negative. Many accept AI for code and object to AI art.
* **Which model is best.** Rankings contradict each other and many come from vendors. Claude models often lead one-shot browser-game tests and GPT models in Codex are close. Our own eval set has to decide.
* **Whether "a complete game from a prompt" is real.** The closest public project to this forge (Claude Code skills that build Godot games, March 2026) cost $1 to $3 a game and had a vision model checking screenshots. Commenters still found the games lifeless, with poor physics and little to do, and its author named animation as the main gap. Passing visual checks is not the same as being worth playing.

**What changed around us**

* **Stores are pushing back on volume.** Itch.io's new game pages doubled between August and the end of October 2026 while downloads did not. It deleted terabytes of AI uploads, hid bulk uploads from search, extended AI disclosure and added a filter to hide AI games. Guides to Steam's 2026 form say AI-made content that ships must be disclosed, sound included.
* **Claude declines to clone.** Around 27 October 2026 Anthropic added a rule to Claude Code against recreating a specific existing game, even renamed. Original games and games in a genre are unaffected. The forge calls the API with its own prompts, so that exact rule does not reach it, but the usage policy behind it does.

**What this changes in the plan:** OpenAI moves to the front of the art pipeline and walk cycles get a test of four routes ([Art and sound](#art-and-sound)); the kit gains replayable input and tuning numbers outside code; intake steers copies of named games to original designs; every game records what was AI-made; and the roster stays lean.

## Principles

1. **Measure before and after.** A change is good when the eval set says so.
2. **Raise the floor with code, not prompts.** An engine, a kit, templates and checks make the right thing the default.
3. **Write craft down once.** Playbooks, not folklore in prompts.
4. **Few agents, one artifact each, and the maker never judges.**
5. **Models decide what, code does how.** Generation, slicing, packing, checks, retries and budgets are code.
6. **The game runs at every step.** Template first, placeholders next, final art last.
7. **Small and polished beats big and broken.** Scope is budgeted per tier and the Director cuts to fit.

## The pipeline

```
 idea and options
       │
     INTAKE ──▶ PREVIEW ──▶ DESIGN ──┬──▶ ART ────────────┐
     classify,  pitch,       Game     │   bible, manifest,  │ final assets replace
     2 to 4     label,       Director │   generate, check   │ placeholders by id
     questions  target mock           │                     ▼
                                      ├──▶ AUDIO ───────▶ BUILD ──▶ QA ──▶ FIX ──▶ SIGN-OFF ──▶ shelf
                                      │   manifest        Lead       gates,  routed   truth pass
                                      └──▶ template,      Engineer   judge   to owner
                                          plan            on the kit
```

| Stage | Who | Produces (in `.forge/jobs/<id>/`) | Gate |
| --- | --- | --- | --- |
| Intake | code and a small model | `brief.json`: idea, options, language, perspective, movement, art resolution, goal type | none |
| Preview (exists) | Pitch writer, Art Director | pitch, label, a target mock of the game screen, an asset and scope summary | the player approves; coins are held |
| Design | Game Director | `design.md` | scope fits the tier; acceptance criteria are listed |
| Art | Art Director, asset pipeline | `art/bible.json`, `art/manifest.json`, packed sheets | asset checks; contact-sheet review |
| Audio | Audio Director, asset pipeline | `audio/manifest.json`, sound files or synth parameters | technical checks |
| Build | Lead Engineer | `plan.md`, the game | the definition of done |
| QA | bots, QA Lead | `qa/report-N.json` with evidence | gates and thresholds |
| Fix | the owner of each defect | changes | QA again, rounds by tier |
| Sign-off | Game Director | `release.json`: final title, controls, description, credits, and a record of what was AI-made (code, art, sound) | the text matches the built game |

Art, audio and build run side by side. Asset jobs take minutes, so the engineer starts on placeholders at once and nothing waits.

Intake gains four things: the **language** (the game speaks the language of the idea unless told otherwise), the **perspective**, the **movement** (4-way, 8-way, free) and the **art resolution**. A small model reads the idea, proposes them, and asks two to four questions taken from the playbook, each with a default. It also checks **originality**: an idea that asks for a copy of a named game is steered to an original take on the genre, with its own name, characters and art. Claude declines straight copies, stores remove them, and a refusal ends the build with the coins returned.

## The game kit

**Engine: Phaser, pinned to one exact version, copied into each game.** It brings sprites, animation, tilemaps, cameras, physics, input, sound and scenes, it is the most widely used 2D engine on the web so the models write it fluently, and it is MIT-licensed. Phaser 4 came out in April 2026 (4.2.1 in July). It keeps the Phaser 3 API for scenes, sprites, physics, input, tilemaps, audio and tweens, and changes filters, masks, tint and lighting. Phaser publishes material for agents: every docs page as Markdown, an index, and a docs MCP server.

Recommendation: **Phaser 4**, with a "what changed since 3" sheet in the engine playbook and a static check that rejects the removed calls. Fall back to 3.90 if the eval set shows API mistakes. Isometric tilemap support has to be confirmed against the pinned version; the kit carries its own isometric maths either way. three.js, already a dependency of the shelf, is the later path for 3D ideas.

On top sits a small **Gamestation kit**, so that every game gets the dull parts right:

| Module | What it gives |
| --- | --- |
| `boot` | Engine settings for pixel or smooth art, integer scaling, resize, pause on blur, P pauses, Escape left alone, errors reported to the forge |
| `input` | One action map over keyboard, gamepad and touch (a virtual stick and buttons on touch screens); 4-way and 8-way vectors with dead zones; two players on one keyboard |
| `assets` | Loads sheets from the manifest, creates animations named `id:animation:direction`, mirrors facings when the manifest says so, and draws a labelled placeholder with a facing arrow for any missing asset |
| `actor` | Facing from a movement vector without flicker, the right animation for state and facing, sorting by feet, shadow, hit flash, knockback, invulnerability frames |
| `iso` | Grid to screen and back (2:1), draw order from position and height, tile picking, screen-relative 8-way movement at constant world speed |
| `fx` | Screen shake (capped, off under reduced motion), particle presets, hit-stop, floating text, squash and stretch |
| `audio` | `sfx(id)` plays the generated file or a synth preset; a default sound pack for common events; music loops; unlock on first input; follows the console's Sound switch |
| `ui` | Pixel fonts, scaffolds for title, how-to, pause and game over, HUD anchors with safe areas, focus navigation for gamepads |
| `save`, `difficulty`, `tuning` | Storage under `gs64:<game>:` that cannot throw; ramps by time or score, the three session lengths, an adaptive option; every game number (speeds, timings, scores, spawn rates) in one `tuning.json`, so balance changes need no code |
| `qa` | `window.__gs64`: a state snapshot (scene, score, lives, player position, facing, animation), input injection, one seeded source of randomness, a time scale, an event log, and player input recorded as commands that replay a run exactly. Bots and the QA Lead drive the game through it |

**Templates.** One small, complete, working game per perspective: `single-screen`, `top-down`, `side-scroller`, `isometric`, `grid-puzzle`. Each has title, play, game over and restart, runs on placeholders, and ships with a bot script. The engineer starts from the template and changes it, so the game is playable from the first minute. The templates also replace demo mode's arena game.

The kit and the templates are written and tested by hand, without an API key.

**State after phase 1.** Every module in the table exists except `difficulty`, which is only `ramp()` in `tuning`. `assets` draws a placeholder for every entry (files arrive with phase 2, and a manifest entry with a `file` already loads it and mirrors its facings). `audio` is the kit's own synth (ZzFX comes with the Audio Director). `ui` has text, the HUD and the title and game-over screens, without focus navigation for gamepads. Each module starts with its API as a comment, which is what the engineer reads. Templates that exist: `single-screen` (Spark Sweep), `top-down` (Hedge Hustle), `side-scroller` (Dusk Dash), `isometric` (Glimmer Grove) and `grid-puzzle` (Frost Glide). They replaced demo mode's arena game.

## Playbooks

A playbook is one page of craft for one topic, in the Agent Skills format (`SKILL.md` with a name and a description), so it also loads as a skill in Claude Code, the Agent SDK or Managed Agents.

```
server/forge/playbooks/isometric-2to1/SKILL.md
  Decisions to make     movement model, tile size, camera
  Must have             rules the design and the code must meet
  Asset rules           what the manifest must contain
  Numbers               defaults that feel right
  Common failures
  QA checks             what the bots and the judge verify
```

| Group | First set |
| --- | --- |
| Perspective | `single-screen`, `top-down`, `side-scroller`, `isometric-2to1`, `grid-puzzle` |
| Genre | `arcade`, `platformer`, `shooter`, `racing`, `puzzle`, `sports`, `adventure` |
| Craft | `game-feel`, `controls-and-touch`, `screens-and-hud`, `difficulty-and-pacing`, `pixel-art`, `sound`, `two-players`, `accessibility` |
| Engine | `phaser`, `gs64-kit` |

The orchestrator picks them from the brief (perspective, genre, options) and hands each agent only the ones it needs: four to six per game, each under about 800 words.

**Written in phase 1:** `gs64-kit`, `phaser`, `single-screen`, `top-down`, `side-scroller`, `isometric-2to1`, `grid-puzzle`, `arcade`, `game-feel`, `controls-and-touch` and `screens-and-hud`. An action genre without its own playbook yet (platformer, shooter, racing, sports) borrows `arcade`; a puzzle or an adventure gets no genre playbook. The rest are written when their phase or their first game needs them.

**Worked example: an isometric pixel game with a hero who walks in every direction.**

| The playbook says | So the manifest holds | And QA checks |
| --- | --- | --- |
| A hero who moves 8 ways needs 8 facings. | `directions: 8`, and `mirror: true` when the character is symmetric: 5 drawn (S, SW, W, NW, N), 3 flipped. | Each of the 8 inputs moves the hero the right way on screen and plays `walk:<that facing>`. |
| Every facing needs idle and walk. Fighting adds attack, hurt and death. | Idle 4 frames and walk 6 frames: 80 frames, 50 drawn with mirroring. With a 5-frame attack: 120, 75 drawn. | Standing still plays `idle:<last facing>`. No sliding on a frozen frame, no walking on the spot. |
| All frames share one cell and one foot line. | `size: [64, 64]`, `anchor: [0.5, 0.9]`. | Asset check: equal cells, feet within 1 pixel from frame to frame. |
| Ground tiles are 2:1 diamonds. Tall things need a footprint. | 64×32 ground tiles in at least 3 variants; props with `footprint` and `height`. | The hero passes behind a tree when north of it and in front when south. |
| Diagonal movement is not faster, and the facing does not flicker. | Nothing: this is code (`actor`, `iso`). | Speed within 5% in all 8 directions; no facing change while a key is held. |
| Pixels stay square. | Art bible: integer zoom, nearest-neighbour scaling. | Screenshots show no blurred edges. |

That is the point of a playbook: the thing "not everybody thinks of" becomes a line the Art Director cannot skip and a check that fails loudly.

## The studio

| Agent | Model (effort) | Owns | Tools | Never |
| --- | --- | --- | --- | --- |
| **Producer** | none: it is code | Schedule, budget, retries, gates, refunds, events | all of them | makes a creative call |
| **Game Director** | Opus 5.5 (high) | `design.md`, the scope and cut list, the final sign-off | none: it writes documents | names files, functions or code |
| **Art Director** | Opus 5.5 (medium), with vision | `art/bible.json`, `art/manifest.json`, the target mock, accept or re-roll | request assets, review a contact sheet, re-roll one asset with a note | changes scope; hand-draws final art |
| **Audio Director** | Sonnet 5.5 (low) | `audio/manifest.json`, mix levels | request sounds, read the technical check | adds music the tier has no budget for |
| **Lead Engineer** | Sonnet 5.5 (medium; high for Polished) | `plan.md`, all code, the definition of done | view, create and edit files; run checks; playtest; screenshot; look up Phaser docs; delegate a module | changes the design; passes its own work |
| **Gameplay Engineers** | Sonnet 5.5 (medium) | One module each, when the Lead splits a Polished build | the same file and check tools | touch files outside their module |
| **QA Lead** | Sonnet 5.5 for early passes, Fable 5.2 for the verdict | `qa/report-N.json` | press, hold, tap, wait, screenshot, read state, set viewport | fixes anything; passes a game that failed a gate |
| **Pitch writer** (exists) | Sonnet 5.5 (low) | The pitch, and after the build the truth pass on description and controls | none | promises what the tier cannot deliver |

**Built in phase 1:** the Producer, the Game Director and the Lead Engineer. The engineer has `view`, `create`, `str_replace`, `run_checks`, `playtest`, `screenshot`, `phaser_docs` and `hand_over`; `delegate` and the Gameplay Engineers are not built. The Director of the old pipeline is gone.

**Why these models.** Opus 5.5 costs half of Fable 5.2 ($4 and $20 per million tokens against $8 and $40) and is Anthropic's default model for building. In this plan the two directors write documents, not code contracts, so the strongest model is kept for the one place where a kind judge would hurt most: the final QA verdict. Fable against Opus as Game Director is one of the first comparisons on the eval set. If Fable clearly wins, it can return as a Polished-tier feature. Since version 4 the pipeline that is built runs its single Director on Opus 5.5 as well (`MODELS.director` in `server/forge/pricing.js`). That Director still writes the whole code contract in one pass, the step where a stronger model is most likely to show, so the Fable runs in the baseline are also the test of that switch.

How the four that matter most work:

* **Game Director.** Writes `design.md`: the loop in one sentence, the first 30 seconds, the rules with their numbers, controls, progression, win and lose, the scope for this tier with a cut list, and 8 to 12 acceptance criteria QA will test ("the hero walks in 8 directions", "a first round lasts 60 to 120 seconds"). At sign-off it reads the QA report and chooses: ship, one more fix round, or cut a feature and ship.
* **Art Director.** Picks one style family for the whole game. Writes the art bible (resolution, palette, outline, light direction, perspective, tile size, proportions, font) and derives the manifest from the design and the playbook's asset rules. Reviews a contact sheet per character (rows are facings, columns are frames) and a board of everything together. Two re-rolls per asset at most, then the library or a placeholder.
* **Lead Engineer.** Starts from the template. Writes `plan.md`: scenes, systems, data, files, and where each playbook rule is met. Builds against placeholders, runs the checks and a playtest after each meaningful change, and hands over only when the definition of done holds.
* **QA Lead.** Independent and sceptical by instruction, calibrated with scored examples. Every score cites evidence. Every defect has a severity, steps, a screenshot or state dump, and an owner: code, art, audio or design.

**Definition of done** (the engineer's contract with QA): no console errors for 10 seconds; title to play to game over to restart without a reload; every control in the description works, P pauses, Escape is unused; the game's state is exposed to `qa`; every asset is referenced by manifest id; the layout holds at each target viewport; nothing allocates in the hot loop; game numbers live in `tuning.json`; each playbook rule is ticked in `plan.md` with the file that meets it.

**Specialists are playbooks, not agents.** A level designer or a writer joins as a playbook that the Director or the Engineer loads. A new agent is added only when the eval set shows a gap a playbook cannot close. The evidence points the same way: the 49-agent template's own test found that more documents and more roles did not make a better game.

Agents are data, in a shape that can move between harnesses:

```js
// server/forge/agents/lead-engineer.js
export default {
  name: 'lead-engineer',
  description: 'Builds the game on the kit from design.md and the manifests.',
  model: 'claude-sonnet-5-5',
  effort: { sketch: 'medium', standard: 'medium', polished: 'high' },
  playbooks: ['gs64-kit', 'phaser'], // plus the game's perspective and genre
  tools: ['view', 'create', 'str_replace', 'run_checks', 'playtest', 'screenshot', 'phaser_docs', 'delegate'],
  maxTurns: { sketch: 40, standard: 80, polished: 160 },
  prompt: '...',
};
```

## Art and sound

The manifest is the contract between art and code. The engineer codes against ids and animation names; the pipeline delivers files under those names.

```json
{
  "id": "hero",
  "kind": "character",
  "prompt": "small knight, red scarf, round helmet, readable at 48 pixels",
  "size": [64, 64],
  "anchor": [0.5, 0.9],
  "directions": 8,
  "mirror": true,
  "animations": {
    "idle": { "frames": 4, "fps": 6, "loop": true },
    "walk": { "frames": 6, "fps": 10, "loop": true }
  },
  "priority": "must",
  "source": ["openai", "library", "placeholder"]
}
```

**Who makes what.** OpenAI's image models move to the front. The forge already uses them for labels, they need no new account, and this autumn's public tests agree on what they are good and bad at.

| Need | First choice | Fallback | What we know |
| --- | --- | --- | --- |
| The hero's model sheet: every facing in one picture | OpenAI image, from the approved hero | library sprite | One request keeps design and palette together. Separate requests drift, as OpenAI's own guide says. Back views are reported as the weakest. |
| Props, pick-ups, icons, portraits, UI | OpenAI image with `background: "transparent"`, several of a family per picture | library; tiny icons authored as pixel grids, as `src/pixel.js` does | Static assets and icon families are the strong suit. The 2.6 models can also return SVG, for crisp UI. |
| Tiles | OpenAI image, drawn on a grid | Kenney packs (CC0: free in commercial work, attribution optional); a tileset tool | Seams have to be checked by code. |
| Backgrounds, target mock, label | OpenAI image | gradients and shapes | Already wired for labels. |
| Animation that stays in place: idle, attack, hurt, effects | OpenAI image: one sheet of up to 16 frames made from the model sheet, or an animated GIF from the 2.6 models | fewer frames; a tween in code | Tests report consistent 4×4 sheets, cells that sit a pixel or two off, and backgrounds that come back flat instead of transparent. The normaliser below exists for exactly that. |
| Walk and run cycles, in every facing | undecided: the four routes below | a two-frame bob in code on the model sheet | The weak spot of every image model: each pose looks right and together they do not make a stride. |
| Sound effects | ZzFX: a tiny synth whose parameters the Audio Director writes. Free and instant. | the kit's default pack | ElevenLabs makes 0.5 to 30 second effects, with a loop option, for the Polished tier. |
| Music | a CC0 library loop chosen by mood | a ZzFXM pattern | Generated music is a Polished option. Price quotes range from about $0.19 to $0.80 a minute. The Steam disclosures we saw name Suno for music and ElevenLabs for effects. |

**Four routes for walk cycles, tested on the same brief.** The isometric hero from the playbook example is the test. The direction bot, the asset checks and the judge decide, and the cost per character is recorded.

| Route | How | Reported | Cost |
| --- | --- | --- | --- |
| 1. One-pass sheet | OpenAI image draws all walk frames of one facing in one picture, from the model sheet | Good layout and identity, weak stride. It may be good enough at 48 to 64 pixels. | Cents to tens of cents a sheet. No new account. |
| 2. Sprite specialist | PixelLab: 4 or 8 facings, then animation from a template or a skeleton. Jobs take 2 to 5 minutes. | Fast, the widest toolset, silhouettes that wander between frames | A few cents a generation, plus a subscription |
| 3. Video to frames | A still, an image-to-video model with the idle pose pinned at both ends, the background keyed out, key frames picked, an atlas packed | Smooth motion. The public recipe covers side view only. | About $0.60 to $0.70 a clip, about $5 for a character with eight moves |
| 4. 3D to 2D | A 3D model, animated, rendered from 8 camera angles | The only route where the facings match by construction, and the one with the most steps | $0.30 to $0.60 a model by one report, plus rigging and rendering |

Route 1 comes first because it costs nothing to set up. A second route is added only if route 1 fails the direction bot or the judge.

**The normaliser** (code) turns whatever a model returns into what the kit expects: find the cells, key out the background, scale every frame of a character by one factor, align the feet to one line, snap to the pixel grid and the palette for pixel styles, mirror, pack.

**Checks every asset must pass** (code, not opinion): sizes and frame counts match the manifest; every facing is present; the background is transparent; frames are neither empty nor identical; feet stay within 1 pixel from frame to frame; colours fall inside the bible's palette after snapping; tiles join without seams; the file is inside its size budget. A failing asset is retried twice, then the next source is tried, then a placeholder ships and the QA report says so.

**Keeping one look:** one style family per game; the hero first, then everything else with the hero and the palette as reference; colours snapped to the palette; the Art Director's contact-sheet review.

**Sound:** every game gets the default pack on day one. The Audio Director lists events (what happens, how it should feel, how long) and the mix. Because Claude cannot hear, the checks are technical (length, loudness, silence, clipping), and your ears on the eval set are the real test.

## QA

Three layers, cheapest first.

**1. Gates, by code.** Pass or fail, and no judge can overrule them.

* Static: syntax and imports (exists), removed engine calls, anything that reaches for the network.
* Assets: the checks above.
* Boot: no errors for 5 seconds, every asset loads, the kit reports ready.
* Flow bot: start, play, lose or win, restart. Every documented control changes the state. In an N-way game, every direction moves the player and plays the matching animation.
* Soak bot: random input for two game minutes at a faster clock. No exception, no NaN position, no growing pile of objects, frame cost inside the budget.
* Screens: screenshots at each target viewport (1280×720, 1920×1080, and 390×844 when touch is requested), compared with the previous build so an unintended visual change shows up as a number.

**Built in phase 1:** the static gate (with the removed engine calls, the network and an untouched kit folder), boot, flow, a controls gate (every direction with its facing and animation, every action, a real key, pause, Escape), a play gate (the game's bot can score), soak, screens with a comparison against the previous run, and a replay gate that this plan did not have. The asset gate waits for phase 2. `npm run qa -- <template or game folder>` runs them by hand.

**2. The judge, by an agent with eyes.** The QA Lead gets the design, the rubric, the bot results and an evidence pack: screenshots of the title, play at three moments and game over, each facing of the hero, and the contact sheets. It may then play for about 25 actions. It scores 1 to 5:

| Criterion | What it means | Standard | Polished |
| --- | --- | --- | --- |
| Controls and feel | Responds at once; movement and animation follow the playbook | 3 | 4 |
| Look | One style, readable shapes, a legible HUD, clean pixels, a layout that holds | 3 | 4 |
| Sound | Key events are audible and the mix is sane (technical evidence only) | 3 | 3 |
| Faithful to the pitch | The promised features exist; it resembles the target mock | 3 | 4 |
| Depth and pacing | Something new within 30 seconds; difficulty and session length match the brief | 3 | 4 |
| Polish | Title, how-to, pause, game over, transitions, feedback on every action | 3 | 4 |

A score under its threshold is a defect with an owner. Quick sketch has gates only.

**3. You.** Fun is not something the judge can be trusted on. You score five games per eval run on a one-page sheet (fun 1 to 5, would you play it again, what annoyed you). Your scores calibrate the judge.

**The truth pass.** Before sign-off, the description, the feature list and the controls text are rewritten from the game that was built, and the flow bot confirms each control named on the cartridge.

Since phase 1 the playtest runs on the server (Playwright driving your installed Edge or Chrome, so no browser download), which gives fixed viewports and screenshots, lets builds finish with the dashboard closed, and makes batch evals possible. The in-dashboard playtest stays as a fallback for a machine where no browser can be started.

## Tools, MCP servers and skills

| Tool | What for | How it connects | Phase | Cost and licence | Checked |
| --- | --- | --- | --- | --- | --- |
| Phaser | The 2D engine | A file copied into each game | 1, built | Free, MIT | 4.2.1 is pinned and runs every template. Its package ships guides for agents as skill files, which `phaser_docs` reads |
| Phaser docs MCP (`https://phaser.io/oss/docs/mcp`) | Exact API look-ups for Claude Code while we build | MCP, read-only: `.mcp.json` for development | not used in phase 1 | Free | Not called. At build time the engineer reads the pinned package's own guides and type definitions instead, which need no network |
| ZzFX and ZzFXM | Synth effects and chiptune, from parameters the Audio Director writes | Copied into the kit | 2 (moved from 1: the kit has its own small synth for the default pack) | Free, MIT | Licence to re-check when copying in |
| Playwright (`playwright-core`) | Headless playtest, screenshots, bots | Node library, using Edge or Chrome | 1, built (moved from 0) | Free, Apache-2.0 | Runs every gate on this machine |
| Kenney packs | Library art, sound and fonts | A local indexed folder | 2 | Free, CC0 | Confirmed on kenney.nl |
| PixelLab | Route 2 for walk cycles, if the test calls for it: facings, template and skeleton animation, tilesets, isometric tiles | REST adapter at build time; their MCP server (`https://api.pixellab.ai/mcp`) in Claude Code while tuning | 2, only if needed | Subscription plus a cost per generation. Their API page lists estimates of a few cents a call (a 64×64 character about $0.04). | Tools and endpoints read from their docs. Animation prices and the commercial licence still to confirm. |
| OpenAI image | Label (exists), target mock, model sheets, static sprites, tiles, UI, animation sheets | The existing adapter, extended with reference images | 2 | By token: cents for a draft, perhaps tens of cents for a final high-resolution sheet | Transparent backgrounds, reference images, and GIF and SVG output on the 2.6 models are in their guide. The forge still names a 2.5 model: move it after a test call. |
| ElevenLabs | Generated effects and music for Polished | REST adapter; their official MCP server is optional for development | 2 | Paid plan; commercial terms to confirm | Endpoint and parameters read from their API reference |
| An image-to-video model | Route 3 for walk cycles | REST adapter through a model host. A public MIT-licensed agent skill shows the recipe. | later | About $0.60 to $0.70 a five-second clip | Read from the skill's README; not tried |
| Retro Diffusion | Pictures drawn on a true pixel grid, as an alternative for pixel styles | REST adapter | later | About $0.015 to $0.18 a picture, by a competitor's account | Not confirmed |
| `sharp` | Slicing, keying, palette snapping, packing | Node library | 2 | Free, Apache-2.0 | Standard |

**How MCP is used, and where it is not.**

* **In Claude Code, while we build the forge:** the Phaser docs server from Phase 1. PixelLab's and ElevenLabs's servers when we tune the asset pipeline. Those two need your accounts.
* **In the forge, at build time:** the Phaser docs server, through the Messages API's MCP connector. The art and sound vendors go through REST adapters instead. The Art Director decides what to make and code makes it: in parallel, with retries and a budget, and with no model sitting in a job queue. PixelLab's MCP server and REST API expose the same generators.
* **If the build moves to the Agent SDK** (next section), the same tools attach as MCP servers without a rewrite.

**What I searched and did not find.** The Claude connector registry has no connector for sprites or sound effects (its ElevenLabs entry manages voice agents). Your Claude account has no game skills. The plugin directory has two community plugins near the topic (a set of 52 UI sounds, and a general asset-generation service); neither is vetted or needed. So the playbooks are ours to write. Anthropic's public skills repository and Phaser's agent material are worth reading for the QA and engine playbooks. A third-party skill gets a licence and content review before it is used, because a skill is instructions that agents follow. **Reddit is closed to these tools:** the site blocks Anthropic's crawler, so search, fetch and the browser all refuse it, and mirrors of it are not used. Threads you save into the project or paste into the chat can be read and added to the evidence above.

## Where the agents run

**Now, built in phase 1: our own orchestrator and our own agent loops on the Messages API.** The phases are known in advance, so the top level is a workflow in code. Inside a phase, the Engineer and the QA Lead are real agents with tools. This keeps the offline tests (a scripted fake can emit tool calls), exact control of every request and its cost, and no new runtime.

**Kept portable on purpose.** Agent definitions mirror the Agent SDK's `AgentDefinition`. Playbooks are `SKILL.md` folders. Each tool is one plain async function with thin adapters, so it can be exposed to our loop, to an Agent SDK in-process MCP server, or to Managed Agents.

**Later, measured in Phase 4:**

| Option | Gives | Costs |
| --- | --- | --- |
| Claude Agent SDK for the Engineer and the QA Lead | Claude Code's loop: file tools, subagents, skills, hooks, session resume, a spend cap (`maxBudgetUsd`), tool results that can be images | It runs the Claude Code binary; harder to test offline; its built-in sandbox covers Linux and macOS, so on Windows the agents would run without a shell tool; it must be kept away from your personal Claude Code settings; products must use API keys, not a Claude login |
| Managed Agents | Anthropic hosts the loop and a container per session; a rubric-graded "outcome" loop; multi-agent rosters | Beta; a larger move; fits a hosted forge more than a local one |
| Advisor tool | The Sonnet engineer consults a stronger model (Opus 5.5 or Fable 5.2) at hard decisions only | Beta; one more thing to tune |

## Evals: how we know it is better

* **The set.** 24 fixed briefs (idea, options, tier) and 6 held back. They cover every genre and perspective, and the awkward cases: the isometric hero with 8 facings, two players, touch only, a long session, a vague idea, an idea far too big for its tier, an idea written in Norwegian.
* **Recorded per run:** gates passed, rubric scores, defects by severity, cost, minutes, fix rounds used, asset failures. Results live in `evals/` with one table that grows by a row per pipeline version.
* **The rule.** A change stays when the score rises or the cost falls with no gate lost. The held-back briefs are run before a phase is called done.
* **Cost.** Twelve Standard games cost about $16 to $40 on the pipeline as it is after phase 1 (an estimate, without label artwork), and the whole baseline, with its four Fable builds, $22 to $56, typical $39 (`npm run eval -- --dry`). With the whole plan in place perhaps $50 to $100. It comes out of the same monthly credits as everything else.

**Built for phase 0 (version 7), without an API key.** Nothing here has run live.

| Piece | Where | State |
| --- | --- | --- |
| The set | `evals/briefs/fixed.json` (24) and `held-back.json` (6): an idea, the dashboard's options and a tier, in the job spec's shape, each with what it tests and what a good build looks like. Every genre and every template; the awkward cases, plus a gamepad brief, an accessible one and an isometric puzzle. Original ideas only | written; checked by `npm run test:forge` (each option must survive the dashboard's own `cleanSpec` unchanged) |
| Suites | `evals/suites.json`: `baseline` (the 12 Standard briefs, 4 of them again with a Fable 5.2 Director), `fixed`, `held-back`, `smoke` | written |
| Rubric | `evals/rubric.md`: the six criteria with anchors at 1, 3 and 5, pass marks by tier, the brief's own checks, defects with severity and owner, and the judge's JSON answer. The same page for you and for the judge | written |
| Your sheet | `evals/score-sheet.md`; every run writes its own with five games filled in, and a `scores.json` for the numbers | written |
| Runner | `npm run eval` (`scripts/eval.mjs`, `server/forge/eval.js`): builds the briefs one at a time through the pitch, `runLive()` and the real gates, outside the browser; records per build the gates, cost per role, minutes, engineer turns, change rounds, rejected hand-overs, the game folder and the screenshots; per run a report with the failures ranked and Director against Director; and the results table `evals/results/RESULTS.md`, one row per pipeline version, suite and Director | built; proven in demo mode over 3 briefs with the real browser, and scripted in `npm run test:forge` |
| Dry run | `npm run eval -- --dry`: the cost of a run from `server/forge/pricing.js` before anything starts, with the hard ceiling of every spending cap | built |

Read differently from this plan: eval builds make no label artwork (it is billed by OpenAI and is not what is being measured) and do not touch the wallet or the spending ledger in `.forge/`; their spend is in the results. A Director other than the pipeline's own is passed to `runLive()` per build, so the Fable runs need no code change. Builds live in `evals/runs/` (not committed); the result files and the table in `evals/results/` are.

## Scope, cost and time by tier

Tiers become budgets of content, not counts of builders.

| | Quick sketch | Arcade standard | Polished release |
| --- | --- | --- | --- |
| Mechanics | 1 | 1 and a twist | 2 or 3 that combine |
| Content | endless, or one level | 3 levels, or an endless run with 3 phases | 5 or more levels or modes, and a finale |
| Art | the template's look, recoloured; library | library first, up to 6 generated assets, 1 animated hero | art-directed: up to 20 generated assets, animations per playbook |
| Sound | default pack | 8 tailored effects, 1 library loop | 12 or more effects, 2 music loops |
| QA | gates | gates, 1 judge pass, 1 fix round | gates, 2 or 3 judge passes, art re-rolls |
| Player | approves the pitch | approves pitch and target mock | plus one round of notes on the first playable (later) |

| | After phase 1 (estimate) | With the whole plan (estimate) | Build time, whole plan |
| --- | --- | --- | --- |
| Quick sketch | $1.00 | $0.90 to $1.80 | 4 to 8 min |
| Arcade standard | $2.70 | $4 to $8 | 12 to 25 min |
| Polished release | $5.78 | $14 to $28 | 30 to 60 min |

Where a Standard game's money goes, roughly: engineer $1.50 to $3, QA $0.80 to $1.80, Director and Art Director $0.50 to $0.70 (on Opus 5.5), assets $0.30 to $1.50, one fix round $0.70 to $1.50. The art and sound vendors bill separately from Anthropic, so that part never comes out of the Max plan's API credits.

**What it does to prices.** If these estimates hold, 100 and 250 coins would not cover Standard and Polished. At the pricing plan's 60% target they would need roughly 140 to 285 and 495 to 990 coins, and Quick sketch 30 to 65 against 40 today. After phase 1 the estimates leave 62% to 67% at the current prices (the engineer's loop used most of the room that the cheaper Director had made), so the next phases have little room left before prices must move. Two cost levers are already in these numbers: Opus 5.5 for the two directors and the Sonnet judge for early passes. Still to pull: library art before generated art, and fewer judge passes. No price changes until costs are measured; then [PRICING.md](PRICING.md) is re-derived.

## Rollout

| Phase | What | Needs | Done when |
| --- | --- | --- | --- |
| **0. Baseline** | **Prepared** (version 7): the eval set, the rubric, your score sheet, the runner and its dry run. **Not run**: the pipeline as it is after phase 1 on 12 ideas, and 4 of them again with a Fable 5.2 Director; you score 5 | An Anthropic API key and about $40 of credits ($22 to $56 by the dry run; at most $96 if every build hit its cap) | A baseline table and a ranked list of real failures (the runner writes both). It is now also the first measurement of phase 1 |
| **1. Kit, templates, playbooks, an engineer with tools** | **Built** (version 6): Phaser 4.2.1 and the kit; the templates with their bots; the first playbooks; the Lead Engineer loop in place of the blind builders; a Director who writes design, not contracts; gates from bots | Nothing new. The kit and templates needed no key. | Templates pass their bots: **yes**. Live games beat the baseline on gates and feel: **not known**, it waits for a key and phase 0 |
| **2. Art and sound** | Bible, manifest, placeholders; the library index; the OpenAI adapter with reference images; the normaliser, asset checks and packing; the walk-cycle test of four routes; Audio Director, default pack, ZzFX | An OpenAI key (labels already use one). A second vendor only if the walk-cycle test calls for it | The isometric brief ships with 8 facings that pass the direction bot |
| **3. QA Lead and fix loop** | Evidence pack, the judge, calibration on your scores, routed fixes, the truth pass | Your scores on about 20 games | The judge is within one point of you on 80% of scores |
| **4. Tuning** | Model and effort per role (Fable against Opus as Game Director first), fast mode for the directors, the advisor, our loop against the Agent SDK, cost levers; reprice the tiers | An eval budget | The best score per dollar per tier; prices re-derived |
| **5. Player loop** | Adaptive questions, the target mock in the preview, a notes round on the first playable (the "Remix" row in PRICING.md) | | |
| **6. Later** | A 3D path on three.js, more genres | | |

Phase 1 is built, in the order this plan gave: the engine pin, the kit's core, the `single-screen` and `isometric` templates with their bots, the headless runner, eight playbooks, the engineer loop and the new Director prompt, then the remaining templates. Phase 0 starts the day a key exists (`npm run eval`), and its first live builds are also the first test of phase 1: expect to tune the two agents' instructions, and check that prompt caching works on the engineer's conversation before any larger run.

## Risks

| Risk | Guard |
| --- | --- |
| Cost runs away | A budget per phase as well as per build; caps on turns; assets and judge passes counted per tier |
| Prompt caching does not work on the engineer's long conversation, and a build costs three times the estimate | The conversation is append-only and the prompt never changes; the turn caps and the spending cap bound a build; read `cacheRead` of the first live build before running more |
| The engineer weakens its own test bot | The gates are in the runner, out of its reach; the bot only says how the game is played; the independent QA Lead comes in phase 3 |
| The judge is too kind | Gates it cannot overrule; scored examples; evidence required; your scores as the reference |
| Mixed art styles | One family per game, palette snapping, hero-first references, contact-sheet review |
| A vendor is slow, down or changes price | Each asset has a chain of sources ending in a placeholder; the game never waits on art |
| The engine API drifts from what the models remember | One pinned version, the engine playbook, the docs server, a static check for removed calls |
| Builds take too long to watch | Builds finish with the dashboard closed; a toast and the shelf show the result |
| Generated code and assets from strangers | Agents get no shell; file tools are confined to the job folder; games move to their own origin before any public launch (already in PRICING.md) |
| Licences | A `credits` list per game with the source and licence of every asset; vendor terms confirmed before the first paid build |
| Tuning to the eval set | Held-back briefs; new briefs each quarter |
| Players and stores turn against AI-made games | Hard gates before anything ships; original ideas only; a record per game of what was AI-made; no bulk publishing |
| The model declines an idea | Intake steers copies of named games to original designs; a refusal ends the build and returns the coins |

## Decisions for you

**Decided on 2026-11-14:** the Game Director and the Art Director run on Opus 5.5, and Fable 5.2 gives only the final QA verdict. The pipeline that exists was switched to an Opus 5.5 Director the same day. Reddit stays out of the evidence.

Still open:

1. **Spend more per game for better games?** Recommended: yes for Standard and Polished, and keep Quick sketch cheap. Prices follow measured cost.
2. **Phaser as the 2D engine?** Recommended: yes, Phaser 4, pinned. Phase 1 was built on this recommendation, on 4.2.1. It is still yours to overturn: only the kit touches the engine's setup, and 3.90 stays the fall-back if the eval set shows API mistakes.
3. **Accounts for art and sound.** Recommended: none new. OpenAI's image models first, on the key the labels already need. PixelLab or a video model only if the walk-cycle test shows the need. ElevenLabs only if synth and library sound prove thin.
4. **An API key for the baseline.** Phase 0 needs one, and about $40 (the dry run says $22 to $56). Everything else for it is built.
5. **Where the agents run.** Recommended: our own loops now, the Agent SDK tested in Phase 4. Phase 1 was built this way, with agents, tools and playbooks in shapes that can move.

## Not planned

More agents than the table above. Fine-tuning. Generated 3D models. Online multiplayer. Voice acting. Anything that hides a failed gate.

## Sources

Read for this plan on 2026-11-14.

* Anthropic: [Harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps); Agent SDK [overview](https://code.claude.com/docs/en/agent-sdk/overview), [subagents](https://code.claude.com/docs/en/agent-sdk/subagents.md), [custom tools](https://code.claude.com/docs/en/agent-sdk/custom-tools.md), [secure deployment](https://code.claude.com/docs/en/agent-sdk/secure-deployment.md); the Claude API reference for the MCP connector, Managed Agents and the advisor tool.
* Phaser: [Phaser 3 vs Phaser 4](https://phaser.io/news/2026/05/phaser-3-vs-phaser-4), [agent index](https://phaser.io/llms.txt), [downloads](https://phaser.io/download/stable).
* PixelLab: [API index](https://api.pixellab.ai/v2/llms.txt), [MCP tool guide](https://api.pixellab.ai/mcp/docs), [API prices](https://www.pixellab.ai/pixellab-api).
* ElevenLabs: [sound effects API reference](https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert). Prices and licence terms came from third-party pages and are not confirmed.
* OpenAI: [image generation guide](https://developers.openai.com/api/docs/guides/image-generation).
* Kenney: [support and licence](https://kenney.nl/support).

Added for version 2. Reddit was not readable; posts marked (vendor) sell a competing tool.

* Practice: [Your Game Is A Harness](https://kylekukshtel.com/ai-harness-engineering-game-development-claude-code) and [its Hacker News thread](https://news.ycombinator.com/item?id=50072120); [Indie game development with AI](https://www.sandromaglione.com/articles/indie-game-development-with-ai) and [its thread](https://news.ycombinator.com/item?id=50432523); [Claude Code skills that build Godot games](https://news.ycombinator.com/item?id=47400868) (March 2026); [Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios).
* OpenAI image models on sprites: [sprite sheets and walk cycles](https://vidcella.ai/posts/gpt-image-2-5-sprite-sheets); [2.6 against Nano Banana Pro](https://dev.to/awakepix/gpt-image-26-vs-nano-banana-pro-6-prompts-tested-2026-a35) (vendor); [why general tools fail at sprite sheets](https://gamelabstudio.co/blog/why-ai-cant-make-game-ready-spritesheets) (vendor).
* Animation routes: [video to sprite sheets, an agent skill](https://github.com/gary149/h3-game-sprites); [pixel art generators compared](https://www.sprite-ai.art/blog/best-pixel-art-generators-2026) (vendor); [consistent sprites from one reference](https://www.pasmichal.com/post/how-we-generate-consistent-animation-sprites-with-ai/).
* Climate: [itch.io removes AI uploads](https://kotaku.com/itch-io-gen-ai-slop-terrabytes-deleted-claude-chagpt-steam-epic-2000752485); [Claude stops remaking games](https://www.gamedeveloper.com/programming/anthropic-appears-to-have-ordered-ai-tool-claude-to-stop-remaking-video-games); [Steam disclosure guide](https://www.strayspark.studio/blog/steam-ai-disclosure-rules-2026-indie-developer-guide).

## History

| Version | Date | Change |
| --- | --- | --- |
| 7 | 2026-11-16 | **Phase 0 is prepared; the baseline has not run** (no API key). In `evals/`: 24 fixed and 6 held-back briefs in the job spec's shape, covering every genre and template and the awkward cases; suites (`baseline`: 12 Standard builds and 4 again with a Fable 5.2 Director); the rubric for you and the judge; your score sheet. `npm run eval` builds briefs through the real pipeline and gates outside the browser, records gates, cost, minutes, fix rounds, the game and the screenshots, ranks the failures and writes `evals/results/RESULTS.md`; it installs nothing on the shelf and leaves `.forge/` alone. `npm run eval -- --dry` estimates the baseline at $22 to $56 (typical $39, ceiling $96). Proven in demo mode over 3 briefs with the real browser and in a scripted test in `npm run test:forge`. Small pipeline changes: `cleanSpec` moved to `options.js`, `Job` takes a folder, `runLive()` takes a Director model. No cost or price changed. |
| 6 | 2026-11-15 | **Phase 1 is built**, without an API key. Phaser 4.2.1 is pinned and copied into each game. The kit has `boot`, `input`, `assets`, `actor`, `iso`, `audio`, `ui`, `fx`, `tuning` and `qa`. Templates: `single-screen` (Spark Sweep), `top-down` (Hedge Hustle), `side-scroller` (Dusk Dash), `isometric` (Glimmer Grove) and `grid-puzzle` (Frost Glide), each an original small game with a bot, each passing seven gates (boot, flow, controls, play, soak, replay, screens) in a headless runner on playwright-core. Playbooks written: `gs64-kit`, `phaser`, `single-screen`, `top-down`, `side-scroller`, `isometric-2to1`, `grid-puzzle`, `arcade`, `game-feel`, `controls-and-touch` and `screens-and-hud`. The blind builders are replaced by one Lead Engineer (Sonnet 5.5) with tools and no shell; the Director (Opus 5.5) writes `design.md` with acceptance criteria and signs off; a hand-over is only accepted when every blocking gate passes, and a game that cannot pass does not ship. Demo mode builds a themed template game through the real gates. **Cut:** ZzFX and library sound (moved to phase 2; the kit has its own synth), `delegate` and Gameplay Engineers, the `difficulty` module beyond `ramp()`, gamepad focus navigation, the Phaser docs MCP connector (the engineer reads the pinned package's own guides instead), the playbooks for the genres other than arcade (`platformer`, `shooter`, `racing`, `puzzle`, `sports`, `adventure`) and the craft topics `difficulty-and-pacing`, `pixel-art`, `sound`, `two-players` and `accessibility`. **Not known:** whether live games beat the baseline, and what a live build costs: no live build has run. Estimates rise to $1.00, $2.70 and $5.78 a game ([PRICING.md](PRICING.md) version 10); no coin price changed. New sections: "What phase 1 built", and the assessment table now shows before and after. |
| 5 | 2026-11-14 | The brief the pitch writer and the Director get now names the round length the way the player picked it ("medium (90-second rounds)", "endless (no clock, lives only)") instead of a bare key, and carries up to five extras in the player's own words, marked as such. The eval set should include a brief with the player's own extras. The dashboard was rebuilt in four steps, which changes no phase of this plan. |
| 4 | 2026-11-14 | The pipeline that exists now runs its Director on Opus 5.5 instead of Fable 5.2 (`server/forge/pricing.js`), so the baseline measures the setup this plan assumes. "Today" estimates fall to $0.86, $2.15 and $5.40 a game, and twelve Standard games to about $26. The coins a planned game needs are now stated against the pricing plan's 60% target, not against the margin of the day. What the switch does to the games is not measured: the Fable runs in Phase 0 are the test. Nothing else is built. |
| 3 | 2026-11-14 | Decision: the Game Director and the Art Director move from Fable 5.2 to Opus 5.5; Fable keeps the final QA verdict. Estimates fall to $0.90 to $1.80, $4 to $8 and $14 to $28 a game. The coins needed at today's margin are restated (earlier versions left the payment fee out and were about 8% low). The baseline now runs with Opus as Director, with a Fable spot check. Nothing built. |
| 2 | 2026-11-14 | Research pass on current practice (Reddit could not be read). OpenAI image models move to the front of the art pipeline, with PixelLab as one of four routes tested for walk cycles. Added the normaliser, replayable input and `tuning.json` to the kit, screenshot comparison to the gates, an originality check at intake, and a record of what was AI-made at sign-off. Added the community evidence section. Nothing built. |
| 1 | 2026-11-14 | First plan: assessment, kit and templates, playbooks, the agent roster, the asset pipeline, QA, tools, evals, costs and phases. Nothing built. |
