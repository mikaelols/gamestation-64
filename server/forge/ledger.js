// A small spending ledger: what the forge has spent this calendar month, against the plan's
// monthly API credits. Real spend (live mode) and simulated spend (demo mode) are kept apart.
// It only knows what the forge itself spent. The Console's Cost page is the source of truth.
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CREDITS_USD } from './pricing.js';

const month = () => new Date().toISOString().slice(0, 7);

function file(root) {
  return path.join(root, '.forge', 'ledger.json');
}

function read(root) {
  try {
    const l = JSON.parse(fs.readFileSync(file(root), 'utf8'));
    if (l.month === month()) return l;
  } catch {
    /* no ledger yet */
  }
  return { month: month(), spent: 0, simulated: 0, openai: 0, openaiSim: 0, games: 0 };
}

export function readLedger(root, env = {}) {
  const l = read(root);
  const total = Number(env.FORGE_CREDITS_USD) > 0 ? Number(env.FORGE_CREDITS_USD) : DEFAULT_CREDITS_USD;
  return { total, month: l.month, spent: round(l.spent), simulated: round(l.simulated), openai: round(l.openai || 0), openaiSim: round(l.openaiSim || 0), games: l.games };
}

/** `openai` spend (label artwork) is billed by OpenAI, so it is kept out of the Claude credits. */
export function recordSpend(root, usd, { simulated = false, game = false, openai = false } = {}) {
  if (!(usd > 0) && !game) return;
  const l = read(root);
  if (openai) l[simulated ? 'openaiSim' : 'openai'] = (l[simulated ? 'openaiSim' : 'openai'] || 0) + usd;
  else if (simulated) l.simulated += usd;
  else l.spent += usd;
  if (game) l.games += 1;
  fs.mkdirSync(path.dirname(file(root)), { recursive: true });
  fs.writeFileSync(file(root), JSON.stringify(l, null, 2));
}

export function resetSimulated(root) {
  const l = read(root);
  l.simulated = 0;
  l.openaiSim = 0;
  fs.mkdirSync(path.dirname(file(root)), { recursive: true });
  fs.writeFileSync(file(root), JSON.stringify(l, null, 2));
}

const round = (n) => Math.round(n * 10000) / 10000;
