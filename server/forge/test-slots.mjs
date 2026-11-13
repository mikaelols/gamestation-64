// Offline test of the slot machine: the odds, the welcome spins, the ledger and the player's limits.
//   node server/forge/test-slots.mjs   (also part of npm run test:forge)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Wallet, NotEnoughCoins } from './wallet.js';
import { PLAN } from './plan.js';
import * as slots from './slots.js';

const fresh = (opts) => new Wallet(fs.mkdtempSync(path.join(os.tmpdir(), 'forge-slots-')), opts);
const seeded = (seed) => {
  let a = seed | 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (n) => Math.floor(r() * n);
};

// ---------- the odds ----------
const odds = slots.analyze();
assert.ok(odds.rtp > 0.9 && odds.rtp < 0.93, `RTP is about 92% (${odds.rtp})`);
assert.ok(odds.hitRate > 0.29 && odds.hitRate < 0.33, `about three spins in ten win (${odds.hitRate})`);
assert.ok(odds.rows.every((r) => r.mult >= 2), 'no payout is smaller than twice the bet: a win is always a real win');
assert.equal(odds.jackpotOdds, 8000);
assert.equal(odds.total, 8000);
assert.equal(Math.max(...odds.rows.map((r) => r.mult)), 250, 'the big prize is 250 times the bet');

// the exact figure is what the dice really do
{
  const rng = seeded(42);
  const spins = 1_000_000;
  let paid = 0;
  for (let i = 0; i < spins; i++) paid += slots.payoutMult(slots.symbolsAt(slots.spinStops(rng)));
  const observed = paid / spins;
  assert.ok(Math.abs(observed - odds.rtp) < 0.02, `a million spins pay back ${observed.toFixed(4)}, the table says ${odds.rtp.toFixed(4)}`);
}

// ---------- welcome spins: free, and every one pays ----------
{
  let clock = 1_000_000_000_000;
  const w = fresh({ now: () => clock });
  const start = w.balance();
  let won = 0;
  const seen = [];
  for (let i = 0; i < PLAN.slots.welcomeSpins; i++) {
    clock += 2000;
    const r = slots.spin(w, { bet: 5 }); // the bet is ignored on a welcome spin
    assert.equal(r.free, true);
    assert.equal(r.bet, 1);
    assert.ok(r.payout > 0, 'every welcome spin pays');
    assert.equal(slots.payoutMult(r.symbols), r.mult, 'what the reels show is what was paid');
    assert.equal(slots.symbolsAt(r.stops).join(''), r.symbols.join(''));
    won += r.payout;
    seen.push(r.mult);
  }
  assert.equal(w.balance(), start + won, 'a welcome spin costs nothing, the win is credited');
  assert.equal(slots.welcomeLeft(w), 0);
  clock += 2000;
  const paid = slots.spin(w, { bet: 2 });
  assert.equal(paid.free, false, 'the eleventh spin is a normal one');
  assert.equal(paid.bet, 2);
  assert.equal(w.balance(), start + won - 2 + paid.payout);

  // over many new players, the welcome spins pay what the plan says (about 3.1 times the bet)
  const rng = seeded(7);
  let total = 0;
  const n = 5000;
  for (let i = 0; i < n; i++) {
    const stops = slots.welcomeStops(rng);
    const m = slots.payoutMult(slots.symbolsAt(stops));
    assert.ok(m >= 2);
    total += m;
  }
  const sum = slots.WELCOME.reduce((a, x) => a + x.weight, 0);
  const expected = slots.WELCOME.reduce((a, x) => a + (x.weight * x.mult) / sum, 0);
  assert.ok(Math.abs(total / n - expected) / expected < 0.15, `welcome average ${total / n} vs ${expected}`);
}

// ---------- ledger, bets, balance ----------
{
  let clock = 5_000_000_000_000;
  const w = fresh({ now: () => clock });
  for (let i = 0; i < PLAN.slots.welcomeSpins; i++) {
    clock += 2000;
    slots.spin(w, {});
  }
  const before = w.balance();
  clock += 2000;
  const r = slots.spin(w, { bet: 5 });
  assert.ok(w.data.entries.some((e) => e.kind === 'spin' && e.delta === -5), 'the bet is a ledger row');
  assert.equal(w.balance(), before - 5 + r.payout);

  assert.throws(() => slots.spin(w, { bet: 3 }), (e) => e.status === 429, 'too soon after the last spin');
  clock += 2000;
  assert.throws(() => slots.spin(w, { bet: 3 }), (e) => e.status === 400, 'only the listed bets');

  const broke = fresh({ now: () => clock });
  for (let i = 0; i < PLAN.slots.welcomeSpins; i++) {
    clock += 2000;
    slots.spin(broke, {});
  }
  broke.hold('everything', broke.balance(), 'Spend it all');
  clock += 2000;
  assert.throws(() => slots.spin(broke, { bet: 1 }), (e) => e instanceof NotEnoughCoins && e.status === 402);
}

// ---------- the player's limits ----------
{
  let clock = 9_000_000_000_000;
  const w = fresh({ now: () => clock });
  for (let i = 0; i < PLAN.slots.welcomeSpins; i++) {
    clock += 2000;
    slots.spin(w, {});
  }
  assert.equal(slots.dailyNet(w).net, 0, 'welcome spins do not count towards the daily limit');
  w.buyPack('Studio'); // plenty of coins
  // an RNG that always lands on lemon, bell, star: never a win
  const losing = (() => {
    const seq = [1, 2, 4];
    let i = 0;
    return () => seq[i++ % 3];
  })();
  let lost = 0;
  while (lost < PLAN.slots.dailyLossLimit) {
    clock += 2000;
    const r = slots.spin(w, { bet: 5, rng: losing });
    assert.equal(r.payout, 0);
    lost += 5;
  }
  clock += 2000;
  assert.throws(() => slots.spin(w, { bet: 1 }), (e) => e.status === 429 && e.details.dailyLimit, 'the machine closes at the daily loss limit');
  assert.equal(slots.status(w).daily.left, 0);
  clock += 25 * 3600000;
  assert.doesNotThrow(() => slots.spin(w, { bet: 1 }), 'and opens again a day later');

  // the pause button
  clock += 2000;
  const until = slots.pause(w, 1);
  assert.throws(() => slots.spin(w, { bet: 1 }), (e) => e.status === 429 && e.details.lockedUntil === until);
  assert.equal(slots.status(w).lockedUntil, until);
  assert.equal(slots.pause(w, 1), until, 'the pause cannot be shortened by asking again');
  clock += 3 * 3600000;
  assert.doesNotThrow(() => slots.spin(w, { bet: 1 }), 'it ends when it ends');
}

// the state survives a restart
{
  let clock = 20_000_000_000_000;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-slots-'));
  const a = new Wallet(root, { now: () => clock });
  for (let i = 0; i < 4; i++) {
    clock += 2000;
    slots.spin(a, {});
  }
  slots.pause(a, 2);
  const b = new Wallet(root, { now: () => clock });
  assert.equal(slots.welcomeLeft(b), PLAN.slots.welcomeSpins - 4, 'welcome spins used are remembered');
  assert.ok(slots.status(b).lockedUntil > clock, 'so is the pause');
}

console.log(`forge slots OK  (RTP ${(odds.rtp * 100).toFixed(2)}%, wins ${(odds.hitRate * 100).toFixed(1)}% of spins, jackpot 1 in ${odds.jackpotOdds})`);
