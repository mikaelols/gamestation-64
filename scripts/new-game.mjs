// Scaffolds a new cartridge:  npm run new-game "My Game"
import fs from 'node:fs';
import path from 'node:path';

const title = process.argv.slice(2).join(' ').trim();
if (!title) {
  console.error('Usage: npm run new-game "My Game Title"');
  process.exit(1);
}

const slug = title
  .normalize('NFKD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

if (!slug) {
  console.error('That title has no letters or numbers to build a folder name from.');
  process.exit(1);
}

const dir = path.resolve('public/games', slug);
if (fs.existsSync(dir)) {
  console.error(`public/games/${slug} already exists.`);
  process.exit(1);
}

fs.mkdirSync(dir, { recursive: true });

const meta = {
  title,
  tagline: '',
  description: '',
  genre: '',
  players: '1',
  year: new Date().getFullYear(),
  controls: '',
  shell: 'grey',
  status: 'coming-soon',
};
fs.writeFileSync(path.join(dir, 'game.json'), JSON.stringify(meta, null, 2) + '\n');

console.log(`
Created public/games/${slug}/

Next:
  1. Copy your game build into that folder (it must contain index.html).
  2. Edit game.json, and remove the "status" line when the game is ready.
  3. Optional: add label.png (1024 x 522) for your own cartridge art.
  4. git push, and Vercel redeploys.

Link to this cartridge: /#/${slug}
`);
