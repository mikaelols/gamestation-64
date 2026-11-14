# Cartridge Forge

The empty cartridge at the end of the shelf opens a game-creation dashboard. You describe a game and pick some options. A **Director** (Claude Opus 5.5) designs it and delegates the code to several **Builders** (Claude Sonnet 5.5). When the game is ready it appears on the shelf as a new cartridge.

It runs only on the local dev server (`npm run dev`). The API key stays on the server side and the deployed site never shows the empty cartridge.

## Try it

```bash
npm run dev
```

Roll to the empty cartridge (the last one), press start, describe a game, press **Build cartridge**. That opens the **preview**: your cartridge in 3D with its artwork on the label, an extended description of the game, and the bill. Press **Build** there to start the real build.

| Mode | When | Cost |
| --- | --- | --- |
| **Demo** | No `ANTHROPIC_API_KEY` found | Free. A scripted Director and four builders assemble a ready-made arena game, themed from your idea. Everything else is real: the dashboard, the live progress, the static check, the browser playtest and the new cartridge. **The cost is simulated**: scripted token counts, priced with the real price table, so the meters and the credits bar behave like a live run. |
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

## The preview step

Pressing **Build cartridge** does not start the build. It starts a **draft**:

1. **The pitch.** Claude Sonnet 5.5 (a template in demo mode) writes the title, tagline, a two-paragraph extended description, the feature list and an image prompt. This costs a cent or two.
2. **The artwork.** The server asks the OpenAI image API for a wide label picture (no lettering: the shelf prints the title and info on top, so the spelling is always right). The browser crops it to the label's shape, compresses it to WebP and sends it back to be kept. With no `OPENAI_API_KEY` the browser paints a stand-in instead.
3. **The cartridge.** The same 3D model as the shelf, on its own canvas: drag to turn it, **Read the back** to see the description sticker. The label shows the artwork the moment it arrives. **Reprint artwork** asks again (and costs again).
4. **The bill.** Spent so far (pitch, artwork), the estimate for the Director and the builders at the chosen quality (change it here and the numbers move), the total, and a credits bar with how many more games of this size are left this month.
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
* The dollar bill (what a build costs us, and the monthly Claude credits bar) is in the preview's **developer view**.

`npm run test:forge` covers the wallet (holds, refunds, the weekly previews, reprints, packs, restarts) without a browser.

## How a game gets made

```
 dashboard ──POST /api/forge/jobs──▶  Director (Opus 5.5)
     ▲                                   │ thinks: core loop, controls, look, difficulty
     │  Server-Sent Events               │ writes the design contract (exact exports and data shapes)
     │  (phases, notes, logs,            ▼
     │   agents, cost)               delegate_tasks ──▶ Builder 1 ┐
     │                                                  Builder 2 ├ Sonnet 5.5, parallel, one file each
     │                                                  Builder N ┘
     │                                   │ tool result: lines, exports, static check (no source code)
     │◀── playtest request ──────────────┤ playtest ──▶ hidden iframe in the dashboard page:
     │    report: errors, canvas drawn?  │              loads the staged game, presses keys, reads errors
     │                                   │ fix round (delegate_tasks again) if anything is wrong
     │                                   ▼
     └────────── done ◀──────────── finish: title, tagline, controls, shell colour, label colours
                                         │
                                         ▼
                              public/games/<slug>/  +  game.json   (the shelf picks it up)
```

* The Director is an agent loop with four tools: `delegate_tasks`, `read_file`, `playtest`, `finish`. It never writes game code. Builders cannot see each other's files, so the design contract is what makes the files fit together.
* After every build round the forge runs a **static check** (`server/forge/checks.js`): syntax, missing files, imports of names a module does not export, anything that reaches for the network. The Director sees the result, not the code.
* The **playtest** is real: the dashboard page loads the staged game in a hidden same-origin frame, presses Space, Enter and the arrow keys, listens for script errors and checks that the canvas draws something that changes.
* Games are plain ES modules on a canvas, with no build step. `index.html` is written by the forge (`server/forge/shell.js`), so every game follows the same contract: `<canvas id="game">` and `./main.js`.
* A new game is staged in `.forge/jobs/<id>/game/` (git-ignored) and moved into `public/games/<slug>/` only when it is finished. A failed build leaves its files in `.forge/` for inspection.

