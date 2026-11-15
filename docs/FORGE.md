# Cartridge Forge

The empty cartridge at the end of the shelf opens a game-creation dashboard. You describe a game and pick some options. A **Game Director** (Claude Opus 5.5) designs it, and a **Lead Engineer** (Claude Sonnet 5.5) builds it on a game kit: it starts from a small working template game, reshapes it, and test-plays it in a headless browser as it goes. When the game has passed its gates it appears on the shelf as a new cartridge.

It runs only on the local dev server (`npm run dev`). The API key stays on the server side and the deployed site never shows the empty cartridge.

## Try it

```bash
npm run dev
```

Roll to the empty cartridge (the last one) and press start. The forge takes you through four steps, shown as a track in its header: **Describe** your game, **Preview** the cartridge (free), **Build** it, **Play** it. Pressing **Build cartridge** on the form opens the preview: your cartridge in 3D with its artwork on the label, the pitch and the price. **Build for N** there starts the real build. See [The four steps](#the-four-steps).

| Mode | When | Cost |
| --- | --- | --- |
| **Demo** | No `ANTHROPIC_API_KEY` found | Free. A scripted Director and engineer take one of the real template games (the one whose view fits your idea), theme it from your idea and put it through the real static check and the real test play. Everything else is real too: the dashboard, the live progress and the new cartridge. **The cost is simulated**: scripted token counts, priced with the real price table, so the meters and the credits bar behave like a live run. |
| **Live** | `ANTHROPIC_API_KEY` in `.env.local` (or the environment) | Real Claude calls, billed to the key's Console organisation. |

For live mode add the key to `.env.local` (git-ignored) and restart `npm run dev`:

```
ANTHROPIC_API_KEY=sk-ant-...
```

`FORGE_MODE=demo` or `FORGE_MODE=live` forces a mode.

The label artwork has its own key, because it comes from OpenAI:

```
OPENAI_API_KEY=sk-...
```

Without it the browser paints a stand-in picture (marked as simulated). Optional settings in `.env.local`:

| Variable | What | Default |
| --- | --- | --- |
| `OPENAI_IMAGE_MODEL` | Image model | `gpt-image-2.5-flare` |
| `OPENAI_IMAGE_SIZE` | Size sent to the API | `1536x1024` |
| `OPENAI_IMAGE_OPTIONS` | JSON merged into the request, for example `{"quality":"low"}` | none |
| `FORGE_CREDITS_USD` | Monthly credits shown in the credits bar | `100` |

## The four steps

The forge is one panel with a step track in its header: **Describe**, **Preview**, **Build**, **Play**. It is written for players who do not code, so the player's screens show no file names, line counts, model names or dollars. The developer details (what a game costs us, the models, tokens, the Director's notes, the log, error messages) are one click away under **Behind the scenes**, at the bottom of the preview, build and play steps.

