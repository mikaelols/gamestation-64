// Offline test of the coin wallet: holds, previews, reprints, packs, restarts.
//   node server/forge/test-wallet.mjs   (also part of npm run test:forge)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Wallet, NotEnoughCoins } from './wallet.js';
import { PLAN } from './plan.js';

const fresh = () => fs.mkdtempSync(path.join(os.tmpdir(), 'forge-wallet-'));
const STANDARD = PLAN.tiers.standard;

// the welcome grant: 100 coins, once, and it survives a restart
{
  const root = fresh();
  let w = new Wallet(root);
  assert.equal(w.balance(), 100, 'a new wallet starts with the 100-coin developer grant');
  w = new Wallet(root);
  assert.equal(w.balance(), 100, 'reloading does not grant again');
  assert.equal(w.snapshot().entries.length, 1);
  fs.rmSync(root, { recursive: true, force: true });
}

// a build: hold, capture
{
  const root = fresh();
  const w = new Wallet(root);
  w.hold('job1', STANDARD, 'Build');
  assert.equal(w.balance(), 0, 'coins are taken when the build starts');
  assert.equal(w.held(), STANDARD);
  w.hold('job1', STANDARD, 'Build');
  assert.equal(w.balance(), 0, 'holding the same job twice does not charge twice');
  w.capture('job1');
  assert.equal(w.balance(), 0);
  assert.equal(w.held(), 0, 'a captured hold is no longer held');
  assert.equal(w.release('job1'), null, 'a captured hold cannot be released');
  assert.equal(new Wallet(root).balance(), 0, 'the ledger is on disk');
  fs.rmSync(root, { recursive: true, force: true });
}

// a build that fails: release gives everything back
{
  const root = fresh();
  const w = new Wallet(root);
  w.hold('job2', STANDARD, 'Build');
  w.release('job2');
  assert.equal(w.balance(), 100, 'a failed build costs nothing');
  assert.equal(w.release('job2'), null, 'releasing twice does not pay twice');
  assert.throws(() => w.hold('job3', 101, 'Too big'), (e) => e instanceof NotEnoughCoins && e.status === 402 && e.details.shortBy === 1);
  assert.equal(w.balance(), 100, 'a refused hold changes nothing');

  // a build that died with the server: the next start gives the coins back
  w.hold('job4', 40, 'Build');
  assert.equal(new Wallet(root).sweep(), 1);
  assert.equal(new Wallet(root).sweep(), 0);
  const after = new Wallet(root);
  after.sweep();
  assert.equal(after.balance(), 100);
  fs.rmSync(root, { recursive: true, force: true });
}

// previews: the free ones of the week, then a coin each; the week rolls over
{
  const root = fresh();
  let clock = 1_000_000_000_000;
  const w = new Wallet(root, { now: () => clock });
  for (let i = 0; i < PLAN.free.previewsPerWeek; i++) assert.equal(w.recordPreview(`p${i}`).charged, 0);
  assert.equal(w.previewsLeft(), 0);
  const paid = w.recordPreview('extra');
  assert.equal(paid.charged, PLAN.actions.extraPreview);
  assert.equal(w.balance(), 100 - PLAN.actions.extraPreview, 'the extra preview cost a coin');
  clock += 8 * 86400000;
  assert.equal(w.previewsLeft(), PLAN.free.previewsPerWeek, 'a new week, new free previews');

  const broke = new Wallet(fresh(), { now: () => clock });
  broke.hold('all', 100, 'Spend everything');
  for (let i = 0; i < PLAN.free.previewsPerWeek; i++) broke.recordPreview(`q${i}`);
  assert.throws(() => broke.checkPreview(), (e) => e.status === 402, 'no free previews and no coins: refused before any money is spent');
  fs.rmSync(root, { recursive: true, force: true });
}

// reprints, and getting the coins back when the artwork fails
{
  const root = fresh();
  const w = new Wallet(root);
  w.charge('reprint', PLAN.actions.reprintArt, 'd1-art1', 'New label artwork');
  assert.equal(w.balance(), 100 - PLAN.actions.reprintArt);
  w.charge('reprint', PLAN.actions.reprintArt, 'd1-art1', 'New label artwork');
  assert.equal(w.balance(), 100 - PLAN.actions.reprintArt, 'the same reprint is never charged twice');
  w.refund('reprint', 'd1-art1', 'Artwork failed');
  w.refund('reprint', 'd1-art1', 'Artwork failed');
  assert.equal(w.balance(), 100, 'refunded once');
  fs.rmSync(root, { recursive: true, force: true });
}

// packs: coins, and the first-pack bonus only once
{
  const root = fresh();
  const w = new Wallet(root);
  const starter = PLAN.packs.find((p) => p.name === 'Starter');
  w.buyPack('starter');
  assert.equal(w.balance(), 100 + starter.coins + PLAN.free.firstPackBonusCoins);
  w.buyPack('Starter');
  assert.equal(w.balance(), 100 + starter.coins * 2 + PLAN.free.firstPackBonusCoins, 'no second bonus');
  assert.throws(() => w.buyPack('nope'), /No such pack/);

  // append-only: ids run 1..n, and rows are never rewritten
  const rows = w.snapshot().entries.slice().reverse();
  assert.deepEqual(rows.map((r) => r.id), rows.map((_, i) => `e${i + 1}`));
  assert.equal(rows.at(-1).balanceAfter, w.balance());
  fs.rmSync(root, { recursive: true, force: true });
}

console.log('forge wallet OK');
