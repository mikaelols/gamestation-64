// The coin wallet: an append-only ledger in .forge/wallet.json.
//
// Every change is a row; the balance is the sum of the rows. Nothing is edited or deleted. Builds use
// holds: coins are taken when a build starts (`hold`), kept when the game is signed off (`capture`),
// or given back in full when the build fails or is cancelled (`release`). See docs/PRICING.md.
//
// This is the local stand-in for the real thing (accounts, a database, payments): one wallet for the
// whole dev server, and "buying" coins is a simulated checkout that moves no money.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { PLAN } from './plan.js';

const DAY = 86400000;
const DEFAULT_NAME = 'Player 1';
export const AVATARS = 8;

export class NotEnoughCoins extends Error {
  constructor(needed, balance, what) {
    super(`${what} costs ${needed} coin${needed === 1 ? '' : 's'} and you have ${balance}.`);
    this.status = 402;
    this.details = { needed, balance, shortBy: needed - balance };
  }
}

export class Wallet {
  constructor(root, { now = () => Date.now() } = {}) {
    this.file = path.join(root, '.forge', 'wallet.json');
    this.now = now;
    this.data = this.load();
    this.grantWelcome();
  }

  load() {
    try {
      const d = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (Array.isArray(d.entries)) {
        return {
          entries: d.entries,
          holds: d.holds || {},
          slot: d.slot || { lockUntil: 0, lastSpinAt: 0 },
          profile: d.profile || { name: DEFAULT_NAME, avatar: 0 },
        };
      }
    } catch {
      /* a new wallet */
    }
    return { entries: [], holds: {}, slot: { lockUntil: 0, lastSpinAt: 0 }, profile: { name: DEFAULT_NAME, avatar: 0 } };
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }

  /** Append one row. `ref` makes a (kind, ref) pair unique: repeating it returns the first row. */
  add(kind, delta, ref, note) {
    if (ref) {
      const same = this.data.entries.find((e) => e.kind === kind && e.ref === ref);
      if (same) return same;
    }
    const entry = { id: `e${this.data.entries.length + 1}`, ts: this.now(), kind, delta, ref: ref || '', note: note || '' };
    this.data.entries.push(entry);
    this.save();
    return entry;
  }

  balance() {
    return this.data.entries.reduce((n, e) => n + e.delta, 0);
  }

  held() {
    return Object.values(this.data.holds).reduce((n, h) => (h.state === 'open' ? n + h.coins : n), 0);
  }

  /** The local developer's starting coins. In the product, signup coins are 0 (see plan.js). */
  grantWelcome() {
    const coins = PLAN.dev.welcomeGrantCoins;
    if (coins > 0) this.add('grant', coins, 'welcome', 'Welcome grant from the developer');
  }

  spend(coins, what) {
    const balance = this.balance();
    if (balance < coins) throw new NotEnoughCoins(coins, balance, what);
  }

  // ---------- previews: some free every week, then a coin each ----------

  previewsUsed() {
    const since = this.now() - 7 * DAY;
    return this.data.entries.filter((e) => e.kind === 'preview' && e.ts > since).length;
  }

  previewsLeft() {
    return Math.max(0, PLAN.free.previewsPerWeek - this.previewsUsed());
  }

  /** Throws if the player could not pay for one more preview. Call before spending money on the pitch. */
  checkPreview() {
    if (this.previewsLeft() === 0) this.spend(PLAN.actions.extraPreview, 'Another preview this week');
  }

  /** Record a preview that was made. Free while the weekly ones last, otherwise a coin. */
  recordPreview(ref) {
    const free = this.previewsLeft() > 0;
    if (free) this.add('preview', 0, ref, 'Preview (free)');
    else {
      this.spend(PLAN.actions.extraPreview, 'Another preview this week');
      this.add('preview', -PLAN.actions.extraPreview, ref, 'Preview (after the free ones)');
    }
    return { charged: free ? 0 : PLAN.actions.extraPreview, left: this.previewsLeft() };
  }

  // ---------- one-off charges ----------

  charge(kind, coins, ref, note) {
    if (coins <= 0) return null;
    if (!this.data.entries.some((e) => e.kind === kind && e.ref === ref)) this.spend(coins, note);
    return this.add(kind, -coins, ref, note);
  }

  /** Give back a one-off charge (the thing it paid for failed). */
  refund(kind, ref, note) {
    const charge = this.data.entries.find((e) => e.kind === kind && e.ref === ref && e.delta < 0);
    if (!charge) return null;
    return this.add('refund', -charge.delta, `${kind}:${ref}`, note || 'Coins returned');
  }

  // ---------- holds for builds ----------

  hold(ref, coins, note) {
    const open = this.data.holds[ref];
    if (open) return open;
    this.spend(coins, note || 'This build');
    this.add('hold', -coins, ref, note || 'Build started');
    this.data.holds[ref] = { coins, state: 'open' };
    this.save();
    return this.data.holds[ref];
  }

  capture(ref) {
    const h = this.data.holds[ref];
    if (!h || h.state !== 'open') return null;
    h.state = 'captured';
    this.add('capture', 0, ref, 'Game signed off: coins spent');
    return h;
  }

  release(ref, note) {
    const h = this.data.holds[ref];
    if (!h || h.state !== 'open') return null;
    h.state = 'released';
    this.add('release', h.coins, ref, note || 'Build did not finish: coins returned');
    return h;
  }

  /** After a restart no build is running, so any open hold is a build that died: give the coins back. */
  sweep() {
    let n = 0;
    for (const ref of Object.keys(this.data.holds)) if (this.release(ref, 'Server restarted mid-build: coins returned')) n += 1;
    return n;
  }

  // ---------- buying (simulated checkout) ----------

  buyPack(name) {
    const pack = PLAN.packs.find((p) => p.name.toLowerCase() === String(name).toLowerCase());
    if (!pack) throw Object.assign(new Error('No such pack.'), { status: 400 });
    const first = !this.data.entries.some((e) => e.kind === 'purchase');
    const ref = `pack-${Date.now().toString(36)}-${randomBytes(2).toString('hex')}`;
    this.add('purchase', pack.coins, ref, `${pack.name} pack, $${pack.usd} (simulated checkout, no money moved)`);
    if (first && PLAN.free.firstPackBonusCoins > 0) this.add('bonus', PLAN.free.firstPackBonusCoins, 'first-pack', 'First-pack bonus');
    return pack;
  }

  // ---------- the local profile (a stand-in for a login) ----------

  setProfile(name, avatar) {
    const clean = String(name ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 18);
    this.data.profile = {
      name: clean || this.data.profile.name || DEFAULT_NAME,
      avatar: Number.isInteger(avatar) && avatar >= 0 && avatar < AVATARS ? avatar : this.data.profile.avatar || 0,
    };
    this.save();
    return this.data.profile;
  }

  // ---------- what the dashboard shows ----------

  snapshot() {
    let running = 0;
    const rows = this.data.entries.map((e) => ({ ...e, balanceAfter: (running += e.delta) }));
    return {
      account: { ...this.data.profile, signedIn: true },
      balance: this.balance(),
      held: this.held(),
      welcomeSpinsLeft: Math.max(0, PLAN.slots.welcomeSpins - this.data.entries.filter((e) => e.kind === 'freespin').length),
      previewsPerWeek: PLAN.free.previewsPerWeek,
      previewsLeft: this.previewsLeft(),
      entries: rows.slice(-25).reverse(),
    };
  }
}
