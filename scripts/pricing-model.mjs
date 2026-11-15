// Unit economics of the forge, computed from the code, so the pricing plan cannot drift from it.
//
//   npm run pricing                 print the tables
//   npm run pricing -- --write      refresh the generated tables inside docs/PRICING.md
//   npm run pricing:check           exit 1 if docs/PRICING.md is out of date (use in CI or before a commit)
//
// Inputs: server/forge/pricing.js (models, prices, tiers, artwork) and server/forge/plan.js (what
// players pay). Tables sit between <!-- pricing:begin NAME --> and <!-- pricing:end NAME -->
// markers in the document; the prose around them is written by hand.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TIERS, ART, MODELS, PRICES, DEFAULT_CREDITS_USD, costOf } from '../server/forge/pricing.js';
import { PLAN } from '../server/forge/plan.js';
import { analyze as slotOdds, WELCOME } from '../server/forge/slots.js';

const DOC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'PRICING.md');
const A = PLAN.assumptions;
const money = (n, d = 2) => `$${n.toFixed(d)}`;
const pct = (n) => `${Math.round(n * 100)}%`;
const mid = ([a, b]) => (a + b) / 2;
const table = (head, rows) => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

// ---------- cost of making one game ----------

const pitchUsd = costOf(MODELS.pitch, A.pitchUsage);

// AI pictures made in previews that never become a build still cost money: spread them over the builds that do.
const waste = (art) => (art * A.abandonedPreviewRate) / (1 - A.abandonedPreviewRate);

export function cogs(tierKey, { director = 1, art = ART.typical, pitch = 1 } = {}) {
  const t = TIERS[tierKey];
  const build = mid(t.split.director) * director + mid(t.split.engineer);
  const typical = pitchUsd * pitch + art + waste(art) + build;
  return {
    pitch: pitchUsd * pitch,
    art,
    waste: waste(art),
    build,
    typical,
    typicalLoaded: typical * (1 + A.failureOverhead), // what a game really costs once refunded failures are spread over it
    high: (pitchUsd * pitch + ART.usd[1] + waste(ART.usd[1]) + t.split.director[1] * director + t.split.engineer[1]) * (1 + A.failureOverhead),
    ceiling: pitchUsd + ART.usd[1] + t.budgetUsd, // the hard stop: the job aborts at the spending cap
  };
}

const packOf = (name) => PLAN.packs.find((p) => p.name === name);
const cheapest = PLAN.packs.reduce((a, b) => (b.usd / b.coins < a.usd / a.coins ? b : a)); // most coins per dollar
const dearest = PLAN.packs.reduce((a, b) => (b.usd / b.coins > a.usd / a.coins ? b : a));

/** Gross margin of one build of a tier, sold from a given pack, after payment fees. */
function margin(tierKey, pack, fees, cost) {
  const coins = PLAN.tiers[tierKey];
  const revenue = (coins * pack.usd) / pack.coins;
  const fee = (coins * (fees.pct * pack.usd + fees.fixed)) / pack.coins;
  return { revenue, fee, profit: revenue - fee - cost, margin: (revenue - fee - cost) / revenue };
}

// ---------- generated sections ----------

const sections = {};

sections.cogs = table(
  ['Tier', 'Pitch', 'Artwork (OpenAI)', 'Abandoned previews', 'Build (Claude, mid)', 'Typical, with failures', 'High, with failures', 'Hard ceiling (spending cap)'],
  Object.keys(TIERS).map((k) => {
    const c = cogs(k);
    return [TIERS[k].label, money(c.pitch), money(c.art), money(c.waste), money(c.build), `**${money(c.typicalLoaded)}**`, money(c.high), money(c.ceiling)];
  }),
);

sections.prices = table(
  ['Tier', 'Coins', `Price on ${dearest.name} pack`, `Price on ${cheapest.name} pack`, 'Typical cost', `Margin on ${cheapest.name} (typical)`, `Margin on ${cheapest.name} (high cost)`],
  Object.keys(TIERS).map((k) => {
    const coins = PLAN.tiers[k];
    const c = cogs(k);
    const lo = margin(k, cheapest, A.processor, c.typicalLoaded);
    const hi = margin(k, cheapest, A.processor, c.high);
    const flag = (m) => (m < A.targetGrossMargin ? ' ⚠' : '');
    return [TIERS[k].label, `**${coins}**`, money((coins * dearest.usd) / dearest.coins), money((coins * cheapest.usd) / cheapest.coins), money(c.typicalLoaded), `${pct(lo.margin)}${flag(lo.margin)}`, `${pct(hi.margin)}${hi.margin < 0.25 ? ' ⚠' : ''}`];
  }),
);

