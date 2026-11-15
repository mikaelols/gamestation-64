// Models, prices and quality tiers for the Cartridge Forge.
// Prices are USD per million tokens (checked against the Claude API price list, Nov 2026).
//
// Changing a model: give it a row in PRICES, scale the dollar estimates in TIERS by the price
// ratio (they are typed in, not computed), then follow "Keep the pricing and credit plan current"
// in CLAUDE.md. The Director was Claude Fable 5.2 until plan version 8. Since plan version 10 the
// code is written by one Lead Engineer with tools (QUALITY.md, phase 1), not by blind builders.

export const MODELS = {
  director: 'claude-opus-5-5', // the Game Director: writes the design, signs the cartridge off
  engineer: 'claude-sonnet-5-5', // the Lead Engineer: builds the game on the kit, with tools
  pitch: 'claude-sonnet-5-5', // writes the cartridge pitch shown before the build
};

/**
 * Cartridge artwork, made by the OpenAI image API. OpenAI bills image models by token, so there is
 * no fixed price per image: this is a planning range for one landscape picture. The model can be
 * changed with OPENAI_IMAGE_MODEL in .env.local.
 */
export const ART = {
  model: 'gpt-image-2.5-flare',
  size: '1536x1024',
  usd: [0.05, 0.2],
  typical: 0.1,
  // $ per million tokens (text in, image out), used when the response reports its token usage
  textIn: 5,
  imageOut: 30,
};

/** Monthly API credits that come with a Claude Max plan ($100). Override with FORGE_CREDITS_USD. */
export const DEFAULT_CREDITS_USD = 100;

export const PRICES = {
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  // No role uses this one today. `note` is what the pricing plan prints in place of a role.
  'claude-fable-5-2': { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10, note: 'Not used today. Kept for comparison runs and the final QA verdict planned in QUALITY.md' },
};

// A model without a price row would be metered as free, and the spending cap would never trip.
for (const [role, model] of Object.entries(MODELS)) {
  if (!PRICES[model]) throw new Error(`server/forge/pricing.js: no price row for ${model} (${role}). Add it to PRICES.`);
}

/** Dollar cost of one response's `usage` block. */
export function costOf(model, usage = {}) {
  const p = PRICES[model];
  if (!p) return 0;
  return (
    ((usage.input_tokens || 0) * p.input +
      (usage.output_tokens || 0) * p.output +
      (usage.cache_read_input_tokens || 0) * p.cacheRead +
      (usage.cache_creation_input_tokens || 0) * p.cacheWrite) /
    1e6
  );
}

/**
 * Quality tiers: budgets of content, not counts of builders. `usd` and `minutes` are planning
 * estimates (docs/FORGE.md says how they were derived); the dashboard replaces them with the
 * measured cost of every real run. `usd` is the sum of the two `split` ranges. `split.engineer`
 * assumes that prompt caching works on the engineer's long conversation: without it that share
 * would be about three times higher, and the spending cap would stop the build.
 * `scope` is what the Game Director may design. `fixRounds` is how many times the Director may
 * ask for changes after the first hand-over. Effort and turns per tier are in agents/*.js.
 * `budgetUsd` is the spending cap.
 */
export const TIERS = {
  sketch: {
    label: 'Quick sketch',
    blurb: 'One mechanic, one level or an endless run. Built on a template and test-played by bots.',
    scope: { mechanics: 'one mechanic', content: 'an endless run, or one level', extras: 'the screens and sounds of the template, recoloured and renamed' },
    fixRounds: 0,
    playtest: true,
    usd: [0.4, 1.1],
    split: { director: [0.1, 0.3], engineer: [0.3, 0.8] },
    minutes: [4, 9],
    budgetUsd: 2.5,
  },
  standard: {
    label: 'Arcade standard',
    blurb: 'A mechanic with a twist, three levels or phases, test-played, and one round of changes from the director.',
    scope: { mechanics: 'one mechanic and one twist', content: 'three levels, or an endless run with three phases the player can name', extras: 'its own sounds for the things that matter, a best score' },
    fixRounds: 1,
    playtest: true,
    usd: [1.3, 3.3],
    split: { director: [0.3, 0.7], engineer: [1.0, 2.6] },
    minutes: [8, 20],
    budgetUsd: 6,
  },
  polished: {
    label: 'Polished release',
    blurb: 'Two or three mechanics that combine, five or more levels and a finale, two rounds of changes. Slowest, best.',
    scope: { mechanics: 'two or three mechanics that combine', content: 'five or more levels or modes, and a finale', extras: 'its own sounds, a best score, extra feedback on every action' },
    fixRounds: 2,
    playtest: true,
    usd: [3.0, 7.2],
    split: { director: [0.5, 1.2], engineer: [2.5, 6.0] },
    minutes: [18, 45],
    budgetUsd: 14,
  },
};

export const SHELL_NAMES = [
  'grey', 'charcoal', 'white', 'red', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink',
  'gold', 'silver', 'clear-purple', 'clear-blue', 'clear-green', 'clear-red', 'clear-smoke',
];