### Options on the dashboard

Title, the idea, genre, visual style, players, difficulty, session length, controls (keyboard, touch and mouse, gamepad), extras (juicy effects, sound, high scores, power-ups, levels and bosses, how-to-play, pause, accessibility), cartridge colour, a quality tier and a spending cap. The list lives in `server/forge/options.js`; the dashboard builds itself from it.

| Tier | Builders | Playtest | Fix rounds | Director effort | Builder effort |
| --- | --- | --- | --- | --- | --- |
| Quick sketch | 2 | no | 0 | medium | low |
| Arcade standard | up to 4 | yes | 1 | high | medium |
| Polished release | up to 6 | yes | 2 | high | high |

The spending cap is enforced: the job stops with a clear message when the metered cost reaches it.

## What it costs, and how many games your Max plan covers

**The Max subscription does not pay for API calls by itself, but it includes monthly API credits.** From Anthropic's documentation ([API credits for Max, Ultra and Team plans](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers)):

* **Max: $100 of API credits per month. Ultra: $200.** You claim them by linking a Claude Console organisation to your plan (claude.ai: Settings, Billing, API credits), then create an API key in that organisation. No payment method is needed.
* They cover the Claude API, Managed Agents and the Agent SDK. **They do not cover Claude Code** or extra usage in the Claude apps, and they do not touch your plan's own usage limits.
* They **expire at the end of each billing cycle** and do not roll over. When they run out, API requests stop until the next cycle (or until you buy credits).

Prices used (per million tokens, input / output): Opus 5.5 $4 / $20, Sonnet 5.5 $2 / $10. Cache reads cost 5% of the input price on both. The Director ran on Fable 5.2 ($8 / $40) until 14 November 2026. Its share in the figures below was halved for the switch, on the assumption that Opus uses about as many tokens as Fable did.

### Per-game estimate

The Director thinks at length, and its thinking is billed as output at $20/M, twice the builders' rate. It is about 40% of a game; the builders write most of the tokens. These figures come from token estimates, **not from a measured live run** (building this needed no API key). Treat them as planning numbers and replace them with the real figure the dashboard shows after your first build. For what to charge players for a game, and the more conservative numbers that include failed builds, see [PRICING.md](PRICING.md).

| Quality | Director | Builders | One game | Games per $100 (Max) | Games per $200 (Ultra) |
| --- | --- | --- | --- | --- | --- |
| Quick sketch | about $0.23 | about $0.25 | **$0.35 to $0.90** (typical $0.6) | about 165 (111 to 286) | about 330 (222 to 571) |
| Arcade standard | about $0.50 | about $0.70 | **$1.1 to $2.5** (typical $1.7) | about 59 (40 to 91) | about 118 (80 to 182) |
| Polished release | about $1.10 | about $1.60 | **$3 to $6.5** (typical $4.0) | about 25 (15 to 33) | about 50 (31 to 67) |

The preview step adds about $0.01 for the pitch and $0.05 to $0.20 for the label artwork. **The artwork is billed by OpenAI, not by Anthropic, so it does not come out of your Max credits** and the credits bar leaves it out. Pay for it with your own OpenAI account.

How the typical Standard game adds up:

| Step | Model | Tokens (approx.) | Cost |
| --- | --- | --- | --- |
| Director: plan and delegate (reasoning, design doc, task list) | Opus 5.5 | 2.5k in, 12k out | $0.25 |
| 4 builders, one file each (about 400 lines) | Sonnet 5.5 | 5k in, 10k out each | $0.44 |
| Director: read results, call playtest | Opus 5.5 | 14k in (cache write), 2k out | $0.11 |
| 1 fix round, 2 files | Sonnet 5.5 | 11k in, 10k out each | $0.24 |
| Director: fix brief, then sign-off | Opus 5.5 | 3k in, 4.5k out | $0.11 |
| **Total** | | | **about $1.15 when everything goes smoothly, about $1.7 typical** (longer reasoning, a retry) |

