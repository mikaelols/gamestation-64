import { defineConfig, normalizePath } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const GAMES_DIR = path.resolve('public/games');
const BG_DIR = path.resolve('public/bg');
const LABEL_FILES = ['label.webp', 'label.png', 'label.jpg', 'label.jpeg'];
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
function scanGames() {
  if (!fs.existsSync(GAMES_DIR)) return [];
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
    const hasIndex = fs.existsSync(path.join(dir, 'index.html'));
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
      badge: meta.badge || '',
      launch: meta.launch === 'navigate' ? 'navigate' : 'embed',
      order: Number.isFinite(meta.order) ? meta.order : 1000,
      status,
      label: label ? `/games/${slug}/${label}` : '',
      url: external ? meta.url : `/games/${slug}/index.html`,
    });
  }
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
  return {
    name: 'gamestation-games',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    // Start fetching the room photo with the page, in parallel with the JavaScript.
    transformIndexHtml() {
      const href = findRoomImage();
      if (!href) return [];
      return [{ tag: 'link', attrs: { rel: 'preload', as: 'image', href, fetchpriority: 'high' }, injectTo: 'head-prepend' }];
    },
    resolveId(id) {
      if (id === virtualId) return resolvedId;
    },
    load(id) {
      if (id === resolvedId) {
        const games = scanGames();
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
  plugins: [gamesPlugin()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
  },
});