1. **Describe.** The idea on the left (title, description, genre, look) with a draft of your cartridge that changes as you type: the shelf's own label with your title, in the look's colours, on your shell colour. **See games made in this look** lists the shelf's games with the same `style` in their `game.json` (the forge sets it on every game it makes); pick one to go to it on the shelf. On the right: extras (suggestions you add, plus up to five in your own words), players, difficulty, round length, controls and the cartridge colour. The footer shows the price range and build times of all qualities, and warns when the wallet cannot pay for the cheapest build. The quality itself is chosen in the preview.
2. **Preview.** The cartridge in 3D, the pitch and a price box. See [The preview step](#the-preview-step).
3. **Build.** The five stages (plan, build, check, test play, press), a progress bar with the time so far and the time left, the coins on hold, the **game director** with a line on what it is doing, **the team** (the parts of the game the AI engineer is making: gameplay, graphics, controls, settings) and **What happened**. **Stop making it** asks once more, then stops the build and returns the coins. You can close the forge: the build goes on while the page stays open.
4. **Play.** The finished cartridge, how long it took, the coins spent, and **Insert cartridge**.

The panel fits the window without scrolling. While it is open, `html.forge-scale` ties `1rem` to the window size (16px on a 1440 x 900 screen) and everything in the forge is sized in rem. Below 860px wide it becomes one column that scrolls. The wallet and the slot machine open from the coin chip in the header and use the same panel, without the track.

The headline font, Bowlby One SC, is loaded from Google Fonts the first time the forge opens (without a referrer); every other font is bundled. To bundle this one too, run `npm install @fontsource/bowlby-one-sc`, add `import '@fontsource/bowlby-one-sc';` to `src/forge.js` and remove `linkFont()`.

## The preview step

Pressing **Build cartridge** does not start the build. It starts a **draft**:

1. **The pitch.** Claude Sonnet 5.5 (a template in demo mode) writes the title, tagline, a two-paragraph extended description, the feature list and an image prompt. This costs a cent or two.
2. **The artwork.** The server asks the OpenAI image API for a wide label picture (no lettering: the shelf prints the title and info on top, so the spelling is always right). The browser crops it to the label's shape, compresses it to WebP and sends it back to be kept. With no `OPENAI_API_KEY` the browser paints a stand-in instead.
3. **The cartridge.** The same 3D model as the shelf, on its own canvas: drag to turn it, **Read the back** to see the description sticker. The label shows the artwork the moment it arrives. **Reprint art** asks again (and costs again).
4. **The price.** A price box comes first on the right: the three qualities with their coins and build time side by side, the coins left after the build, and **Build for N** with the build time. When the wallet is short the button becomes **Get coins**. The pitch shows three lines (**Read it all** opens the rest), then *What you get*: the pitch's features and what the chosen quality adds. What the game costs us in dollars (the pitch and artwork so far, the estimate for the Director and the engineer, the monthly credits bar) is under **Behind the scenes**.
5. **Build.** The approved pitch is handed to the Director as law: the title is fixed, and the label colours come from the pitch. The artwork is installed as the cartridge's `label.webp`, with `"labelStyle": "art"` in `game.json`.

Going back to edit the idea and pressing **Build cartridge** again reuses the draft for free if nothing that affects the pitch changed.

The credits bar reads `.forge/ledger.json`: what the forge itself has spent this calendar month (real and simulated spend are kept apart). It does not know about other uses of your credits. The Console's Cost page is the source of truth.

## Coins and the wallet

The dashboard runs on **coins**, the credit system from [PRICING.md](PRICING.md). The wallet pill in the header shows the balance; click it for the wallet screen (balance, the four packs, every transaction).

* A **build** costs 40, 100 or 250 coins by quality tier. The coins are **held** when the build starts, kept when the game is signed off, and **returned in full** if the build fails or is cancelled. A server restart mid-build also returns them.
* **Previews** (pitch plus label) are free, 10 a week, then 1 coin. The **first AI picture** of a preview is included; a **reprint** costs 4 coins and is refunded if the picture fails. A player with no coins gets the stand-in label instead of an AI picture.
* **Packs** use a simulated checkout: no money moves. The first pack bought adds 10 bonus coins, once.
* A new wallet starts with a **100-coin developer grant**, enough for one Standard game. The wallet is one file, `.forge/wallet.json`, an append-only list of rows. Delete the file (with the server stopped) to start over with a fresh 100 coins.
* **The signed-in chip**: top right on the shelf (avatar with a green dot, name, coin balance) and in the forge header. Click it to open the wallet. The profile (name, avatar) is stored with the wallet; it is a stand-in for a login, not a login.
* **The slot machine** (wallet screen, "Slot machine"), in pixel art: sprites and frames are drawn in code on a 16x16 grid (no image files), the reels move in stepped frames, and the text is the Silkscreen pixel font. Rules: 3 reels, one payline, bets of 1, 2 or 5 coins. The first 10 spins are free welcome spins that always pay; after that it is a normal machine that returns about 92% over time, with the odds shown on the machine. The dice are rolled on the server. A daily net-loss limit (50 coins) closes the machine, a pause button closes it on request, and there is no auto-spin. See the Slot machine section of [PRICING.md](PRICING.md), including the legal flag.
* The dollar bill (what a build costs us, and the monthly Claude credits bar) is under **Behind the scenes**, never on the player's screen.

`npm run test:forge` covers the wallet (holds, refunds, the weekly previews, reprints, packs, restarts) without a browser.

## How a game gets made

```
 dashboard ──POST /api/forge/jobs──▶  Game Director (Opus 5.5)
     ▲                                   │ picks a template and writes design.md: the game in one sentence,
     │  Server-Sent Events               │ the first 30 seconds, rules with numbers, controls, progression,
     │  (phases, notes, logs,            │ scope and cut list, 8 to 12 acceptance criteria
     │   parts, cost)                    ▼
     │                               submit_design ──▶ the template is staged with the kit: the game already runs
     │                                   │
     │                               Lead Engineer (Sonnet 5.5): a tool loop of up to 40, 80 or 160 turns
     │                                   │ view · create · str_replace · run_checks · playtest · screenshot
     │                                   │ · phaser_docs · hand_over
     │                                   ▼
     │                               GATES (code, no model can overrule them)
     │                                   │ static check, then a headless browser plays the game with its bot:
     │                                   │ boot, flow, controls, play, soak, replay, screens
     │                                   │ a failed gate goes back to the engineer with the report
     │                                   ▼
     │                               Game Director reads the hand-over, the report and two screenshots:
     │                                   │ request_changes (0, 1 or 2 rounds by tier) or sign_off
     └────────── done ◀──────────────────┘ title, tagline, controls, shell colour, label colours
                                         │
                                         ▼
                              public/games/<slug>/  +  game.json   (the shelf picks it up)
```

* **The Game Director writes documents, never code.** It has three tools: `submit_design`, `request_changes` and `sign_off`. The design is checked before anything is built: it needs substance, a scope section with a cut list and 6 to 14 acceptance criteria, and no code.
* **Every game starts from a template**: a small, complete, original game for one view (single-screen, top-down, side-scroller, isometric, grid-puzzle), with a title screen, play, game over, restart, a HUD, sound and a test bot. The game runs from the first minute and the engineer reshapes it. Templates live in `server/forge/templates/`.
* **The Lead Engineer is an agent with tools and no shell.** It reads and edits files, runs the static check, test-plays the game, looks at screenshots and looks things up in the engine's own documentation. Its file tools are confined to the job folder (`.forge/jobs/<id>/`: `design.md`, `plan.md`, `game/`, `qa/`); the kit folder and the page are read-only. Its conversation is only ever appended to, and is cached turn by turn.
* **The kit** (`server/forge/kit/`, copied into each game as `kit/`) does the dull parts: `boot` (engine settings, whole-number zoom for pixel art, pause on P and on blur, Escape left alone), `input` (one action map over keyboard, gamepad and touch; two players), `assets` (every picture by id from `assets/manifest.json`, with a placeholder drawn for anything that has no file yet), `actor` (facing, the right animation, depth, shadow, hit flash, knock-back), `iso` (2:1 isometric maths), `audio` (synth effects and loops, the console's Sound switch), `ui`, `fx`, `tuning` (the game's numbers in `tuning.json`, saving that cannot throw) and `qa` (`window.__gs64`: state, input injection, a seeded random source, a clock the test owns, an event log, replays).
* **The engine is Phaser 4.2.1, pinned** in `server/forge/engine.js` and as an exact version in `package.json`. Each game gets its own copy (`kit/phaser.min.js`, about 1.4 MB), so a game is self-contained, keeps working when the kit moves on, and never loads anything from the network.
* **Playbooks** (`server/forge/playbooks/<name>/SKILL.md`) are one page of craft each, in the Agent Skills format. The forge hands each agent the four to six a game needs: the kit, the engine (with what changed since Phaser 3), the game's view and genre, and craft topics such as game feel or touch controls.
* **Gates are code.** The static check (`server/forge/checks.js`) covers syntax, imports, an untouched kit folder, valid `tuning.json` and manifest, calls that Phaser 4 removed, the network and the Escape key. The headless runner (`server/forge/runner/`, playwright-core driving the Edge or Chrome that is already installed) then plays the game with its own `bot.js`. A hand-over is only accepted when every blocking gate passes; a game that cannot pass them is not put on the shelf, and the coins come back.
* A new game is staged in `.forge/jobs/<id>/game/` (git-ignored) and moved into `public/games/<slug>/` only when it is signed off. A failed build leaves its files, its design, its plan and its test reports in `.forge/` for inspection. Each game's `game.json` records how it was made: the template, the kit and engine versions, the gates it passed and which parts a model made.

### The gates

| Gate | What it proves |
| --- | --- |
| Boot | In real time: no errors for 5 seconds, the kit reports ready, the loop runs |
| Flow | Title, play, game over (or a win), restart, with no page reload |
| Controls | Every direction moves the player the right way, at the same speed, with the matching facing and a walk animation that moves; standing still plays idle; every action causes its event; the real keyboard works; P pauses; Escape does nothing. An isometric hero that moves 8 ways must have 8 facings |
| Play | The game's bot can score (or win) inside its time budget |
| Soak | Two game minutes of random input at a fast clock: no error, no broken position, no growing pile of objects, a cheap update step, the right drawing order |
| Replay | The same seed and the recorded input give exactly the same game (a warning for built games, required for templates) |
| Screens | Screenshots of title, play and game over at 1280x720 and 1920x1080 (and a phone when touch is asked for): centred, not stretched, pixels square, compared with the previous run |

Run them by hand on a template or on any kit game folder:

```bash
npm run qa -- isometric
```

```bash
npm run qa -- public/games/my-game --out qa-out
```

### Options on the dashboard

Title, the idea, genre, look (visual style), players, difficulty, round length (quick: 45-second rounds, medium: 90-second rounds, endless: no clock, lives only), controls (keyboard, touch and mouse, gamepad), extras, cartridge colour, and the quality tier, which is picked in the preview and brings its spending cap. Extras start empty: the player adds suggestions (juicy effects, sound, high scores, power-ups, levels and bosses, how-to-play, pause, accessibility) and up to five of their own, 40 characters each, which the brief marks as the player's own words. The round length reaches the brief in the same words the player saw. The list lives in `server/forge/options.js`; the dashboard builds itself from it.

| Tier | Scope the Director may design | Engineer turns | Rounds of changes | Director effort | Engineer effort |
| --- | --- | --- | --- | --- | --- |
| Quick sketch | one mechanic; an endless run or one level | up to 40 | 0 | medium | medium |
| Arcade standard | a mechanic and a twist; three levels or phases | up to 80 | 1 | high | medium |
| Polished release | two or three mechanics that combine; five or more levels and a finale | up to 160 | 2 | high | high |

The spending cap is enforced: the job stops with a clear message when the metered cost reaches it.

## What it costs, and how many games your Max plan covers

**The Max subscription does not pay for API calls by itself, but it includes monthly API credits.** From Anthropic's documentation ([API credits for Max, Ultra and Team plans](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers)):

* **Max: $100 of API credits per month. Ultra: $200.** You claim them by linking a Claude Console organisation to your plan (claude.ai: Settings, Billing, API credits), then create an API key in that organisation. No payment method is needed.
* They cover the Claude API, Managed Agents and the Agent SDK. **They do not cover Claude Code** or extra usage in the Claude apps, and they do not touch your plan's own usage limits.
* They **expire at the end of each billing cycle** and do not roll over. When they run out, API requests stop until the next cycle (or until you buy credits).

Prices used (per million tokens, input / output): Opus 5.5 $4 / $20, Sonnet 5.5 $2 / $10. Cache reads cost 5% of the input price on both. The Director ran on Fable 5.2 ($8 / $40) until 14 November 2026. Since 15 November 2026 the code is written by one Lead Engineer with tools, not by builders who wrote one file each.

### Per-game estimate

Most of a game's cost is now the Lead Engineer: a long conversation of short turns. Every turn re-reads the conversation so far, which prompt caching makes cheap (a cache read costs 5% of fresh input); what costs is the new text of each turn and what the engineer writes. These figures come from token estimates, **not from a measured live run** (building this needed no API key). Treat them as planning numbers and replace them with the real figure the dashboard shows after your first build. For what to charge players for a game, and the more conservative numbers that include failed builds, see [PRICING.md](PRICING.md).

| Quality | Director | Engineer | One game | Games per $100 (Max) | Games per $200 (Ultra) |
| --- | --- | --- | --- | --- | --- |
| Quick sketch | $0.10 to $0.30 | $0.30 to $0.80 | **$0.40 to $1.10** (typical $0.75) | about 133 (91 to 250) | about 267 (182 to 500) |
| Arcade standard | $0.30 to $0.70 | $1.00 to $2.60 | **$1.30 to $3.30** (typical $2.30) | about 43 (30 to 77) | about 87 (61 to 154) |
| Polished release | $0.50 to $1.20 | $2.50 to $6.00 | **$3.00 to $7.20** (typical $5.10) | about 20 (14 to 33) | about 39 (28 to 67) |

The preview step adds about $0.01 for the pitch and $0.05 to $0.20 for the label artwork. **The artwork is billed by OpenAI, not by Anthropic, so it does not come out of your Max credits** and the credits bar leaves it out. Pay for it with your own OpenAI account.

How the typical Standard game adds up:

| Step | Model | Tokens (approx.) | Cost |
| --- | --- | --- | --- |
| Director: the design (reasoning and design.md) | Opus 5.5 | 6k in, 14k out | $0.30 |
| Engineer: the first turn puts its prompt, the playbooks, the design and the template in the cache | Sonnet 5.5 | 16k in, mostly cache writes | $0.04 |
| Engineer: about 55 turns, each re-reading about 45k from the cache, adding 1.6k and writing 1.3k | Sonnet 5.5 | 2.5M cache reads, 88k cache writes, 72k out | $1.19 |
| Test plays, screenshots and the gates | none: code | | $0 |
| Director: reads the hand-over and the report, signs off | Opus 5.5 | 11k in, 3k out | $0.07 |
| **Total** | | | **about $1.60 when everything goes smoothly, about $2.30 typical** (more turns, a round of changes) |

What moves the number:

* **Prompt caching on the engineer.** The estimate depends on it. If `cacheRead` for the `engineer` role is near zero in a job's `job.json`, the same build costs about three times as much and may hit the spending cap.
* **Turns.** A turn costs about 2 cents at Standard, and more late in a build because the conversation has grown. The caps are 40, 80 and 160 turns (`server/forge/agents/lead-engineer.js`), plus 12, 24 or 40 for each round of changes.
* **Reasoning on the Director.** Opus 5.5 always thinks; its thinking is billed as output. Effort `high` can double a turn. The Quick sketch tier uses `medium`.
* **Rounds of changes.** Each one is a Director turn and a short engineer loop. Vague ideas and big ideas cause more of them.
* **A stronger Director.** In `server/forge/pricing.js`, `MODELS.director = 'claude-fable-5-2'` ($8 / $40) doubles the Director's share. Whether its designs are better is not measured yet; the baseline in [QUALITY.md](QUALITY.md) builds the same ideas with both. When you change a model, also scale its `split` and `usd` in the tiers of that file (they are typed-in estimates), then run `npm test`.
* **Rate limits.** A freshly linked organisation starts at a low usage tier. The engineer makes one request at a time, so this matters less than it did with parallel builders; the SDK retries, so a build slows down rather than fails.

Credits are shared by every key in the linked organisation. To keep other projects away from the forge's budget, give it its own workspace with a spend limit.

## Files

| Path | What |
| --- | --- |
| `src/forge.js`, `src/forge.css` | The dashboard: the four steps, the panel the wallet and the slot machine share, the browser playtest |
| `server/forge/plugin.js` | Vite dev-server plugin: the HTTP and Server-Sent Events API |
| `server/forge/live.js` | The real pipeline: the Game Director's loop, the Lead Engineer's rounds, the gates, the sign-off |
| `server/forge/agents/` | The agents as data: model, effort and turns per tier, tools, standing instructions |
| `server/forge/loop.js`, `tools.js` | The engineer's tool loop, and its tools as plain functions (view, create, str_replace, run_checks, playtest, screenshot, phaser_docs) |
| `server/forge/prompts.js` | What the agents are told about one game: the Director's brief, design.md, the engineer's brief; the pitch writer's instructions |
| `server/forge/engine.js` | The engine pin (Phaser 4.2.1), and how the kit, the engine and a template get into a game folder |
| `server/forge/kit/` | The Gamestation kit: the modules every game is built on. Each file starts with its API |
| `server/forge/templates/` | One small working game per view, each with its test bot |
| `server/forge/playbooks/`, `playbooks.js` | The craft, one page per topic in the Agent Skills format, and what picks them for a game |
| `server/forge/runner/` | The headless runner and its gates; `cli.mjs` is `npm run qa` |
| `server/forge/slots.js`, `src/forge-slots.js`, `src/account.js` | The slot machine (odds, dice, limits, screen) and the avatar |
| `src/pixel.js` | Pixel art drawn in code: the slot sprites (cherry, lemon, bell, star, diamond, cartridge, coin, spark) and the 9-slice frames, scaled up with `image-rendering: pixelated` |
| `server/forge/wallet.js`, `plan.js` | The coin wallet and the commercial plan (coin prices, packs, passes) |
| `server/forge/draft.js` | The preview step: pitch (Claude) and label artwork (OpenAI) |
| `server/forge/ledger.js` | Monthly spend against the plan credits |
| `server/forge/claude.js` | Shared Claude client and streaming call |
| `server/forge/theme.js` | Keyword themes for demo mode and stand-in artwork |
| `src/forge-viewer.js`, `src/forge-art.js` | The 3D cartridge in the preview, build and play steps; stand-in artwork and label cropping |
| `server/forge/demo.js` | Demo mode: a template game, themed, with a simulated bill |
| `server/forge/checks.js` | Static checks of a game, with the extra rules of a kit game |
| `server/forge/shell.js` | The `index.html` every game gets (a kit game's page also loads its copy of the engine) |
| `server/forge/install.js` | Moves a finished game onto the shelf |
| `server/forge/pricing.js`, `options.js` | Models, prices, tiers, dashboard options |
| `server/forge/test-kit.mjs`, `test-live.mjs`, `test-demo.mjs` | `npm run test:forge`: the engine pin, the kit, the static checks, the playbooks and the file tools; the live pipeline against a scripted fake client that emits tool calls (and once with the real headless browser); demo mode once per tier, checking that its simulated bill sits inside the tier's estimate. Free |
| `server/forge/test-templates.mjs` | `npm run test:templates`: every template through every gate in the headless runner. Part of `npm test` |

## Known limits of this concept

* **Game quality.** Phase 1 of [QUALITY.md](QUALITY.md) is built: an engine and a kit, templates, playbooks, an engineer that test-plays its own work, and gates. What is still missing is in its later phases: real art and sound (every picture is a simple shape drawn by the kit, every sound a synth effect), an independent judge that looks at the game, and an eval set. Whether live games are better than before is **not measured**: that needs an API key and the baseline of phase 0.
* The gates prove that a game starts, can be played through, answers its controls and stays healthy. They cannot tell whether it is fun.
* The headless test play needs Edge or Chrome on the machine (`FORGE_BROWSER` points at another Chromium-based browser). Without one, a build falls back to the static check and the short test in the dashboard, and the game's record says it was not test-played.
* Every kit game carries its own copy of the engine, about 1.4 MB.
* The live path has been tested against scripted stand-ins for the Claude and OpenAI APIs, not against the real ones. The first live run is the real test; expect to tune prompts. The OpenAI image models change names often (this was written against `gpt-image-2.5-flare`), which is why model, size and extra options are settings. OpenAI may also require your organisation to be verified before it serves its newest image models.
* OpenAI bills image models by token, so the artwork price is a range (about $0.05 to $0.20 a picture), not a fixed fee. The forge uses the token usage the API reports when it gives one.
* Local only. A hosted version would need an authenticated backend, per-user budgets and a place to store games (the shelf is built from files at build time).
* One build at a time.
* The fallback test in the dashboard (used only when no browser can be started on the build machine) needs the forge's page in the foreground: browsers pause animation frames in background tabs, so a game tested there draws nothing and the build fails with "the canvas stayed blank". The headless test play has no such limit, and builds finish with the dashboard closed.
* Generated games run in an iframe on the same origin as the shelf. Only build games you are willing to run; do not paste prompts from strangers.
