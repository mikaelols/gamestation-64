// Keyword-driven themes, used by demo mode and by the simulated pitch and artwork
// (anything that has to look plausible without calling an AI).

export const THEMES = [
  { re: /space|star|rocket|galax|alien|planet|moon|cosmic|astro/i, glyph: '🚀', good: '⭐', bad: '☄️', power: '🛡️', bg: ['#0b1040', '#24095a'], acc: ['#ffd23f', '#ff5ad1'], genre: 'Space arcade' },
  { re: /ocean|fish|sea|shark|dive|water|whale|submarine/i, glyph: '🐠', good: '🫧', bad: '🦈', power: '🛡️', bg: ['#04304f', '#0a6f8f'], acc: ['#aef6ff', '#ff9f43'], genre: 'Ocean arcade' },
  { re: /ghost|monster|spook|halloween|haunt|vampire|zombie/i, glyph: '👻', good: '🍬', bad: '🕷️', power: '🛡️', bg: ['#1a0b2e', '#3b1055'], acc: ['#ff9f1c', '#b6ff3b'], genre: 'Spooky arcade' },
  { re: /snow|ski|winter|ice|penguin|arctic/i, glyph: '🐧', good: '❄️', bad: '🪨', power: '🛡️', bg: ['#0e2a47', '#4f86b6'], acc: ['#ffffff', '#ff5d73'], genre: 'Winter arcade' },
  { re: /robot|cyber|neon|machine|circuit|android/i, glyph: '🤖', good: '🔋', bad: '⚡', power: '🛡️', bg: ['#09131f', '#13314f'], acc: ['#00e5ff', '#ff3d7f'], genre: 'Cyber arcade' },
  { re: /pizza|burger|food|candy|cake|chef|cook|sweet/i, glyph: '🧑‍🍳', good: '🍕', bad: '🌶️', power: '🛡️', bg: ['#3a1c0b', '#7a3b12'], acc: ['#ffd23f', '#ff4d4d'], genre: 'Kitchen arcade' },
  { re: /snail|race|racing|car|speed|turbo|drive/i, glyph: '🐌', good: '🥬', bad: '🧂', power: '🛡️', bg: ['#0d3b2e', '#1d6b43'], acc: ['#b6ff3b', '#ff7a3d'], genre: 'Racing arcade' },
  { re: /cat|dog|pet|animal|bird|bunny|forest|jungle/i, glyph: '🐱', good: '🐟', bad: '🐕', power: '🛡️', bg: ['#1e3a2b', '#4b7a3d'], acc: ['#ffe14d', '#ff6b9d'], genre: 'Critter arcade' },
];
export const DEFAULT_THEME = { glyph: '🛸', good: '💎', bad: '🔥', power: '🛡️', bg: ['#14103a', '#2a0f4a'], acc: ['#00e5ff', '#ff5ad1'], genre: 'Arcade' };

const NAMES = {
  'Space arcade': ['Star Scramble', 'Comet Chaser', 'Nebula Rush'],
  'Ocean arcade': ['Bubble Reef', 'Deep Drift', 'Shark Splash'],
  'Spooky arcade': ['Boo Bounty', 'Candy Crypt', 'Haunted Hoard'],
  'Winter arcade': ['Frost Frenzy', 'Snow Scramble', 'Penguin Panic'],
  'Cyber arcade': ['Volt Rush', 'Circuit Dash', 'Battery Blitz'],
  'Kitchen arcade': ['Pizza Panic', 'Chef Chaos', 'Sizzle Rush'],
  'Racing arcade': ['Slime Lap', 'Turbo Trail', 'Shell Shuffle'],
  'Critter arcade': ['Whisker Dash', 'Paw Patrol Panic', 'Fish Frenzy'],
  Arcade: ['Gem Rush', 'Ember Dash', 'Orb Scramble'],
};

export const hash = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

export function themeFor(spec) {
  return THEMES.find((t) => t.re.test(`${spec.idea} ${spec.title || ''}`)) || DEFAULT_THEME;
}

export function deriveTitle(spec, theme) {
  if (spec.title) return spec.title;
  const pool = NAMES[theme.genre] || NAMES.Arcade;
  return pool[hash(spec.idea) % pool.length];
}
