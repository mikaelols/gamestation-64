// The choices on the creation dashboard. The browser builds its form from this list
// (GET /api/forge/config), and the Director's brief is written from the same wording.
import { TIERS, SHELL_NAMES } from './pricing.js';

export const BOOSTERS = [
  { key: 'juice', label: 'Juicy effects', hint: 'Particles, screen shake, floating score', text: 'Juicy feedback: particles, screen shake, floating score text, squash and stretch', on: true },
  { key: 'sound', label: 'Sound effects', hint: 'Synth beeps, pickups and jingles', text: 'Synthesised sound effects (and short music or jingles if it suits the game)', on: true },
  { key: 'highscore', label: 'High scores', hint: 'Remembers your best run', text: 'A persistent high score saved in localStorage', on: true },
  { key: 'powerups', label: 'Power-ups', hint: 'Pick-ups that change how you play', text: 'Power-ups that temporarily change how the game plays', on: false },
  { key: 'progression', label: 'Levels & bosses', hint: 'Escalating stages, a boss moment', text: 'Escalating levels or waves, with a memorable boss or climax', on: false },
  { key: 'tutorial', label: 'How-to-play', hint: 'A short guide on the title screen', text: 'A short how-to-play guide on the title screen', on: true },
  { key: 'pause', label: 'Pause menu', hint: 'Press P to pause', text: 'A pause screen on the P key (and when the window loses focus)', on: true },
  { key: 'access', label: 'Accessible', hint: 'High contrast, reduced motion', text: 'Accessibility: strong contrast and outlines, colour-blind-safe palette, respects prefers-reduced-motion', on: false },
];

export const OPTIONS = {
  genres: ['Surprise me', 'Arcade', 'Platformer', 'Racing', 'Puzzle', 'Shooter', 'Sports', 'Adventure'],
  styles: ['Surprise me', 'Retro pixel', 'Neon vector', 'Cute cartoon', 'Minimal flat', 'Hand-drawn'],
  difficulties: [
    { key: 'chill', label: 'Chill' },
    { key: 'normal', label: 'Normal' },
    { key: 'hard', label: 'Hard' },
    { key: 'adaptive', label: 'Adaptive' },
  ],
  // How long one round lasts. The demo template uses 45 s, 90 s and no clock (lives only).
  lengths: [
    { key: 'quick', label: 'Quick', hint: '45-second rounds' },
    { key: 'medium', label: 'Medium', hint: '90-second rounds' },
    { key: 'long', label: 'Endless', hint: 'no clock, lives only' },
  ],
  devices: [
    { key: 'keyboard', label: 'Keyboard', locked: true },
    { key: 'touch', label: 'Touch & mouse' },
    { key: 'gamepad', label: 'Gamepad' },
  ],
  players: [
    { key: '1', label: '1 player' },
    { key: '2', label: '2 players' },
  ],
  shells: [
    { key: 'auto', label: 'Let the Director pick', color: null },
    { key: 'grey', color: '#7b7d84' },
    { key: 'charcoal', color: '#2b2c31' },
    { key: 'white', color: '#e6e3da' },
    { key: 'red', color: '#c3262d' },
    { key: 'orange', color: '#ee7a1b' },
    { key: 'yellow', color: '#f0bf2a' },
    { key: 'green', color: '#1f8f4e' },
    { key: 'blue', color: '#2456c7' },
    { key: 'purple', color: '#6a3fa3' },
    { key: 'pink', color: '#e75a9c' },
    { key: 'gold', color: '#d9a92b' },
    { key: 'clear-purple', color: '#8a5cf0', clear: true },
    { key: 'clear-blue', color: '#3aa8ff', clear: true },
    { key: 'clear-green', color: '#38d488', clear: true },
    { key: 'clear-smoke', color: '#6a707e', clear: true },
  ],
  examples: [
    'A snail racing game where you drift around tight corners and every lap makes you faster.',
    'Ski jump off a giant hill, balance in the air and stick a perfect landing.',
    'A cosy underwater game where you collect glowing bubbles while sharks patrol the reef.',
    'A ghost who has to collect all the candy in a haunted house before sunrise.',
    'Tiny robots on a conveyor belt: catch the good batteries, dodge the sparks.',
  ],
};

export const BOOSTER_KEYS = BOOSTERS.map((b) => b.key);
export const boosterText = (key) => BOOSTERS.find((b) => b.key === key)?.text || key;

// Extras the player writes themselves, next to the suggestions above.
export const OWN_EXTRAS = { max: 5, maxLength: 40 };

/** The player's own extras: short plain lines, no duplicates, at most OWN_EXTRAS.max of them. */
export function cleanOwnExtras(list) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const text = String(raw ?? '')
      .replace(/[\u0000-\u001f\u007f<>`]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, OWN_EXTRAS.maxLength);
    const key = text.toLowerCase();
    if (text.length < 2 || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= OWN_EXTRAS.max) break;
  }
  return out;
}

/** The round length in the words the player picked it by, for example "endless (no clock, lives only)". */
export function lengthText(key) {
  const length = OPTIONS.lengths.find((l) => l.key === key);
  return length ? `${length.label.toLowerCase()} (${length.hint})` : String(key || 'medium');
}

/** The extras line of a brief: the suggestions the player added, then their own. */
export function extrasText(spec, none) {
  const lines = [...(spec.boosters || []).map(boosterText), ...(spec.ownExtras || []).map((x) => `${x} (the player's own words)`)];
  return lines.length ? lines.join('; ') : none;
}

/** A job spec from what the dashboard (or an eval brief) sent: every field checked, every default filled. */
export function cleanSpec(body, mode) {
  const str = (v, n) => String(v ?? '').trim().slice(0, n);
  const pick = (v, list, d) => (list.includes(v) ? v : d);
  const idea = str(body.idea, 1500);
  if (idea.length < 8) throw Object.assign(new Error('Describe your game in at least a sentence.'), { status: 400 });
  const tier = pick(body.tier, Object.keys(TIERS), 'standard');
  const budget = TIERS[tier].budgetUsd; // the spending cap comes from the tier, never from the player
  const shell = str(body.shell, 20);
  return {
    mode,
    title: str(body.title, 26),
    idea,
    genre: pick(body.genre, OPTIONS.genres, 'Surprise me'),
    style: pick(body.style, OPTIONS.styles, 'Surprise me'),
    players: pick(body.players, ['1', '2'], '1'),
    difficulty: pick(body.difficulty, OPTIONS.difficulties.map((d) => d.key), 'normal'),
    length: pick(body.length, OPTIONS.lengths.map((d) => d.key), 'medium'),
    devices: ['keyboard', ...(Array.isArray(body.devices) ? body.devices : []).filter((d) => d === 'touch' || d === 'gamepad')],
    boosters: (Array.isArray(body.boosters) ? body.boosters : []).filter((b) => BOOSTER_KEYS.includes(b)),
    ownExtras: cleanOwnExtras(body.ownExtras),
    shell: shell === 'auto' || SHELL_NAMES.includes(shell) || /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(shell) ? shell || 'auto' : 'auto',
    tier,
    budgetUsd: Math.round(budget * 100) / 100,
    draftId: /^[a-z0-9-]{6,40}$/.test(String(body.draftId || '')) ? String(body.draftId) : '',
  };
}
