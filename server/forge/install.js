// Moves a finished game from the staging folder onto the shelf: public/games/<slug>/.
import fs from 'node:fs';
import path from 'node:path';
import { SHELL_NAMES } from './pricing.js';
import { gameShell } from './shell.js';

export const hold = { until: 0 }; // while set, the shelf's file watcher skips its automatic page reload

export function slugify(title) {
  return (
    String(title)
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'new-game'
  );
}

/** The next free slug: "my-game", then "my-game-2", ... */
export function freeSlug(gamesDir, title) {
  const base = slugify(title);
  let slug = base;
  for (let i = 2; fs.existsSync(path.join(gamesDir, slug)) || slug === 'new-cartridge'; i++) slug = `${base}-${i}`;
  return slug;
}

function nextOrder(gamesDir) {
  let max = 0;
  for (const e of fs.readdirSync(gamesDir, { withFileTypes: true })) {
    if (!e.isDirectory() || /^[._]/.test(e.name)) continue;
    try {
      const o = JSON.parse(fs.readFileSync(path.join(gamesDir, e.name, 'game.json'), 'utf8')).order;
      if (Number.isFinite(o) && o < 9000) max = Math.max(max, o);
    } catch {
      /* ignore */
    }
  }
  return max + 1;
}

export function installGame(job, meta, root) {
  const gamesDir = path.join(root, 'public', 'games');
  fs.mkdirSync(gamesDir, { recursive: true });
  const slug = freeSlug(gamesDir, meta.title);
  const dest = path.join(gamesDir, slug);

  const shell = meta.shell && (SHELL_NAMES.includes(meta.shell) || /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(meta.shell)) ? meta.shell : 'grey';
  const json = {
    title: meta.title,
    tagline: meta.tagline,
    description: meta.description,
    genre: meta.genre,
    players: meta.players,
    year: new Date().getFullYear(),
    controls: meta.controls,
    shell,
    ...(meta.colors?.length === 2 ? { colors: meta.colors } : {}),
    badge: meta.badge || 'AI',
    order: nextOrder(gamesDir),
    forge: {
      createdAt: new Date().toISOString(),
      mode: job.spec.mode,
      tier: job.spec.tier,
      costUsd: Number(job.cost.toFixed(4)),
      idea: job.spec.idea,
    },
  };

  // The label artwork the player approved in the preview becomes this cartridge's label.
  const art = job.spec.draftId ? ['label.webp', 'label.png', 'label.jpg'].find((f) => fs.existsSync(path.join(root, '.forge', 'drafts', job.spec.draftId, f))) : null;
  if (art) json.labelStyle = 'art';
  if (job.spec.pitch?.long) json.forge.pitch = job.spec.pitch.long;

  // Refresh the page shell with the final title, then copy everything in one go.
  fs.writeFileSync(path.join(job.gameDir, 'index.html'), gameShell(meta.title));
  hold.until = Date.now() + 4000;
  fs.cpSync(job.gameDir, dest, { recursive: true });
  if (art) fs.copyFileSync(path.join(root, '.forge', 'drafts', job.spec.draftId, art), path.join(dest, art));
  fs.writeFileSync(path.join(dest, 'game.json'), JSON.stringify(json, null, 2) + '\n');
  return { slug, title: meta.title, tagline: meta.tagline, controls: meta.controls, genre: meta.genre };
}
