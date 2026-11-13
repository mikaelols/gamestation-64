// The slot machine: another way to move coins, and a game of chance that the house wins in the long
// run. Everything that matters happens here, on the server: the dice, the payout, the limits.
// The dashboard only animates what this returns.
//
// Design rules (see docs/PRICING.md, "Slot machine"):
//   * The odds are real and shown to the player: three identical reels of 20 stops, one payline,
//     a return to player (RTP) of about 92%. `analyze()` computes it exactly by listing every outcome.
//   * No payout is smaller than twice the bet, so a "win" is always a real win. Nothing is
//     celebrated that loses money, and nothing is staged as a near miss: the reels land where the
//     dice say and the symbols above and below are the real neighbours on the reel.
//   * The first 10 spins are welcome spins: free, and every one pays (the player is told so).
//   * Limits protect the player: a net-loss cap per day, a pause button that cannot be undone early,
//     no auto-spin and a minimum time between spins.
import { randomInt } from 'node:crypto';
import { PLAN } from './plan.js';
import { NotEnoughCoins } from './wallet.js';

export const SYMBOLS = {
  C: { glyph: '🍒', name: 'Cherry' },
  L: { glyph: '🍋', name: 'Lemon' },
  B: { glyph: '🔔', name: 'Bell' },
  S: { glyph: '⭐', name: 'Star' },
  D: { glyph: '💎', name: 'Diamond' },
  G: { glyph: '🎮', name: 'Cartridge' },
};

// One reel of 20 stops. All three reels are the same.
export const STRIP = ['C', 'L', 'B', 'C', 'S', 'C', 'L', 'B', 'C', 'D', 'L', 'C', 'B', 'L', 'C', 'S', 'L', 'B', 'C', 'G'];
const N = STRIP.length;

/** Payout for three of a kind, as a multiple of the bet. Any two cherries pay TWO_CHERRIES. */
export const PAY3 = { C: 5, L: 5, B: 10, S: 25, D: 75, G: 250 };
export const TWO_CHERRIES = 2;

/** What a welcome spin pays, as a share of welcome spins. Every one wins; the average is about 3x the bet. */
export const WELCOME = [
  { combo: 'CC', mult: TWO_CHERRIES, weight: 78 },
  { combo: 'CCC', mult: PAY3.C, weight: 17 },
  { combo: 'BBB', mult: PAY3.B, weight: 4 },
  { combo: 'SSS', mult: PAY3.S, weight: 0.9 },
  { combo: 'DDD', mult: PAY3.D, weight: 0.1 },
];

export const symbolsAt = (stops) => stops.map((s) => STRIP[s]);

/** Multiple of the bet paid by the three symbols on the payline. */
export function payoutMult(symbols) {
  const [a, b, c] = symbols;
  if (a === b && b === c) return PAY3[a];
  if (symbols.filter((s) => s === 'C').length >= 2) return TWO_CHERRIES;
  return 0;
}

/** Exact odds, from listing all 20 x 20 x 20 outcomes. */
export function analyze() {
  const total = N ** 3;
  let paid = 0;
  let wins = 0;
  const byMult = new Map();
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      for (let k = 0; k < N; k++) {
        const syms = [STRIP[i], STRIP[j], STRIP[k]];
        const m = payoutMult(syms);
        if (!m) continue;
        paid += m;
        wins += 1;
        const key = syms[0] === syms[1] && syms[1] === syms[2] ? syms[0].repeat(3) : 'CC';
        byMult.set(key, { combo: key, mult: m, count: (byMult.get(key)?.count || 0) + 1 });
      }
    }
  }
  const rows = [...byMult.values()]
    .map((r) => ({ ...r, odds: total / r.count, glyphs: r.combo === 'CC' ? '🍒🍒 + any' : [...r.combo].map((s) => SYMBOLS[s].glyph).join('') }))
    .sort((a, b) => b.mult - a.mult || a.odds - b.odds);
  return { total, rtp: paid / total, hitRate: wins / total, rows, jackpotOdds: total / rows[0].count };
}

// ---------- dice ----------

const pickRandom = (list, rng) => list[rng(list.length)];

export function spinStops(rng = randomInt) {
  return [rng(N), rng(N), rng(N)];
}

/** Stops for a welcome spin: choose the prize, then put the reels where it pays. */
export function welcomeStops(rng = randomInt) {
  const sum = WELCOME.reduce((n, w) => n + w.weight, 0);
  let r = (rng(1_000_000) / 1_000_000) * sum;
  const prize = WELCOME.find((w) => (r -= w.weight) < 0) || WELCOME[0];
  const stopsOf = (sym) => STRIP.map((s, i) => (s === sym ? i : -1)).filter((i) => i >= 0);
  const stopsNot = (sym) => STRIP.map((s, i) => (s !== sym ? i : -1)).filter((i) => i >= 0);
  if (prize.combo === 'CC') {
    const odd = rng(3);
    return [0, 1, 2].map((reel) => pickRandom(reel === odd ? stopsNot('C') : stopsOf('C'), rng));
  }
  return [0, 1, 2].map(() => pickRandom(stopsOf(prize.combo[0]), rng));
}

