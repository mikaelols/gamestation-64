import { defineConfig, normalizePath } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { forgePlugin } from './server/forge/plugin.js';
import { hold } from './server/forge/install.js';

const GAMES_DIR = path.resolve('public/games');
const BG_DIR = path.resolve('public/bg');
const LABEL_FILES = ['label.webp', 'label.png', 'label.jpg', 'label.jpeg'];
const MASK_FILES = ['label-mask.webp', 'label-mask.png', 'label-mask.jpg', 'label-mask.jpeg'];
const ROOM_FILES = ['room.webp', 'room.avif', 'room.jpg', 'room.jpeg', 'room.png'];

/** The background photo, if one has been dropped into public/bg/. */
function findRoomImage() {
  const file = ROOM_FILES.find((f) => fs.existsSync(path.join(BG_DIR, f)));
  return file ? `/bg/${file}` : '';
}

/**
 * Scans public/games/<slug>/game.json and exposes the result as the
 * `virtual:games` module. Adding a game = adding a folder.
 * Folders starting with "_" or "." are ignored.
 */
/**
 * The empty cartridge that opens the Cartridge Forge. Only on the local dev server, because the
 * forge needs the API key and the games folder; the deployed shelf never shows it.
 */
const BLANK_GAME = {
  slug: 'new-cartridge',
  title: 'Empty Cartridge',
  tagline: 'Describe a game. Claude builds it. It lands on the shelf.',
  description: 'A blank cartridge, waiting for an idea. Press start to open the Cartridge Forge: tell it what game you want, pick the extras, and an Opus game director and a Sonnet engineer will make it.',
  genre: 'Create',
  players: '',
  year: '',
  controls: '',
  shell: 'clear-smoke',
  colors: ['#7a3cff', '#00e5ff'],
  labelStyle: 'blank',
  badge: '',
  launch: 'embed',
  order: 99999,
  status: 'blank',
  label: '',
  labelMask: '',
  achievements: [],
  url: '',
};

function scanGames(withBlank = false) {
  if (!fs.existsSync(GAMES_DIR)) return withBlank ? [BLANK_GAME] : [];
  const games = [];
  for (const entry of fs.readdirSync(GAMES_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || /^[._]/.test(entry.name)) continue;
    const slug = entry.name;
    const dir = path.join(GAMES_DIR, slug);
    const jsonPath = path.join(dir, 'game.json');
    let meta = {};
    if (fs.existsSync(jsonPath)) {
      try {
        meta = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      } catch (err) {
        console.warn(`\n[games] ${slug}/game.json is not valid JSON, skipping: ${err.message}`);
        continue;
      }
    }
    const label = LABEL_FILES.find((f) => fs.existsSync(path.join(dir, f)));
    const mask = MASK_FILES.find((f) => fs.existsSync(path.join(dir, f)));
    const hasIndex =fs.existsSync(path.join(dir, 'index.html'));
    const external = typeof meta.url === 'string' && meta.url.length > 0;
    let status = meta.status || 'playable';
    if (status === 'playable' && !hasIndex && !external) status = 'coming-soon';

    games.push({
      slug,
      title: meta.title || slug.replace(/[-_]+/g, ' '),
      tagline: meta.tagline || '',
      description: meta.description || '',
      genre: meta.genre || '',
      players: meta.players != null ? String(meta.players) : '',
      year: meta.year != null ? String(meta.year) : '',
      controls: meta.controls || '',
      shell: meta.shell || 'grey',
      colors: Array.isArray(meta.colors) ? meta.colors.slice(0, 2) : [],
      labelStyle: meta.labelStyle || 'auto',
      style: typeof meta.style === 'string' ? meta.style : '', // the look, for the forge's "games in this look"
      badge: meta.badge || '',
      launch: meta.launch === 'navigate' ? 'navigate' : 'embed',
      order: Number.isFinite(meta.order) ? meta.order : 1000,
      status,
      label: label ? `/games/${slug}/${label}` : '',
      achievements: Array.isArray(meta.achievements)
        ? meta.achievements
            .filter((x) => x && typeof x.id === 'string' && x.id)
            .map((x) => ({
              id: x.id,
              title: String(x.title || x.id),
              text: String(x.description || x.text || ''),
              tier: ['bronze', 'silver', 'gold'].includes(x.tier) ? x.tier : 'bronze',
              secret: x.secret === true,
              goal: Number.isFinite(x.goal) && x.goal > 0 ? Math.round(x.goal) : 0,
            }))
        : [],
      labelMask: mask ? `/games/${slug}/${mask}` : '', // white = shiny
      url: external ? meta.url : `/games/${slug}/index.html`,
    });
  }
  if (withBlank) games.push(BLANK_GAME);
  games.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  return games;
}

