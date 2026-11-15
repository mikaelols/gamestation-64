// What the forge tells its agents about one game: the pitch writer's brief, the Game Director's
// brief, the design document the Director's answer becomes, and the Lead Engineer's brief.
// The agents' standing instructions are in agents/*.js; the craft they follow is in playbooks/.
import fs from 'node:fs';
import path from 'node:path';
import { TIERS } from './pricing.js';
import { extrasText, lengthText } from './options.js';
import { listTemplates } from './engine.js';
import { loadPlaybook, sectionOf, perspectivePlaybook } from './playbooks.js';

export const PITCH_SYSTEM = `You are the head of design and marketing at a 1990s console company, and the pitch writer of the Gamestation 64 cartridge forge. A player has described a game they want. Before anything is built, you write the cartridge pitch they will see and approve: a title, a tagline, an extended description, the feature list, and a prompt for the cartridge label artwork.

Reply with ONE JSON object and nothing else, with exactly these keys:
- "title": 1 to 3 words, at most 26 characters, memorable. Use the player's title when they gave one.
- "tagline": at most 70 characters, a fun one-liner.
- "long": the extended description, two short paragraphs (80 to 150 words in total). Paragraph one: what you do and why it is fun. Paragraph two: how it plays and how it escalates. Plain sentences, no markdown, no hype words like "revolutionary". Describe only what a small canvas game in the browser can deliver.
- "features": 4 to 6 short bullet strings, each at most 70 characters. They must reflect the player's chosen options (difficulty, round length, extras).
- "controls": at most 90 characters.
- "genre": one or two words.
- "colors": two vivid hex colours that fit the game, for example ["#ff5ad1", "#ffd23f"].
- "art": an image-generation prompt for the label artwork: one striking scene in the visual style the player chose, with the hero, the setting, the mood, the colour palette and the lighting. 40 to 90 words. Never ask for any text, letters, logos or numbers in the picture.

Honour every option the player picked. Be concrete, not generic.`;

export function pitchBrief(spec) {
  return [
    `# The player's idea\n${spec.idea}`,
    '',
    '# Options',
    `- Title: ${spec.title ? `"${spec.title}" (use it exactly)` : 'not chosen, you pick one'}`,
    `- Genre: ${spec.genre || 'Surprise me'}`,
    `- Visual style: ${spec.style || 'Surprise me'}`,
    `- Players: ${spec.players === '2' ? '1 or 2 on the same keyboard' : '1'}`,
    `- Difficulty: ${spec.difficulty}`,
    `- Round length: ${lengthText(spec.length)}`,
    `- Controls: ${(spec.devices || ['keyboard']).join(', ')}`,
    `- Extras: ${extrasText(spec, 'none in particular')}`,
  ].join('\n');
}

function optionLines(spec) {
  const pitch = spec.pitch;
  return [
    `- Title: ${pitch ? `"${pitch.title}" (use it exactly)` : spec.title ? `"${spec.title}" (use it)` : 'not chosen, you pick one'}`,
    `- Genre: ${spec.genre || 'Surprise me'}`,
    `- Visual style: ${spec.style || 'Surprise me'}`,
    `- Players: ${spec.players === '2' ? '1 or 2 on the same keyboard (local co-op or versus)' : '1'}`,
    `- Difficulty: ${spec.difficulty}`,
    `- Round length: ${lengthText(spec.length)}`,
    `- Controls to support: ${(spec.devices || ['keyboard']).join(', ')}`,
    `- Extras to include: ${extrasText(spec, 'none in particular, use your judgement')}`,
  ];
}

/** The templates a game can start from, with the decisions each perspective asks for. */
export function templateCatalogue() {
  return listTemplates()
    .map((t) => {
      const decide = sectionOf(loadPlaybook(perspectivePlaybook(t.name)), 'Decisions to make');
      return [`## ${t.name}`, t.summary, `Suits: ${t.suits}`, `Movement: ${t.movement}`, decide ? `Decide for this view:\n${decide}` : ''].filter(Boolean).join('\n');
    })
    .join('\n\n');
}

