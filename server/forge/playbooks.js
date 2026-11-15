// Playbooks: one page of craft per topic, in the Agent Skills format (a folder with a SKILL.md that
// starts with a name and a description), so the same files also load as skills in Claude Code, the
// Agent SDK or Managed Agents. The orchestrator picks the few a game needs and hands each agent
// only those.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLAYBOOKS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'playbooks');

/** The sections every playbook has, in this order. */
export const SECTIONS = ['Decisions to make', 'Must have', 'Asset rules', 'Numbers', 'Common failures', 'QA checks'];
export const MAX_WORDS = 900;

const GENRE = { Arcade: 'arcade', Platformer: 'platformer', Racing: 'racing', Puzzle: 'puzzle', Shooter: 'shooter', Sports: 'sports', Adventure: 'adventure' };
/** The playbook of a template's perspective. */
const PERSPECTIVE = { 'single-screen': 'single-screen', 'top-down': 'top-down', 'side-scroller': 'side-scroller', isometric: 'isometric-2to1', 'grid-puzzle': 'grid-puzzle' };

const cache = new Map();

export function listPlaybooks() {
  if (!fs.existsSync(PLAYBOOKS_DIR)) return [];
  return fs.readdirSync(PLAYBOOKS_DIR).filter((n) => fs.existsSync(path.join(PLAYBOOKS_DIR, n, 'SKILL.md'))).sort();
}

/** One playbook: { name, description, body, words }, or null when it does not exist (yet). */
export function loadPlaybook(name) {
  if (cache.has(name)) return cache.get(name);
  const file = path.join(PLAYBOOKS_DIR, name, 'SKILL.md');
  let book = null;
  if (fs.existsSync(file)) {
    const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    const front = {};
    for (const line of (m ? m[1] : '').split('\n')) {
      const kv = line.match(/^([a-z-]+):\s*(.*)$/);
      if (kv) front[kv[1]] = kv[2].replace(/^"(.*)"$/, '$1');
    }
    const body = (m ? m[2] : text).trim();
    book = { name: front.name || name, description: front.description || '', body, words: body.split(/\s+/).filter(Boolean).length };
  }
  cache.set(name, book);
  return book;
}

/** One section of a playbook, without its heading. */
export function sectionOf(book, title) {
  if (!book) return '';
  const m = book.body.match(new RegExp(`^## ${title}\\s*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm'));
  return m ? m[1].trim() : '';
}

export const perspectivePlaybook = (template) => PERSPECTIVE[template] || '';
/**
 * The playbook of a genre. An action genre that has no playbook of its own yet borrows `arcade`;
 * a puzzle or an adventure does not (arcade's clocks and lives would mislead). '' when there is none.
 */
export function genrePlaybook(genre) {
  const name = GENRE[genre];
  if (!name) return '';
  if (loadPlaybook(name)) return name;
  return ['platformer', 'shooter', 'racing', 'sports'].includes(name) ? 'arcade' : '';
}

/**
 * The playbooks an agent gets for one game, most important first, at most `max` (four to six).
 * Playbooks that are not written yet are skipped.
 */
export function pickPlaybooks({ role, template, spec, max }) {
  const devices = spec.devices || [];
  const wantsControls = devices.includes('touch') || devices.includes('gamepad') || spec.players === '2';
  const wantsFeel = (spec.boosters || []).includes('juice') || spec.tier !== 'sketch';
  let names;
  if (role === 'director') {
    // with no genre chosen the Director decides it, so it gets no genre playbook
    names = [genrePlaybook(spec.genre), 'screens-and-hud', wantsFeel ? 'game-feel' : ''];
  } else {
    // with no genre chosen the engineer gets `arcade`, unless the Director picked the puzzle template
    const genre = GENRE[spec.genre] ? genrePlaybook(spec.genre) : template === 'grid-puzzle' ? '' : 'arcade';
    names = ['gs64-kit', 'phaser', perspectivePlaybook(template), 'screens-and-hud', wantsControls ? 'controls-and-touch' : '', genre, wantsFeel ? 'game-feel' : '', wantsControls ? '' : 'controls-and-touch'];
  }
  const limit = max || (role === 'director' ? 3 : spec.tier === 'sketch' ? 5 : 6);
  const out = [];
  for (const n of names) {
    if (!n || out.includes(n) || !loadPlaybook(n)) continue;
    out.push(n);
    if (out.length >= limit) break;
  }
  return out;
}

/** The text of several playbooks, ready to append to a system prompt. */
export function playbookText(names) {
  return names
    .map(loadPlaybook)
    .filter(Boolean)
    .map((b) => `<playbook name="${b.name}">\n${b.body}\n</playbook>`)
    .join('\n\n');
}
