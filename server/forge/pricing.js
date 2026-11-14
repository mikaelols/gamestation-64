// Models, prices and quality tiers for the Cartridge Forge.
// Prices are USD per million tokens (checked against the Claude API price list, Nov 2026).
//
// Changing a model: give it a row in PRICES, scale the dollar estimates in TIERS by the price
// ratio (they are typed in, not computed), then follow "Keep the pricing and credit plan current"
// in CLAUDE.md. The Director was Claude Fable 5.2 until plan version 8.

export const MODELS = {
  director: 'claude-opus-5-5', // plans, designs, delegates, reviews
  builder: 'claude-sonnet-5-5', // writes the code, one file per agent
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
 * Quality tiers. `usd` and `minutes` are planning estimates (see docs/FORGE.md for how they
 * were derived); the dashboard replaces them with the measured cost of every real run.
 * `usd` is the sum of the two `split` ranges, and `split.director` assumes the model in
 * MODELS.director: half of what it was on Fable 5.2, on the assumption of the same token counts.
 * `budgetUsd` (the spending cap) did not move with the model.
 */
export const TIERS = {
  sketch: {
    label: 'Quick sketch',
    blurb: '2 builders, no playtest. A rough but playable first draft.',
    maxBuilders: 2,
    fixRounds: 0,
    playtest: false,
    effort: { director: 'medium', builder: 'low' },
    usd: [0.35, 0.9],
    split: { director: [0.15, 0.4], builders: [0.2, 0.5] },
    minutes: [3, 7],
    budgetUsd: 2.5,
  },
  standard: {
    label: 'Arcade standard',
    blurb: 'Up to 4 builders, a real browser playtest and one fix round.',
    maxBuilders: 4,
    fixRounds: 1,
    playtest: true,
    effort: { director: 'high', builder: 'medium' },
    usd: [1.1, 2.5],
    split: { director: [0.4, 1.0], builders: [0.7, 1.5] },
    minutes: [6, 14],
    budgetUsd: 6,
  },
  polished: {
    label: 'Polished release',
    blurb: 'Up to 6 builders, playtests and two fix rounds. Slowest, best.',
    maxBuilders: 6,
    fixRounds: 2,
    playtest: true,
    effort: { director: 'high', builder: 'high' },
    usd: [3.0, 6.5],
    split: { director: [1.0, 2.5], builders: [2.0, 4.0] },
    minutes: [12, 28],
    budgetUsd: 14,
  },
};

export const SHELL_NAMES = [
  'grey', 'charcoal', 'white', 'red', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink',
  'gold', 'silver', 'clear-purple', 'clear-blue', 'clear-green', 'clear-red', 'clear-smoke',
];