sections.actions = table(
  ['Action', 'Coins', 'What it costs us', 'Price at the dearest coin'],
  [
    ['Extra preview past the weekly free ones (pitch, stand-in artwork)', PLAN.actions.extraPreview, money(pitchUsd, 3), money(PLAN.actions.extraPreview * dearest.usd / dearest.coins)],
    ['New AI label picture (reprint)', PLAN.actions.reprintArt, money(ART.typical, 3), money(PLAN.actions.reprintArt * dearest.usd / dearest.coins)],
  ],
);

sections.packs = table(
  ['Pack', 'Price', 'Coins', 'Per coin', 'Bonus vs the base price', 'Standard builds'],
  PLAN.packs.map((p) => [p.name, money(p.usd, 0), p.coins, money(p.usd / p.coins, 3), pct(p.coins / (p.usd / 0.1) - 1), (p.coins / PLAN.tiers.standard).toFixed(1)]),
);

const blendedCostPerCoin = cogs('standard').typicalLoaded / PLAN.tiers.standard;
sections.packMargins = table(
  ['Pack', 'Fee card processor', `Fee ${A.mor.name.split(' (')[0].toLowerCase()}`, 'Cost if every coin is spent', 'Gross profit (card)', 'Gross margin (card)', 'Gross margin (merchant of record)'],
  PLAN.packs.map((p) => {
    const fee = A.processor.pct * p.usd + A.processor.fixed;
    const feeMor = A.mor.pct * p.usd + A.mor.fixed;
    const cost = p.coins * blendedCostPerCoin;
    return [p.name, money(fee), money(feeMor), money(cost), money(p.usd - fee - cost), pct((p.usd - fee - cost) / p.usd), pct((p.usd - feeMor - cost) / p.usd)];
  }),
);

sections.passes = table(
  ['Pass', 'Price a month', 'Coins', 'Expected spend', 'Cost to us', 'Payment fee', 'Gross profit', 'Gross margin'],
  PLAN.passes.map((p) => {
    const spent = p.coins * A.passSpendRate;
    const cost = spent * blendedCostPerCoin;
    const fee = A.processor.pct * p.usd + A.processor.fixed;
    return [p.name, money(p.usd), p.coins, `${Math.round(spent)} coins`, money(cost), money(fee), money(p.usd - cost - fee), pct((p.usd - cost - fee) / p.usd)];
  }),
);