/** Serve public/games/<slug>/ as its index.html in dev and preview. */
function gameIndexMiddleware(rootDir) {
  return (req, res, next) => {
    const url = (req.url || '').split('?')[0];
    if (!url.startsWith('/games/')) return next();
    let rel;
    try {
      rel = decodeURIComponent(url);
    } catch {
      return next();
    }
    const abs = path.join(rootDir, rel);
    if (!abs.startsWith(rootDir)) return next();
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
      if (!url.endsWith('/')) {
        res.statusCode = 308;
        res.setHeader('Location', url + '/');
        return res.end();
      }
      if (fs.existsSync(path.join(abs, 'index.html'))) {
        req.url = url + 'index.html';
      }
    }
    next();
  };
}

function gamesPlugin() {
  const virtualId = 'virtual:games';
  const resolvedId = '\0' + virtualId;
  let outDir = path.resolve('dist');
  let serving = false;
  return {
    name: 'gamestation-games',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
      serving = config.command === 'serve';
    },
    // Start fetching the room photo and the fonts of the first screen with the page, in parallel
    // with the JavaScript, instead of discovering them only after the script has run.
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const tags = [];
        const href = findRoomImage();
        if (href) {
          tags.push({ tag: 'link', attrs: { rel: 'preload', as: 'image', href, fetchpriority: 'high' }, injectTo: 'head-prepend' });
        }
        // Fonts have hashed file names, so they can only be listed in a build.
        const bundle = ctx.bundle || {};
        const wanted = [/titan-one-latin-400-normal/, /lilita-one-latin-400-normal/, /silkscreen-latin-700-normal/, /rubik-latin-500-normal/];
        for (const re of wanted) {
          const file = Object.keys(bundle).find((name) => re.test(name) && name.endsWith('.woff2'));
          if (file) {
            tags.push({
              tag: 'link',
              attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${file}`, crossorigin: '' },
              injectTo: 'head',
            });
          }
        }
        return tags;
      },
    },
    resolveId(id) {
      if (id === virtualId) return resolvedId;
    },
    load(id) {
      if (id === resolvedId) {
        const games = scanGames(serving);
        return [
          `export default ${JSON.stringify(games, null, 2)};`,
          `export const roomImage = ${JSON.stringify(findRoomImage())};`,
        ].join('\n');
      }
    },
    configureServer(server) {
      server.middlewares.use(gameIndexMiddleware(path.resolve('public')));
      const dir = normalizePath(GAMES_DIR);
      const bgDir = normalizePath(BG_DIR);
      const refresh = (file) => {
        const f = normalizePath(file);
        if (f.startsWith(dir)) {
          // Only library metadata needs a manifest refresh, not game internals.
          const rel = f.slice(dir.length + 1).split('/');
          if (rel.length > 2) return;
        } else if (!f.startsWith(bgDir)) {
          return;
        }
        const mod = server.moduleGraph.getModuleById(resolvedId);
        if (mod) server.moduleGraph.invalidateModule(mod);
        // The forge installs a finished game quietly: its dashboard is on screen and reloads the
        // page itself when the player inserts the new cartridge.
        if (Date.now() < hold.until) return;
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.add([GAMES_DIR, BG_DIR]);
      server.watcher.on('add', refresh);
      server.watcher.on('change', refresh);
      server.watcher.on('unlink', refresh);
      server.watcher.on('addDir', refresh);
      server.watcher.on('unlinkDir', refresh);
    },
    configurePreviewServer(server) {
      server.middlewares.use(gameIndexMiddleware(outDir));
    },
  };
}

export default defineConfig({
  plugins: [gamesPlugin(), forgePlugin()],
  // The forge stages games in .forge/ while they are being built. Never reload the shelf for that.
  server: { watch: { ignored: ['**/.forge/**'] } },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // three.js is most of the script and rarely changes. In its own file, a returning visitor
        // keeps it cached when only the shelf code changes, and both files download in parallel.
        manualChunks(id) {
          if (id.includes('node_modules/three/')) return 'three';
        },
      },
    },
  },
});