// ---------- the machine, for one wallet ----------

const HOUR = 3600000;

export class SlotError extends Error {
  constructor(message, status = 429, details = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function slotData(wallet) {
  wallet.data.slot ||= { lockUntil: 0, lastSpinAt: 0 };
  return wallet.data.slot;
}

/** Net coins won or lost on paid spins in the last 24 hours (welcome spins do not count). */
export function dailyNet(wallet, now = wallet.now()) {
  const since = now - 24 * HOUR;
  const paidRefs = new Set();
  let net = 0;
  let spins = 0;
  for (const e of wallet.data.entries) {
    if (e.ts <= since) continue;
    if (e.kind === 'spin') {
      paidRefs.add(e.ref);
      net += e.delta;
      spins += 1;
    }
  }
  for (const e of wallet.data.entries) if (e.ts > since && e.kind === 'win' && paidRefs.has(e.ref)) net += e.delta;
  return { net, spins };
}

export function welcomeLeft(wallet) {
  const used = wallet.data.entries.filter((e) => e.kind === 'freespin').length;
  return Math.max(0, PLAN.slots.welcomeSpins - used);
}

export function status(wallet) {
  const cfg = PLAN.slots;
  const odds = analyze();
  const day = dailyNet(wallet);
  const now = wallet.now();
  const lock = slotData(wallet).lockUntil;
  let paidSpins = 0;
  let paidNet = 0;
  const refs = new Set();
  for (const e of wallet.data.entries) if (e.kind === 'spin') (refs.add(e.ref), (paidSpins += 1), (paidNet += e.delta));
  for (const e of wallet.data.entries) if (e.kind === 'win' && refs.has(e.ref)) paidNet += e.delta;
  return {
    glyphs: Object.fromEntries(Object.entries(SYMBOLS).map(([k, v]) => [k, v.glyph])),
    strip: STRIP,
    bets: cfg.bets,
    welcomeSpins: cfg.welcomeSpins,
    welcomeLeft: welcomeLeft(wallet),
    paytable: odds.rows.map((r) => ({ combo: r.combo, glyphs: r.glyphs, mult: r.mult, odds: Math.round(r.odds) })),
    rtp: odds.rtp,
    hitRate: odds.hitRate,
    jackpotOdds: Math.round(odds.jackpotOdds),
    daily: { net: day.net, spins: day.spins, limit: cfg.dailyLossLimit, left: Math.max(0, cfg.dailyLossLimit + day.net) },
    lockedUntil: lock > now ? lock : 0,
    reminderEvery: cfg.reminderEvery,
    minSpinMs: cfg.minSpinMs,
    lifetime: { spins: paidSpins, net: paidNet },
  };
}

/** One spin. Throws SlotError (429), NotEnoughCoins (402) or a 400 for a bad bet. */
export function spin(wallet, { bet = 1, rng = randomInt } = {}) {
  const cfg = PLAN.slots;
  const now = wallet.now();
  const slot = slotData(wallet);

  if (slot.lockUntil > now) throw new SlotError('You paused the slot machine. It is closed for you until it ends.', 429, { lockedUntil: slot.lockUntil });
  if (now - slot.lastSpinAt < cfg.minSpinMs) throw new SlotError('One spin at a time.', 429);

  const free = welcomeLeft(wallet) > 0;
  const stake = free ? 1 : Number(bet);
  if (!free) {
    if (!cfg.bets.includes(stake)) throw new SlotError(`Bets are ${cfg.bets.join(', ')} coins.`, 400);
    const day = dailyNet(wallet, now);
    if (day.net <= -cfg.dailyLossLimit) {
      throw new SlotError(`Daily limit reached: you are ${-day.net} coins down in the last 24 hours. The slot machine opens again later.`, 429, { dailyLimit: true });
    }
    const balance = wallet.balance();
    if (balance < stake) throw new NotEnoughCoins(stake, balance, 'This spin');
  }

  const stops = free ? welcomeStops(rng) : spinStops(rng);
  const symbols = symbolsAt(stops);
  const mult = payoutMult(symbols);
  const payout = mult * stake;
  const ref = `s${wallet.data.entries.length + 1}`;

  if (free) wallet.add('freespin', 0, ref, `Welcome spin ${PLAN.slots.welcomeSpins - welcomeLeft(wallet) + 1} of ${PLAN.slots.welcomeSpins}`);
  else wallet.add('spin', -stake, ref, `Slot spin, bet ${stake}`);
  if (payout > 0) wallet.add('win', payout, ref, `Slot win ×${mult}${free ? ' (welcome spin)' : ''}`);
  slot.lastSpinAt = now;
  wallet.save();

  return { stops, symbols, mult, payout, bet: stake, free, net: payout - (free ? 0 : stake) };
}

/** The player's own off switch. It can be extended but never shortened. */
export function pause(wallet, hours) {
  const slot = slotData(wallet);
  const h = Math.min(24 * 30, Math.max(1, Number(hours) || 24));
  slot.lockUntil = Math.max(slot.lockUntil, wallet.now() + h * HOUR);
  wallet.save();
  return slot.lockUntil;
}