{
  const monthlyWorst = PLAN.free.previewsPerWeek * pitchUsd * 4.33; // a free preview is a pitch with stand-in artwork
  const previewsLifetime = PLAN.free.typicalPreviewsPerUser * pitchUsd;
  const bonusCost = PLAN.free.firstPackBonusCoins * blendedCostPerCoin;
  const wSum = WELCOME.reduce((n, w) => n + w.weight, 0);
  const welcomeMult = WELCOME.reduce((n, w) => n + (w.weight * w.mult) / wSum, 0);
  const welcomeCoins = PLAN.slots.welcomeSpins * welcomeMult; // welcome spins are always 1 coin
  const welcomeCostIfSpent = welcomeCoins * blendedCostPerCoin;
  const welcomeCost = welcomeCostIfSpent * A.welcomeSpendRate;
  const lifetime = previewsLifetime + welcomeCost;
  const starter = PLAN.packs[0];
  const profitPerPayer = starter.usd - (A.processor.pct * starter.usd + A.processor.fixed) - starter.coins * blendedCostPerCoin;
  sections.free = table(
    ['Item', 'Value'],
    [
      ['Free previews a week (pitch, stand-in artwork)', PLAN.free.previewsPerWeek],
      ['Worst case: a free user who uses every preview, every week', `${money(monthlyWorst)} a month`],
      ['Typical previews of a free user, in total', `${money(previewsLifetime, 3)}`],
      ['Signup coins', `${PLAN.free.signupCoins} (Demo mode is the free taste of building: it costs nothing)`],
      [`Welcome spins (${PLAN.slots.welcomeSpins}, every one pays): coins won, on average`, `${welcomeCoins.toFixed(1)} coins (face value ${money(welcomeCoins * 0.1)})`],
      ['Welcome spins: cost to us if every coin is spent on builds', money(welcomeCostIfSpent)],
      [`Welcome spins: expected cost at a ${pct(A.welcomeSpendRate)} spend rate`, money(welcomeCost)],
      ['Typical total cost of a free user (previews and welcome spins)', money(lifetime)],
      ['First-pack bonus', `${PLAN.free.firstPackBonusCoins} coins, about ${money(bonusCost)} if spent`],
      [`Gross profit from one ${starter.name} pack`, money(profitPerPayer)],
      ['Free users one payer pays for, typical use', `${Math.floor(profitPerPayer / lifetime)}`],
      ['Break-even conversion to paid, typical use', pct(lifetime / profitPerPayer)],
      [`Break-even with ${Math.round(PLAN.slots.welcomeSpins / 2)} welcome spins instead`, pct((previewsLifetime + welcomeCost / 2) / profitPerPayer)],
      ['Break-even conversion to paid, worst case for 3 months of previews', pct(Math.min(1, (monthlyWorst * 3 + welcomeCost) / profitPerPayer))],
    ],
  );
}

{
  const rows = [];
  for (const credits of [DEFAULT_CREDITS_USD, DEFAULT_CREDITS_USD * 2]) {
    const usable = credits * (1 - A.houseReserve);
    for (const k of Object.keys(TIERS)) {
      const c = cogs(k);
      const claude = c.pitch + c.build; // Claude part only: the artwork is billed by OpenAI, not from these credits
      const games = Math.floor(usable / (claude * (1 + A.failureOverhead)));
      rows.push([`$${credits}`, TIERS[k].label, games, money(games * c.art), `${(games / 4.33).toFixed(1)}`]);
    }
  }
  sections.house = table(['Claude credits a month', 'Tier', 'Games a month', 'OpenAI spend for their artwork', 'Games a week'], rows);
}

{
  const o = slotOdds();
  const dearestCoin = dearest.usd / dearest.coins;
  const wSum = WELCOME.reduce((n, w) => n + w.weight, 0);
  const welcomeMult = WELCOME.reduce((n, w) => n + (w.weight * w.mult) / wSum, 0);
  const fmt = (n) => n.toLocaleString('en-US');
  sections.slotOdds = [
    table(
      ['Combination on the middle row', 'Pays', 'Odds', 'Coins at bet 1', 'Coins at bet 5'],
      o.rows.map((r) => [r.glyphs, `×${r.mult}`, `1 in ${fmt(Math.round(r.odds))}`, r.mult, r.mult * 5]),
    ),
    '',
    table(
      ['Machine', 'Value'],
      [
        ['Reels', 'three identical reels of 20 stops, one payline (the middle row)'],
        ['Return to player (RTP)', `${(o.rtp * 100).toFixed(2)}%`],
        ['House edge', `${((1 - o.rtp) * 100).toFixed(2)}%`],
        ['Spins that win', `${(o.hitRate * 100).toFixed(1)}% (about ${Math.round(o.hitRate * 10)} in 10)`],
        ['Smallest payout', `×${Math.min(...o.rows.map((r) => r.mult))} the bet: every win is a real win`],
        ['Jackpot', `1 in ${fmt(Math.round(o.jackpotOdds))}`],
        ['Bets', PLAN.slots.bets.join(', ') + ' coins'],
        ['Welcome spins', `${PLAN.slots.welcomeSpins}, free, every one pays, average ×${welcomeMult.toFixed(2)}`],
        ['Daily net-loss limit', `${PLAN.slots.dailyLossLimit} coins in 24 hours (face value ${money(PLAN.slots.dailyLossLimit * dearestCoin)})`],
        ['Minimum time between spins', `${PLAN.slots.minSpinMs} ms, no auto-spin`],
      ],
    ),
  ].join('\n');
  sections.slotEconomics = table(
    ['What', 'Value'],
    [
      ['House keeps, per 100 coins bet', `${((1 - o.rtp) * 100).toFixed(1)} coins`],
      ['House keeps, per 1,000 coins bet, at the dearest coin', money((1 - o.rtp) * 1000 * dearestCoin)],
      ['Most a player can lose in a day (limit plus one top bet)', `${PLAN.slots.dailyLossLimit + Math.max(...PLAN.slots.bets)} coins (${money((PLAN.slots.dailyLossLimit + Math.max(...PLAN.slots.bets)) * dearestCoin)})`],
      ['Largest single payout', `${250 * Math.max(...PLAN.slots.bets)} coins (${money(250 * Math.max(...PLAN.slots.bets) * blendedCostPerCoin)} of build cost if spent)`],
      ['Cost to us of a coin when it is spent on a build', money(blendedCostPerCoin, 4)],
      ['Coin value to a player at the dearest pack', money(dearestCoin, 3)],
    ],
  );
}

