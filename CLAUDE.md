# Gamestation 64

A 3D shelf of browser-game cartridges (Vite + three.js). See `README.md` for adding games and `docs/FORGE.md` for the Cartridge Forge: the empty cartridge that has Claude build a game from an idea (an Opus 5.5 Game Director, a Sonnet 5.5 Lead Engineer with tools, OpenAI label artwork). Games are built on the Gamestation kit (`server/forge/kit/`, on Phaser 4.2.1, pinned) from a template (`server/forge/templates/`), following playbooks (`server/forge/playbooks/`), and must pass the gates of the headless runner (`server/forge/runner/`). The forge is dev-server only.

```bash
npm run dev            # the shelf and the forge (demo mode without an API key)
npm run test:forge     # offline test of the forge pipeline, free
npm run test:templates # every template through every gate in headless Edge or Chrome
npm run qa -- isometric  # the gates on one template, or on a game folder such as public/games/my-game
npm test               # all of the above, and pricing:check
npm run pricing:check  # fails if docs/PRICING.md is out of date
```

## Raising game quality

`docs/QUALITY.md` is the plan for making the forge's games good: the game kit and templates, playbooks, the agent roster, the art and sound pipeline, QA and the eval set. Read it before changing the build pipeline (`server/forge/live.js`, `prompts.js`, `agents/`, `tools.js`, the kit, the templates, the playbooks or the runner), follow its phase order, and update it (and its History table) when a phase lands or a decision changes. Judge pipeline changes on the eval set, not on one game.

## Keep the pricing and credit plan current

`docs/PRICING.md` is a living plan for charging for the forge: coins, packs, passes, free tier, unit economics and the rollout. **Update it whenever the work changes what the forge costs or how it could be sold:**

- a feature is added or changed that calls a model, stores data or needs support (add a row to "Features and their pricing impact", and a coin price if it costs money);
- a model, a model price or the artwork provider changes (`server/forge/pricing.js`);
- a quality tier changes, or what it includes changes;
- measured costs drift from the estimates (the real cost of each build is in `game.json` under `forge.costUsd`);
- the setup gets more complex (accounts, hosting, teams, a marketplace): add a section, not a paragraph.

How: change the numbers in `server/forge/pricing.js` (what it costs us) or `server/forge/plan.js` (what players pay), run `npm run pricing -- --write` to regenerate the tables, re-read the prose around them, bump `PLAN.version` and `PLAN.updated` in `plan.js`, and add a line to the History table. The tables between `<!-- pricing:begin ... -->` markers are generated: never edit them by hand. Mention the plan change in your summary to the user.
