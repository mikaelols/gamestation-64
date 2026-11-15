// The part of the headless runner that lives inside the game's page. It is installed before any
// of the game's own scripts run, so it can keep the real clock (the kit swaps performance.now for
// a virtual one while a bot drives the game).
//
// Everything here talks to the game only through window.__gs64 (kit/qa.js) and the game's bot.js.

/* eslint-disable no-undef */
export function installDriver() {
  const realNow = performance.now.bind(performance);
  const G = () => window.__gs64;
  let bot = null;
  let botError = '';
  const memo = {};

  function test(cond, s) {
    if (!cond) return false;
    if (cond.screen && s.screen !== cond.screen) return false;
    if (cond.screenIn && !cond.screenIn.includes(s.screen)) return false;
    if (cond.screenNot && s.screen === cond.screenNot) return false;
    if (cond.scoreAbove != null && !(s.score > cond.scoreAbove)) return false;
    if (cond.event && !G().events(cond.since || 0).some((e) => e.type === cond.event)) return false;
    return true;
  }

  function apply(intent) {
    const g = G();
    g.releaseAll();
    if (!intent) return;
    if (intent.move) g.stick(intent.move.x || 0, intent.move.y || 0);
    for (const a of intent.hold || []) g.hold(a);
    for (const a of intent.press || []) g.press(a, 2);
  }

  /** A policy that mashes the controls, from its own seed. */
  function randomPolicy(seed) {
    let s = seed >>> 0 || 1;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const actions = Object.keys(G().meta.actions || {}).filter((a) => a !== 'start');
    let move = { x: 0, y: 0 };
    let keep = 0;
    return () => {
      if (keep-- <= 0) {
        keep = Math.floor(rnd() * 6);
        const k = Math.floor(rnd() * 9);
        move = k === 8 ? { x: 0, y: 0 } : { x: Math.cos((k * Math.PI) / 4), y: Math.sin((k * Math.PI) / 4) };
      }
      const press = actions.filter(() => rnd() < 0.15);
      return { move, press };
    };
  }

  window.__qa = {
    realNow,

    async loadBot() {
      if (bot || botError) return botError || true;
      try {
        const mod = await import(new URL('./bot.js', location.href).href);
        bot = mod.default || {};
      } catch (e) {
        botError = `bot.js could not be loaded: ${(e && e.message) || e}`;
        return botError;
      }
      return true;
    },

    botInfo() {
      if (!bot) return null;
      return { budget: bot.budget || {}, actions: bot.actions || {}, play: typeof bot.play === 'function', lose: typeof bot.lose === 'function', win: bot.win || null, moveStyle: bot.moveStyle || 'hold', stepFrames: bot.stepFrames || 0 };
    },

    /** Step until a condition holds. Returns { ok, frames, state }. */
    until(cond, maxFrames, step = 2) {
      const g = G();
      let s = g.state();
      let n = 0;
      while (n < maxFrames && !test(cond, s)) {
        s = g.advance(step, 'none');
        n += step;
      }
      return { ok: test(cond, s), frames: n, state: s };
    },

    /**
     * Let a policy play: 'play' and 'lose' come from bot.js, 'idle' does nothing, 'random' mashes.
     * opts: every (frames between decisions), stop (a condition), offPlay ('stop' | 'start'),
     * render ('none' | 'last' | 'all'), sample (frames between health samples), seed.
     */
    run(kind, maxFrames, opts = {}) {
      const g = G();
      const every = opts.every || 6;
      const render = opts.render || 'none';
      const fn = kind === 'idle' ? () => null : kind === 'random' ? randomPolicy(opts.seed || 1) : bot && bot[kind];
      const out = { frames: 0, stopped: '', samples: [], bad: [], stepMs: [], rounds: 0, error: '' };
      if (typeof fn !== 'function') {
        out.error = `bot.js has no ${kind}() function.`;
        out.state = g.state();
        return out;
      }
      let s = g.state();
      let nextSample = 0;
      const errorsAtStart = g.errors.length;
      while (out.frames < maxFrames) {
        if (opts.stop && test(opts.stop, s)) {
          out.stopped = 'condition';
          break;
        }
        if (s.screen !== 'play') {
          if (opts.offPlay !== 'start') {
            out.stopped = `screen:${s.screen}`;
            break;
          }
          g.releaseAll();
          g.press('start', 2);
          if (s.screen === 'gameover' || s.screen === 'win') out.rounds += 1;
        } else {
          let intent = null;
          try {
            intent = fn(s, memo);
          } catch (e) {
            out.error = `bot.js ${kind}() threw: ${(e && e.message) || e}`;
            break;
          }
          apply(intent);
        }
        const t0 = realNow();
        s = g.advance(every, render);
        out.stepMs.push((realNow() - t0) / every);
        out.frames += every;
        // things the player can walk behind: whoever stands lower on the screen must be drawn on top
        if (!out.order && s.sorted && s.player && s.player.depth != null) {
          for (const o of s.sorted) {
            if (Math.abs(o.x - s.player.x) > 40) continue;
            const behind = s.player.y < o.y - 3;
            const inFront = s.player.y > o.y + 3;
            if ((behind && s.player.depth > o.depth) || (inFront && s.player.depth < o.depth)) {
              out.order = `The player at (${Math.round(s.player.x)}, ${Math.round(s.player.y)}) stands ${behind ? 'behind' : 'in front of'} an object at (${Math.round(o.x)}, ${Math.round(o.y)}) but is drawn ${behind ? 'on top of' : 'under'} it.`;
              break;
            }
          }
        }
        if (opts.sample && out.frames >= nextSample) {
          nextSample += opts.sample;
          const c = s.counts || {};
          out.samples.push({ f: out.frames, objects: c.objects || 0, tweens: c.tweens || 0, timers: c.timers || 0, bodies: c.bodies || 0 });
          const bad = g.scan();
          if (bad.length) {
            out.bad = bad;
            out.stopped = 'broken-position';
            break;
          }
        }
        if (g.errors.length > errorsAtStart) {
          out.stopped = 'error';
          break;
        }
      }
      g.releaseAll();
      out.state = s;
      out.errors = g.errors.slice(errorsAtStart);
      return out;
    },

    /** Where the canvas sits in the window, for the layout check. */
    layout() {
      const c = document.getElementById('game') || document.querySelector('canvas');
      if (!c) return null;
      const r = c.getBoundingClientRect();
      return {
        x: r.left, y: r.top, w: r.width, h: r.height, cw: c.width, ch: c.height,
        vw: innerWidth, vh: innerHeight,
        scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
        touchUi: !!document.getElementById('gs64-touch'),
      };
    },
  };
}

/** Runs in a blank helper page: how many colours a picture has, and how far it is from another one. */
export async function analysePictures(a, b) {
  const load = (src) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('picture could not be read'));
      img.src = src;
    });
  const W = 160;
  const pixels = async (src) => {
    const img = await load(src);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = Math.max(1, Math.round((img.height / img.width) * W));
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return { data: ctx.getImageData(0, 0, c.width, c.height).data, w: img.width, h: img.height };
  };
  const A = await pixels(a);
  const colours = new Set();
  for (let i = 0; i < A.data.length; i += 4) colours.add(((A.data[i] >> 3) << 10) | ((A.data[i + 1] >> 3) << 5) | (A.data[i + 2] >> 3));
  const out = { colours: colours.size, diff: null };
  if (b) {
    const B = await pixels(b);
    if (B.w === A.w && B.h === A.h) {
      let changed = 0;
      for (let i = 0; i < A.data.length; i += 4) {
        if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 24) changed += 1;
      }
      out.diff = changed / (A.data.length / 4);
    }
  }
  return out;
}