sections.levers = table(
  ['Tier', 'Typical cost now', 'With the levers', 'Saving', `Margin on ${cheapest.name} now`, `Margin on ${cheapest.name} with levers`],
  Object.keys(TIERS).map((k) => {
    const now = cogs(k);
    const opt = cogs(k, { director: PLAN.levers.directorFactor, art: PLAN.levers.artUsd, pitch: PLAN.levers.pitchFactor });
    return [
      TIERS[k].label,
      money(now.typicalLoaded),
      money(opt.typicalLoaded),
      pct(1 - opt.typicalLoaded / now.typicalLoaded),
      pct(margin(k, cheapest, A.processor, now.typicalLoaded).margin),
      pct(margin(k, cheapest, A.processor, opt.typicalLoaded).margin),
    ];
  }),
);

// What a model is used for: its roles, or the note on its price row when no role uses it.
const usedFor = (m) => {
  const roles = [m === MODELS.director ? 'Director' : '', m === MODELS.engineer ? 'Engineer' : '', m === MODELS.pitch ? 'pitch' : ''].filter(Boolean);
  if (!roles.length) return PRICES[m].note || 'Not used';
  return roles.length > 1 ? `${roles.slice(0, -1).join(', ')} and ${roles.at(-1)}` : roles[0];
};
sections.prices_list = table(
  ['Model', 'Input $/M', 'Output $/M', 'Cache read $/M', 'Used for'],
  Object.entries(PRICES).map(([m, p]) => [m, p.input, p.output, p.cacheRead, usedFor(m)]),
);

// ---------- output ----------

const stamp = `<!-- generated by npm run pricing from server/forge/pricing.js and plan.js (plan v${PLAN.version}, ${PLAN.updated}); do not edit between the markers -->`;
const block = (name) => `<!-- pricing:begin ${name} -->\n${stamp}\n\n${sections[name]}\n\n<!-- pricing:end ${name} -->`;

function render(doc) {
  let out = doc;
  for (const name of Object.keys(sections)) {
    const re = new RegExp(`<!-- pricing:begin ${name} -->[\\s\\S]*?<!-- pricing:end ${name} -->`);
    if (re.test(out)) out = out.replace(re, () => block(name));
  }
  return out;
}

const args = process.argv.slice(2);
if (args.includes('--write') || args.includes('--check')) {
  const doc = fs.readFileSync(DOC, 'utf8');
  const missing = Object.keys(sections).filter((n) => !doc.includes(`<!-- pricing:begin ${n} -->`));
  const fresh = render(doc);
  if (args.includes('--check')) {
    if (fresh !== doc || missing.length) {
      console.error(`docs/PRICING.md is out of date${missing.length ? ` (no marker for: ${missing.join(', ')})` : ''}. Run: npm run pricing -- --write`);
      process.exit(1);
    }
    console.log('docs/PRICING.md is up to date.');
  } else {
    fs.writeFileSync(DOC, fresh);
    console.log(`docs/PRICING.md updated${missing.length ? ` (no marker for: ${missing.join(', ')})` : ''}.`);
  }
} else {
  for (const name of Object.keys(sections)) console.log(`\n## ${name}\n\n${sections[name]}`);
}