/** The Game Director's first message: the pitch or the idea, the options, the templates and the tier's scope. */
export function briefFromSpec(spec, { engineerTurns } = {}) {
  const tier = TIERS[spec.tier] || TIERS.standard;
  const pitch = spec.pitch;
  const lines = [
    pitch
      ? `# The approved cartridge pitch\nThe player has already seen and approved this pitch, and the cartridge artwork is printed. Design exactly this game, with exactly this title.\nTitle: ${pitch.title}\nTagline: ${pitch.tagline}\n\n${pitch.long}\n\nFeatures:\n${(pitch.features || []).map((f) => `- ${f}`).join('\n')}\n\n# The player's original idea\n${spec.idea}`
      : `# The player's idea\n${spec.idea}`,
    '',
    '# Options the player chose',
    ...optionLines(spec),
    `- Cartridge colour: ${spec.shell && spec.shell !== 'auto' ? spec.shell : 'you choose'}`,
    '',
    '# Templates',
    templateCatalogue(),
    '',
    '# Production limits',
    `- Quality tier: ${tier.label}.`,
    `- Scope: ${tier.scope.mechanics}; ${tier.scope.content}; ${tier.scope.extras}.`,
    `- Change rounds after the first hand-over: ${tier.fixRounds}.`,
    `- The engineer has about ${engineerTurns || 80} turns to build it: design a game that fits.`,
    `- Budget: the whole build stays inside $${spec.budgetUsd.toFixed(2)}. A design of 450 to 1,000 words keeps costs down.`,
  ];
  return lines.join('\n');
}

/** design.md: the Director's answer, as the document the engineer and the tests work from. */
export function designDocument({ title, template, movement, design, acceptance, cuts, tier }) {
  const body = String(design || '').trim();
  return [
    /^#\s/.test(body) ? body : `# ${title}\n\n${body}`,
    '',
    '## Decisions',
    `- Template: ${template}`,
    `- Movement: ${movement || 'as in the template'}`,
    `- Quality tier: ${tier}`,
    '',
    '## Acceptance criteria',
    ...acceptance.map((a, i) => `${i + 1}. ${a}`),
    ...(cuts.length ? ['', '## Cut list', ...cuts.map((c) => `- ${c}`)] : []),
    '',
  ].join('\n');
}

/** The Lead Engineer's first message: the job, the design and the template's own files. */
export function engineerBrief({ spec, template, design, gameDir, turns }) {
  const tier = TIERS[spec.tier] || TIERS.standard;
  const files = [];
  const add = (rel) => {
    const abs = path.join(gameDir, rel);
    if (fs.existsSync(abs)) files.push(`## game/${rel}\n\`\`\`${rel.endsWith('.json') ? 'json' : 'js'}\n${fs.readFileSync(abs, 'utf8').trim()}\n\`\`\``);
  };
  add('main.js');
  const scenes = path.join(gameDir, 'scenes');
  if (fs.existsSync(scenes)) for (const f of fs.readdirSync(scenes).sort()) add(`scenes/${f}`);
  for (const f of fs.readdirSync(gameDir).sort()) if (/\.js$/.test(f) && f !== 'main.js' && f !== 'bot.js') add(f);
  add('tuning.json');
  add('assets/manifest.json');
  add('bot.js');
  return [
    '# The job',
    `Build the game described in design.md. It is ${spec.pitch ? `"${spec.pitch.title}"` : 'a new game'}, quality tier ${tier.label} (${tier.scope.mechanics}; ${tier.scope.content}).`,
    `You start from the "${template.name}" template (${template.title}), which is already in game/ and runs. You have about ${turns} turns.`,
    '',
    '# What the player chose',
    ...optionLines(spec),
    '',
    '# design.md',
    design.trim(),
    '',
    `# The template you start from: ${template.title}`,
    template.summary,
    '',
    files.join('\n\n'),
    '',
    'Start with plan.md, then reshape the template step by step, test-playing as you go.',
  ].join('\n');
}
