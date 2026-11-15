// Vite dev-server plugin: the Cartridge Forge backend.
//
//   GET  /api/forge/config              models, tiers, form options, live or demo mode
//   GET  /api/forge/jobs                recent jobs
//   POST /api/forge/drafts              write the cartridge pitch for a spec -> { id, pitch, cost }
//   POST /api/forge/drafts/:id/artwork  ask OpenAI for the label picture (or report that it is simulated)
//   POST /api/forge/drafts/:id/label    the browser's finished (cropped) label image
//   POST /api/forge/ledger/reset        zero the simulated spend
//   GET  /api/forge/wallet              coin balance, free previews left, recent transactions
//   POST /api/forge/wallet/buy          buy a coin pack (simulated checkout) { pack }
//   POST /api/forge/account             rename the local profile, pick an avatar { name, avatar }
//   GET  /api/forge/slots               the slot machine: odds, paytable, welcome spins, limits
//   POST /api/forge/slots/spin          one spin { bet }; the dice are rolled here, never in the browser
//   POST /api/forge/slots/pause         the player closes the machine for themselves { hours }
//   POST /api/forge/jobs                start a game (JSON spec, optional draftId) -> { id }
//   GET  /api/forge/jobs/:id            snapshot
//   GET  /api/forge/jobs/:id/events     live progress (Server-Sent Events, resumable)
//   POST /api/forge/jobs/:id/cancel
//   POST /api/forge/jobs/:id/playtest   the browser's playtest report
//   GET  /__forge/:id/*                 the staged game, for the browser playtest
//   GET  /__forge/draft/:id/:file       a draft's artwork
//
// Local only: it runs inside `npm run dev`, holds your API key on the server side and writes
// finished games into public/games/. It is never part of the production build.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { loadEnv } from 'vite';
import { Job } from './job.js';
import { MODELS, PRICES, TIERS, SHELL_NAMES, ART } from './pricing.js';
import { OPTIONS, BOOSTERS, BOOSTER_KEYS, OWN_EXTRAS, cleanOwnExtras } from './options.js';
import { installGame } from './install.js';
import { runLive } from './live.js';
import { runDemo } from './demo.js';
import { makePitch, makeArtwork, storeLabel, draftDir } from './draft.js';
import { readLedger, recordSpend, resetSimulated } from './ledger.js';
import { Wallet } from './wallet.js';
import * as slots from './slots.js';
import { PLAN } from './plan.js';
import { themeFor } from './theme.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('Request too large'), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(Object.assign(new Error('Body is not valid JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function cleanSpec(body, mode) {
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

export function forgePlugin() {
  let root = process.cwd();
  let env = {};
  const jobs = new Map();
  const drafts = new Map();
  let wallet = null;
  const artEnv = () => ({ key: !!env.OPENAI_API_KEY, model: env.OPENAI_IMAGE_MODEL || ART.model });

  const hasKey = () => !!(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN);
  const mode = () => (env.FORGE_MODE === 'demo' ? 'demo' : env.FORGE_MODE === 'live' ? 'live' : hasKey() ? 'live' : 'demo');
  const running = () => [...jobs.values()].find((j) => j.state === 'running' || j.state === 'queued');

  async function execute(job) {
    job.state = 'running';
    job.emit('status', { state: 'running' });
    try {
      const meta = await (job.spec.mode === 'live' ? runLive(job, { env }) : runDemo(job, { env }));
      const installed = installGame(job, meta, root);
      wallet.capture(job.id);
      job.result = { ...installed, cost: job.cost, mode: job.spec.mode, coins: job.coins, balance: wallet.balance() };
      job.state = 'done';
      job.emit('phase', { phase: 'done' });
      job.emit('done', job.result);
    } catch (err) {
      wallet.release(job.id); // a build that did not finish costs the player nothing
      if (job.abort.signal.aborted) {
        job.state = 'cancelled';
        job.emit('cancelled', { refunded: job.coins, balance: wallet.balance() });
      } else {
        job.state = 'error';
        job.error = String(err?.message || err);
        job.emit('error', { message: job.error, refunded: job.coins, balance: wallet.balance() });
        console.error(`[forge] job ${job.id} failed:`, err);
      }
    } finally {
      recordSpend(root, job.cost, { simulated: job.spec.mode !== 'live', game: job.state === 'done' });
      job.save();
    }
  }

  async function handle(req, res, next) {
    const url = new URL(req.url || '/', 'http://localhost');
    const p = url.pathname;

    // a draft's artwork
    if (p.startsWith('/__forge/draft/')) {
      const [, , , id, file] = p.split('/');
      if (!/^[a-z0-9-]+$/.test(id || '') || !['raw.png', 'label.webp', 'label.png', 'label.jpg'].includes(file)) return next();
      const abs = path.join(draftDir(root, id), file);
      if (!fs.existsSync(abs)) {
        res.statusCode = 404;
        return res.end('Not found');
      }
      res.setHeader('Content-Type', MIME[path.extname(abs)] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      return fs.createReadStream(abs).pipe(res);
    }

    // staged game files, for the playtest frame
    if (p.startsWith('/__forge/')) {
      const [, , id, ...rest] = p.split('/');
      if (!/^[a-z0-9-]+$/.test(id || '')) return next();
      const base = path.join(root, '.forge', 'jobs', id, 'game');
      const rel = decodeURIComponent(rest.join('/')) || 'index.html';
      const abs = path.join(base, rel);
      if (!abs.startsWith(base + path.sep) || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
        res.statusCode = 404;
        return res.end('Not found');
      }
      res.setHeader('Content-Type', MIME[path.extname(abs)] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      return fs.createReadStream(abs).pipe(res);
    }

    if (!p.startsWith('/api/forge')) return next();
    const parts = p.split('/').filter(Boolean).slice(2); // after api/forge
    try {
      if (parts[0] === 'config' && req.method === 'GET') {
        return send(res, 200, {
          mode: mode(),
          models: MODELS,
          prices: PRICES,
          tiers: TIERS,
          boosters: BOOSTERS,
          ownExtras: OWN_EXTRAS,
          options: OPTIONS,
          running: running()?.id || null,
          art: { ...artEnv(), usd: ART.usd, typical: ART.typical },
          credits: readLedger(root, env),
          plan: { coinName: PLAN.coinName, tiers: PLAN.tiers, actions: PLAN.actions, free: PLAN.free, packs: PLAN.packs, passes: PLAN.passes },
          wallet: wallet.snapshot(),
        });
      }

      if (parts[0] === 'wallet' && parts.length === 1 && req.method === 'GET') return send(res, 200, wallet.snapshot());

      if (parts[0] === 'account' && req.method === 'POST') {
        const body = await readBody(req);
        wallet.setProfile(body.name, body.avatar);
        return send(res, 200, wallet.snapshot());
      }

      if (parts[0] === 'slots' && parts.length === 1 && req.method === 'GET') return send(res, 200, slots.status(wallet));

      if (parts[0] === 'slots' && parts[1] === 'spin' && req.method === 'POST') {
        const body = await readBody(req);
        const result = slots.spin(wallet, { bet: body.bet });
        return send(res, 200, { ...result, wallet: wallet.snapshot(), slots: slots.status(wallet) });
      }

      if (parts[0] === 'slots' && parts[1] === 'pause' && req.method === 'POST') {
        const body = await readBody(req);
        slots.pause(wallet, body.hours);
        return send(res, 200, { slots: slots.status(wallet) });
      }

      if (parts[0] === 'wallet' && parts[1] === 'buy' && req.method === 'POST') {
        const body = await readBody(req);
        const pack = wallet.buyPack(body.pack);
        return send(res, 200, { pack, ...wallet.snapshot() });
      }

      if (parts[0] === 'ledger' && parts[1] === 'reset' && req.method === 'POST') {
        resetSimulated(root);
        return send(res, 200, readLedger(root, env));
      }

      // ----- drafts: the pitch and the artwork, before any build money is spent -----
      if (parts[0] === 'drafts' && parts.length === 1 && req.method === 'POST') {
        const m = mode();
        const spec = cleanSpec(await readBody(req), m);
        if (m === 'live' && !hasKey()) return send(res, 400, { error: 'No ANTHROPIC_API_KEY found. Add it to .env.local and restart npm run dev.' });
        wallet.checkPreview(); // 402 before any money is spent on the pitch
        const made = await makePitch(spec, { env });
        const id = `d${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
        const preview = wallet.recordPreview(id);
        const draft = { id, spec, pitch: made.pitch, theme: made.theme || null, spent: { pitch: made.cost, art: 0 }, simulated: made.simulated, artCount: 0 };
        drafts.set(id, draft);
        recordSpend(root, made.cost, { simulated: made.simulated });
        fs.mkdirSync(draftDir(root, id), { recursive: true });
        fs.writeFileSync(path.join(draftDir(root, id), 'draft.json'), JSON.stringify(draft, null, 2));
        return send(res, 201, { id, pitch: made.pitch, theme: made.theme || null, cost: { pitch: made.cost }, simulated: made.simulated, model: made.model, preview, wallet: wallet.snapshot() });
      }

      if (parts[0] === 'drafts' && parts.length === 3 && parts[2] === 'artwork' && req.method === 'POST') {
        const draft = drafts.get(parts[1]);
        if (!draft) return send(res, 404, { error: 'That preview expired. Press Build cartridge again.' });
        // The first picture of a draft comes with the build price. Every reprint costs coins.
        // A player with no coins gets the stand-in picture first: AI pictures are not free.
        const first = draft.artCount === 0;
        const ref = `${draft.id}-art${draft.artCount}`;
        let charged = 0;
        if (!first) {
          wallet.charge('reprint', PLAN.actions.reprintArt, ref, 'New label artwork');
          charged = PLAN.actions.reprintArt;
        }
        const standIn = first && wallet.balance() <= 0;
        let art;
        try {
          art = standIn ? { simulated: true, cost: 0, theme: themeFor(draft.spec), model: '' } : await makeArtwork(draft, { env }, root);
        } catch (err) {
          if (charged) wallet.refund('reprint', ref, 'Artwork failed: coins returned');
          throw err;
        }
        draft.artCount += 1;
        if (!standIn && !art.simulated) draft.aiArt = true; // a real AI picture is on the label: the game's record says so
        draft.spent.art += art.cost;
        if (art.cost > 0) recordSpend(root, art.cost, { simulated: art.simulated, openai: true });
        return send(res, 200, {
          charged,
          standIn,
          wallet: wallet.snapshot(),
          simulated: art.simulated,
          cost: art.cost,
          model: art.model,
          theme: art.theme || null,
          url: art.file ? `/__forge/draft/${draft.id}/${art.file}?v=${Date.now()}` : null,
        });
      }

      if (parts[0] === 'drafts' && parts.length === 3 && parts[2] === 'label' && req.method === 'POST') {
        const draft = drafts.get(parts[1]);
        if (!draft) return send(res, 404, { error: 'That preview expired. Press Build cartridge again.' });
        const body = await readBody(req, 12 * 1024 * 1024);
        const file = storeLabel(root, draft.id, body.dataUrl);
        return send(res, 200, { file, url: `/__forge/draft/${draft.id}/${file}?v=${Date.now()}` });
      }

      if (parts[0] === 'jobs' && parts.length === 1) {
        if (req.method === 'GET') {
          const list = [...jobs.values()].reverse().slice(0, 10).map((j) => j.snapshot());
          return send(res, 200, { jobs: list });
        }
        if (req.method === 'POST') {
          const active = running();
          if (active) return send(res, 409, { error: 'A cartridge is already being built.', id: active.id });
          const m = mode();
          const spec = cleanSpec(await readBody(req), m);
          if (spec.draftId) {
            const draft = drafts.get(spec.draftId);
            if (!draft) return send(res, 400, { error: 'That preview expired. Press Build cartridge again.' });
            spec.pitch = draft.pitch;
            spec.aiLabel = !!draft.aiArt;
          }
          if (m === 'live' && !hasKey()) return send(res, 400, { error: 'No ANTHROPIC_API_KEY found. Add it to .env.local and restart npm run dev.' });
          const id = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
          const coins = PLAN.tiers[spec.tier];
          wallet.hold(id, coins, `Build: ${TIERS[spec.tier].label}`); // 402 if the player cannot pay
          const job = new Job(id, spec, root);
          job.coins = coins;
          jobs.set(id, job);
          execute(job);
          return send(res, 201, { id });
        }
      }

      const job = parts[0] === 'jobs' ? jobs.get(parts[1]) : null;
      if (parts[0] === 'jobs' && !job) return send(res, 404, { error: 'No such job.' });

      if (job && parts.length === 2 && req.method === 'GET') return send(res, 200, job.snapshot());

      if (job && parts[2] === 'events' && req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        res.write('retry: 2000\n\n');
        const write = (ev) => res.write(`id: ${ev.n}\ndata: ${JSON.stringify(ev)}\n\n`);
        const from = Number(req.headers['last-event-id'] ?? url.searchParams.get('from') ?? -1) + 1;
        job.events.slice(Number.isFinite(from) ? from : 0).forEach(write);
        job.listeners.add(write);
        const ping = setInterval(() => res.write(': ping\n\n'), 15000);
        req.on('close', () => {
          clearInterval(ping);
          job.listeners.delete(write);
        });
        return;
      }

      if (job && parts[2] === 'cancel' && req.method === 'POST') {
        job.abort.abort();
        job.playtestWaiter?.({ unavailable: true, note: 'cancelled' });
        return send(res, 200, { ok: true });
      }

      if (job && parts[2] === 'playtest' && req.method === 'POST') {
        const body = await readBody(req);
        const clip = (a) => (Array.isArray(a) ? a.slice(0, 12).map((s) => String(s).slice(0, 300)) : []);
        job.playtestWaiter?.({
          errors: clip(body.errors),
          warnings: clip(body.warnings),
          rendered: !!body.rendered,
          animated: !!body.animated,
          note: String(body.note || '').slice(0, 200),
        });
        return send(res, 200, { ok: true });
      }

      return send(res, 404, { error: 'Unknown forge endpoint.' });
    } catch (err) {
      return send(res, err.status || 500, { error: err.message || 'Server error', ...(err.details || {}) });
    }
  }

  return {
    name: 'gamestation-forge',
    apply: 'serve',
    configResolved(config) {
      root = config.root;
      env = { ...loadEnv(config.mode, config.envDir || config.root, ''), ...process.env };
      wallet = new Wallet(root);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        handle(req, res, next).catch((err) => send(res, 500, { error: String(err?.message || err) }));
      });
      const swept = wallet.sweep(); // builds that died with the last server give their coins back
      const m = mode();
      server.httpServer?.once('listening', () => {
        if (swept) console.log(`  [forge] returned the coins of ${swept} unfinished build${swept > 1 ? 's' : ''}.`);
        console.log(
          m === 'live'
            ? `\n  [forge] LIVE: Director ${MODELS.director}, engineer ${MODELS.engineer}. API usage is billed.`
            : '\n  [forge] DEMO mode (no ANTHROPIC_API_KEY). Free, scripted. Add a key to .env.local for the real thing.',
        );
      });
    },
  };
}
