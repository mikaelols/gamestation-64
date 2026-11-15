// The commercial side of the forge: what a player would pay. One place for every number the
// pricing and credit plan (docs/PRICING.md) talks about. The cost side lives in pricing.js (models,
// prices, tiers); `npm run pricing` combines the two into the tables in the plan.
//
// The local wallet and the slot machine read these numbers (wallet.js, slots.js); payments are
// simulated. For everything else it is the plan, in code.
//
// Keep this file and docs/PRICING.md in step: change a number here, run `npm run pricing -- --write`,
// then re-read the prose around the tables.

export const PLAN = {
  version: 10,
  updated: '2026-11-15',

  // One "Coin" buys a slice of a build. Players never see dollars per build, only coins.
  coinName: 'Coins',

  // Local development only: the wallet on this machine starts with these coins (about one Standard
  // game) so the dashboard can be tried end to end. Players of a real product start with signupCoins.
  dev: { welcomeGrantCoins: 100 },

  // What a finished build costs the player, by quality tier. The price is fixed: the player is
  // never billed for how long the Director thought. Includes the first AI label picture.
  tiers: { sketch: 40, standard: 100, polished: 250 },

  // Smaller things that cost real money behind the scenes.
  actions: {
    extraPreview: 1, // a pitch (stand-in artwork) after the free previews of the week are used
    reprintArt: 4, // a new AI label picture
  },

  free: {
    previewsPerWeek: 10, // pitch + stand-in artwork, no AI picture, no build
    typicalPreviewsPerUser: 4, // what a free user really does before leaving or paying
    signupCoins: 0, // the free taste of building is Demo mode, which costs nothing
    firstPackBonusCoins: 10, // one-off, on the first pack bought
  },

  // The slot machine (server/forge/slots.js): another way to move coins. The odds are fixed in that
  // file (about 92% back to the player); these are the rules around them.
  slots: {
    welcomeSpins: 10, // free, one time, every one pays
    bets: [1, 2, 5], // coins a spin
    dailyLossLimit: 50, // net coins a player can lose on paid spins in 24 hours, then the machine closes
    minSpinMs: 1200, // no auto-spin: at least this long between spins
    reminderEvery: 25, // the screen shows a reminder with the net result every this many spins
  },

  // One-off coin packs. The base price is 10 cents a coin; bigger packs give coins back.
  packs: [
    { name: 'Starter', usd: 10, coins: 100 },
    { name: 'Arcade', usd: 20, coins: 220 },
    { name: 'Pro', usd: 50, coins: 600 },
    { name: 'Studio', usd: 100, coins: 1300 },
  ],

  // Monthly passes: coins every month, one month of rollover, plus perks.
  passes: [
    { name: 'Pass', usd: 9.99, coins: 120 },
    { name: 'Pro Pass', usd: 24.99, coins: 320 },
  ],

  assumptions: {
    failureOverhead: 0.1, // extra spend on builds that fail and are refunded, as a share of cost
    abandonedPreviewRate: 0.3, // share of AI-art previews that never turn into a build
    processor: { name: 'Card processor (Stripe-style)', pct: 0.029, fixed: 0.3 },
    mor: { name: 'Merchant of record (Paddle-style)', pct: 0.05, fixed: 0.5 },
    welcomeSpendRate: 0.6, // share of the coins won on welcome spins that get spent on builds
    passSpendRate: 0.85, // share of a pass's coins that actually get spent
    houseReserve: 0.1, // share of the monthly Claude credits kept back in house mode
    targetGrossMargin: 0.55, // after payment fees, at typical cost, on the cheapest-per-coin pack
    pitchUsage: { input_tokens: 1400, output_tokens: 900 }, // one pitch, for costing it
  },

  // Cost levers worth pulling if margins are thin. The script shows what they would do.
  levers: {
    // Multiplies the Director's share. 1 since version 8: that lever is pulled, the Director runs
    // on Claude Opus 5.5 ($4/$20). 2 would price a Fable 5.2 Director ($8/$40) again.
    directorFactor: 1,
    artUsd: 0.05, // artwork at low quality
    pitchFactor: 0.15, // pitch written by Haiku 5.5 instead of Sonnet 5.5
  },
};