What moves the number:

* **Reasoning on the Director.** Opus 5.5 always thinks; its thinking is billed as output. Effort `high` can double a turn. The Quick sketch tier uses `medium`.
* **Fix rounds.** Every failed playtest costs a Director turn plus builder rewrites. Vague ideas and big ideas cause more of them.
* **Game size.** More files and more lines mean more builder output.
* **A stronger Director.** In `server/forge/pricing.js`, `MODELS.director = 'claude-fable-5-2'` ($8 / $40) doubles the Director's share: a typical Standard game goes from about $1.7 back to about $2.3. Whether its designs are better is not measured yet; the baseline in [QUALITY.md](QUALITY.md) builds the same ideas with both. When you change the model, also scale `split.director` and `usd` in the tiers of that file (they are typed-in estimates), then run `npm test`.
* **Rate limits.** A freshly linked organisation starts at a low usage tier. Six parallel builders can hit it; the SDK retries, so the build slows down rather than fails.

Credits are shared by every key in the linked organisation. To keep other projects away from the forge's budget, give it its own workspace with a spend limit.

## Files

| Path | What |
| --- | --- |
| `src/forge.js`, `src/forge.css` | The dashboard: form, live build view, done screen, browser playtest |
| `server/forge/plugin.js` | Vite dev-server plugin: the HTTP and Server-Sent Events API |
| `server/forge/live.js` | The real pipeline: Director loop, delegation, builders |
| `server/forge/prompts.js` | The Director's and builders' instructions |
| `server/forge/slots.js`, `src/forge-slots.js`, `src/account.js` | The slot machine (odds, dice, limits, screen) and the avatar |
| `src/pixel.js` | Pixel art drawn in code: the slot sprites (cherry, lemon, bell, star, diamond, cartridge, coin, spark) and the 9-slice frames, scaled up with `image-rendering: pixelated` |
| `server/forge/wallet.js`, `plan.js` | The coin wallet and the commercial plan (coin prices, packs, passes) |
| `server/forge/draft.js` | The preview step: pitch (Claude) and label artwork (OpenAI) |
| `server/forge/ledger.js` | Monthly spend against the plan credits |
| `server/forge/claude.js` | Shared Claude client and streaming call |
| `server/forge/theme.js` | Keyword themes for demo mode and stand-in artwork |
| `src/forge-viewer.js`, `src/forge-art.js` | The 3D cartridge in the preview; stand-in artwork and label cropping |
| `server/forge/demo.js`, `demo-template/` | Demo mode |
| `server/forge/checks.js` | Static checks of a generated game |
| `server/forge/shell.js` | The `index.html` every game gets |
| `server/forge/install.js` | Moves a finished game onto the shelf |
| `server/forge/pricing.js`, `options.js` | Models, prices, tiers, dashboard options |
| `server/forge/test-live.mjs`, `test-demo.mjs` | `npm run test:forge`: runs the live pipeline against a scripted fake client, and demo mode once per tier to check that its simulated bill sits inside the tier's estimate. Free |

## Known limits of this concept

* **Game quality.** Games are procedural canvas games written by builders who cannot run them, and the playtest is a smoke test. [QUALITY.md](QUALITY.md) is the plan to change that: an engine and a kit, playbooks, a defined agent roster, an art and sound pipeline, real QA and an eval set.
* The live path has been tested against scripted stand-ins for the Claude and OpenAI APIs, not against the real ones. The first live run is the real test; expect to tune prompts. The OpenAI image models change names often (this was written against `gpt-image-2.5-flare`), which is why model, size and extra options are settings. OpenAI may also require your organisation to be verified before it serves its newest image models.
* OpenAI bills image models by token, so the artwork price is a range (about $0.05 to $0.20 a picture), not a fixed fee. The forge uses the token usage the API reports when it gives one.
* Local only. A hosted version would need an authenticated backend, per-user budgets and a place to store games (the shelf is built from files at build time).
* One build at a time.
* The playtest presses a few keys; it cannot judge whether the game is fun.
* Generated games run in an iframe on the same origin as the shelf. Only build games you are willing to run; do not paste prompts from strangers.
