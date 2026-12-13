// Vikersund GP mods: one alpine run, from the start house to the finish. See vikersund-gp/SLALOM.md, sections 3.2, 3.3 and 5.
//
// The state machine (in the start house, running, finished, out), the keys, the fixed-step clock, the camera, the
// HUD and the pause. The simulation is alpine-physics.js and alpine-course.js; what is drawn is alpine-world.js and
// alpine-skier.js.
//
//   vgp.alpine.run({ venue, disc, run, kit, bib, nation, era, difficulty, title, paint, second }) -> Promise<result>
//     result = { status: 'ok' | 'dnf' | 'dsq', time (s, 3 decimals), splits: [t1, t2], why?: 'missed' | 'straddle' |
//     'fall' | 'left' }. The slope stays up after the run (the event shows its boards over it): call leave().
//   vgp.alpine.reference({ venue, disc, run, kit })  -> seconds: the scripted driver's time (cached)
//   vgp.alpine.leave()                               out of the alpine world at once, the jumping world back
//   vgp.alpine.active                                true while the alpine world is up
//   vgp.alpine.reloadModels()                        read the model files again and rebuild what is on screen
//
// For testing: ?alpine=gs or ?alpine=sl (add &kit=sl2020, &run=2, &venue=rodkleiva or norefjell for 1952) goes straight
// into a single run, at Hafjell unless &venue says otherwise; ?alpine=dh is the downhill at Norefjell (1952); &auto=1
// lets the scripted driver ski it. `vgp.alpine.current` is the run on screen; `vgp.alpine.testNoHiddenPause = true` keeps a
// hidden tab from pausing (for a preview pane that is not on screen); `vgp.alpine.testAuto = true` lets the driver ski
// every run, also in the Olympic event.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const Phys = globalThis.AlpinePhysics;
  const Course = globalThis.AlpineCourse;
  if (!Phys || !Course) return;
  const RAD = Math.PI / 180;
  const params = new URLSearchParams(location.search);

  const TXT = {
    missed: { en: 'Missed a gate: disqualified', nb: 'Portfeil: disket' },
    straddle: { en: 'Straddled the gate: disqualified', nb: 'Hektet porten: disket' },
    fall: { en: 'Fell: did not finish', nb: 'Fall: kjørte ut' },
    left: { en: 'Left the event', nb: 'Avbrøt øvelsen' },
    dnf: { en: 'Did not finish', nb: 'Kjørte ut' },
    gate: { en: 'Gate', nb: 'Port' },
    of: { en: 'of', nb: 'av' },
    split: { en: 'Split', nb: 'Mellomtid' },
    ready: { en: 'Space on the last beep', nb: 'Mellomrom på siste pip' },
    readyTouch: { en: 'Tap the upper button on the last beep', nb: 'Trykk på den øverste knappen på siste pip' },
    ready52: { en: 'Space when the starter says “Go!”', nb: 'Mellomrom når starteren sier «Gå!»' },
    readyTouch52: { en: 'Tap the upper button when the starter says “Go!”', nb: 'Trykk på den øverste knappen når starteren sier «Gå!»' },
    count52: { en: ['Ready', 'Set', 'Go!'], nb: ['Klar', 'Ferdig', 'Gå!'] },
    perfectStart: { en: 'Perfect start', nb: 'Perfekt start' },
    goodStart: { en: 'Good start', nb: 'God start' },
    touchHelp: { en: 'Left thumb: sideways for edge, up and down for weight · upper: pivot · lower: tuck', nb: 'Venstre tommel: til siden for kant, opp og ned for vekt · øverst: skrens · nederst: hockey' },
    edge: { en: 'Edge', nb: 'Kant' },
    tuck: { en: 'Tuck', nb: 'Hockey' },
    pivot: { en: 'Pivot', nb: 'Skrens' },
    start: { en: 'Start', nb: 'Start' },
    pause: { en: 'Pause', nb: 'Pause' },
    keys: { en: 'Hold A D or ← → to turn · W S or ↑ ↓ weight · Shift tuck · Space brake', nb: 'Hold A D eller ← → for å svinge · W S eller ↑ ↓ vekt · Shift hockey · Mellomrom brems' },
    balance: { en: 'Balance', nb: 'Balanse' },
    balBack: { en: 'Back', nb: 'Bak' },
    balFwd: { en: 'Forward', nb: 'Fram' },
    again: { en: 'Again', nb: 'Igjen' },
    menu: { en: 'To the menu', nb: 'Til menyen' },
    paused: { en: 'Paused', nb: 'Pause' },
    keepOn: { en: 'Keep skiing', nb: 'Fortsett' },
    leave: { en: 'Leave the event', nb: 'Avbryt øvelsen' },
    sl: { en: 'Slalom', nb: 'Slalåm' },
    gs: { en: 'Giant slalom', nb: 'Storslalåm' },
    run1: { en: 'First run', nb: '1. omgang' },
    run2: { en: 'Second run', nb: '2. omgang' },
    view: { en: 'Spectator view', nb: 'Tilskuerblikk' },
    replay: { en: 'Replay', nb: 'Reprise' },
    skip: { en: 'Space or tap to skip', nb: 'Mellomrom eller trykk for å hoppe over' },
    filmOn: { en: 'Old film look: on', nb: 'Gammel film: på' },
    filmOff: { en: 'Old film look: off', nb: 'Gammel film: av' },
    // the downhill (vikersund-gp/DOWNHILL.md, 3.2 and 7.3)
    dh: { en: 'Downhill', nb: 'Utfor' },
    crouch: { en: 'Crouch', nb: 'Hockey' },
    prejump: { en: 'Pre-jump', nb: 'Forhopp' },
    deep: { en: 'Deep snow', nb: 'Løssnø' },
    keysDH: { en: 'Hold A D or ← → to turn · W S or ↑ ↓ weight · Shift crouch · Space brake · Let go of the crouch just before a crest', nb: 'Hold A D eller ← → for å svinge · W S eller ↑ ↓ vekt · Shift hockey · Mellomrom brems · Slipp hockeyen rett før en kul' },
    touchHelpDH: { en: 'Left thumb: sideways for edge, up and down for weight · upper: pivot · lower: crouch · Let go of the crouch just before a crest', nb: 'Venstre tommel: til siden for kant, opp og ned for vekt · øverst: skrens · nederst: hockey · Slipp hockeyen rett før en kul' },
  };
  const t = (k) => vgp.t(TXT[k]);

  /** A time as the board shows it: 54.21 or 1:02.45 (Norwegian 54,21 and 1.02,45); tenths with `tenths`. */
  function fmt(sec, tenths = false) {
    if (sec == null || !isFinite(sec)) return '';
    const nb = vgp.lang() === 'nb';
    const k = tenths ? 10 : 100;
    const whole = Math.floor(sec * k + 1e-6);
    const frac = String(whole % k).padStart(tenths ? 1 : 2, '0');
    const s = Math.floor(whole / k);
    const m = Math.floor(s / 60);
    const ss = m ? String(s % 60).padStart(2, '0') : String(s);
    return `${m ? m + (nb ? '.' : ':') : ''}${ss}${nb ? ',' : '.'}${frac}`;
  }

  const A = (vgp.alpine = {
    active: false,
    fmt,
    TXT,
    reference({ venue = 'hafjell', disc = 'gs', run = 1, kit } = {}) {
      return Course.reference(venue, disc, run, kit || `${disc}1994`);
    },
  });

  vgp.ready((game) => {
    const W = vgp.alpineWorld;
    if (!W?.T || !vgp.alpineSkier) return;
    const { camera } = game;
    const { Vector3 } = W.T;

    let R = null; // the run on screen

    // ---------- keys ----------
    const held = { left: false, right: false, tuck: false, action: false, fwd: false, back: false };
    const tapped = {};
    // weight forward and back on W / S and ↑ / ↓ (13.1); the tuck moved from S to Shift
    const KEYMAP = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', ShiftLeft: 'tuck', ShiftRight: 'tuck', Space: 'action' };
    vgp.onKey((ev) => {
      if (!A.active) return false;
      const k = KEYMAP[ev.code];
      if (ev.type === 'keydown' && ev.code === 'Escape') {
        if (R && !R.panel) togglePause();
        return true;
      }
      // C: the spectator's view (1952), the film's own camera at the rope (12.3, item 7)
      if (ev.code === 'KeyC') {
        if (ev.type === 'keydown' && !ev.repeat && R && !R.paused) toggleView(R);
        return true;
      }
      if (k) {
        held[k] = ev.type === 'keydown';
        // a tap shorter than a frame still counts: it is kept until the next step has seen it
        if (ev.type === 'keydown' && !ev.repeat) tapped[k] = true;
        return true;
      }
      // everything else is ours too while the slope is up, so the game's menu keys do nothing behind it
      return !(ev.target instanceof HTMLElement && ev.target.closest('button, input, select, textarea'));
    });
    window.addEventListener('blur', () => {
      for (const k of Object.keys(held)) held[k] = false;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && R && !R.paused && !R.panel && !A.testNoHiddenPause) togglePause();
    });

    // ---------- touch (5.1): the left thumb slides for the edge, two buttons on the right ----------
    const touch = { id: null, x0: 0, y0: 0, steer: 0, weight: 0, on: false };
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    window.addEventListener(
      'pointerdown',
      (ev) => {
        if (ev.pointerType === 'touch' && !vgp.ui()?.classList.contains('vgp-alp-touchy')) vgp.ui()?.classList.add('vgp-alp-touchy');
      },
      true,
    );
    if (coarse) vgp.ui()?.classList.add('vgp-alp-touchy');

    // ---------- sound (5.4, 5.5): own WebAudio, following the game's volume and mute ----------
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // ---------- the film look (12.3, item 8): Oslo 1952 only ----------
    // A filter on the game's canvas (warm, soft blacks, less colour, a flicker of brightness) and one layer over it
    // (grain and dark corners), under the HUD. Full in the opening and the replay, a quarter while playing; off with
    // reduced motion or the switch in the pause card (stored in alpine.v1 as film: false).
    const film = (() => {
      let node = null, k = 0, want = 0, t = 0;
      const canvas = game.renderer?.domElement;
      const on = () => !reduced && vgp.store.get('alpine.v1', {}).film !== false;
      function make() {
        if (node || !canvas?.parentNode) return;
        const g = document.createElement('canvas');
        g.width = g.height = 128;
        const c = g.getContext('2d');
        const img = c.createImageData(128, 128);
        for (let i = 0; i < img.data.length; i += 4) {
          const v = Math.random() < 0.5 ? 0 : 255;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
          img.data[i + 3] = Math.random() * 90;
        }
        c.putImageData(img, 0, 0);
        node = el('div', 'vgp-alp-film', [el('i', 'grain'), el('i', 'vig')]);
        node.firstChild.style.backgroundImage = `url(${g.toDataURL()})`;
        canvas.parentNode.insertBefore(node, canvas.nextSibling);
      }
      return {
        /** 0 off, 0.25 in play, 1 in the opening and the replay */
        set(v) {
          want = on() ? v : 0;
        },
        tick(dt) {
          k += (want - k) * Math.min(1, dt * 3);
          if (k < 0.004 && want === 0) {
            if (node && node.style.display !== 'none') {
              node.style.display = 'none';
              if (canvas) canvas.style.filter = '';
            }
            k = 0;
            return;
          }
          make();
          if (!node) return;
          node.style.display = '';
          t += dt;
          const flick = (Math.sin(t * 37) * 0.5 + Math.sin(t * 91) * 0.3 + (Math.random() - 0.5) * 0.6) * 0.035 * k;
          if (canvas) canvas.style.filter = `sepia(${(0.42 * k).toFixed(3)}) saturate(${(1 - 0.3 * k).toFixed(3)}) contrast(${(1 - 0.16 * k).toFixed(3)}) brightness(${(1 + 0.05 * k + flick).toFixed(3)})`;
          node.style.setProperty('--film', k.toFixed(3));
          // the grain jumps every frame
          node.firstChild.style.backgroundPosition = `${(Math.random() * 128) | 0}px ${(Math.random() * 128) | 0}px`;
        },
        off() {
          want = k = 0;
          if (node) node.style.display = 'none';
          if (canvas) canvas.style.filter = '';
        },
      };
    })();
    // The same look on the ski jumping of Oslo 1952 (the slope's own loop drives it while a slope is up): full in the
    // opening and the ceremonies, a quarter while jumping.
    let jumpFilm = false;
    vgp.beforeRender((dt) => {
      if (A.active) {
        // the slope's loop stands still while the producer has the camera (the opening shots): keep the film running
        if (vgp.director?.busy) film.tick(dt);
        return;
      }
      const st = vgp.olympics?.state;
      if (st && st.era === 1952) {
        jumpFilm = true;
        film.set(vgp.director?.busy || vgp.skateWorld?.filmFull ? 1 : 0.25); // (the skating's broadcast shots: full)
        film.tick(dt);
      } else if (jumpFilm) {
        jumpFilm = false;
        film.off();
      }
    });
    A.film = film; // (skate-world.js turns it off on the way out of Bislett)
    const snd = makeSound();
    function makeSound() {
      let ctx = null, out = null, noise = null, loops = null;
      const st = () => game.settings || {};
      const level = () => (st().muted ? 0 : 0.5 * (st().volume ?? 0.7));
      function ensure() {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!ctx) {
          try {
            ctx = new AC();
          } catch {
            return null;
          }
          out = ctx.createGain();
          out.gain.value = level();
          out.connect(ctx.destination);
          // two seconds of white noise, the stuff of wind, hiss and scrape
          noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
          const d = noise.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return ctx;
      }
      const src = () => {
        const n = ctx.createBufferSource();
        n.buffer = noise;
        n.loop = true;
        n.playbackRate.value = 0.9 + Math.random() * 0.2;
        return n;
      };
      function band(type, f, q) {
        const b = ctx.createBiquadFilter();
        b.type = type;
        b.frequency.value = f;
        b.Q.value = q;
        return b;
      }
      function startLoops() {
        if (!ensure() || loops) return;
        const mk = (type, f, q) => {
          const n = src(), b = band(type, f, q), g = ctx.createGain();
          g.gain.value = 0;
          n.connect(b).connect(g).connect(out);
          n.start();
          return { n, b, g };
        };
        loops = { wind: mk('bandpass', 500, 0.6), hiss: mk('bandpass', 3200, 1.2), scrape: mk('bandpass', 900, 0.8), crowd: mk('lowpass', 900, 0.5), rattle: mk('bandpass', 280, 3) };
      }
      function stopLoops() {
        if (!loops) return;
        for (const l of Object.values(loops)) {
          try {
            l.n.stop();
          } catch {}
          l.g.disconnect();
        }
        loops = null;
      }
      const set = (param, v, k = 0.06) => param.setTargetAtTime(v, ctx.currentTime, k);
      function blip(freq, len, gain = 0.4, type = 'sine', at = 0) {
        if (!ensure() || !level()) return;
        const t0 = ctx.currentTime + at;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(gain, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + len);
        o.connect(g).connect(out);
        o.start(t0);
        o.stop(t0 + len + 0.02);
      }
      function burst(f, q, len, gain, at = 0) {
        if (!ensure() || !level()) return;
        const t0 = ctx.currentTime + at;
        const n = src(), b = band('bandpass', f, q), g = ctx.createGain();
        g.gain.setValueAtTime(gain, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + len);
        n.connect(b).connect(g).connect(out);
        n.start(t0);
        n.stop(t0 + len + 0.02);
      }
      vgp.on('settings', () => {
        if (out) set(out.gain, level(), 0.05);
      });
      return {
        ensure,
        start: startLoops,
        stop: stopLoops,
        pause(on) {
          if (!ctx) return;
          if (on) ctx.suspend().catch(() => {});
          else ctx.resume().catch(() => {});
        },
        /** every frame: wind with speed, the hiss of the edges with load, the scrape of a skid, the crowd near the finish */
        update(r, p = r.race.phys, dt = 0) {
          if (!loops || !ctx) return;
          const v = p.air || r.phase === 'gate' ? 0 : p.speed;
          const skid = Math.min(1, Math.abs(Math.sin(p.delta || 0)) * 4) * Math.min(1, v / 6);
          const edge = Math.min(1, Math.abs(p.phi) / 50);
          // the downhill: the wind roars louder in the crouch (5.2)
          const roar = r.dh ? 1 + 0.35 * Math.max(0, Math.min(1, p.stance || 0)) : 1;
          set(loops.wind.g.gain, Math.min(0.6, (v / 25) ** 2 * 0.45 * roar));
          set(loops.wind.b.frequency, 300 + v * 30 * (r.dh ? 0.85 + 0.15 * roar : 1));
          set(loops.hiss.g.gain, p.fallen ? 0 : Math.min(0.35, (v / 20) * (0.12 + 0.25 * edge * Math.min(2, p.load || 1)) * (1 - skid * 0.6)));
          set(loops.hiss.b.frequency, 2200 + 1600 * edge + 400 * Math.min(2, p.load || 1));
          set(loops.scrape.g.gain, Math.min(0.55, skid * 0.55 + (p.fallen ? Math.min(0.4, v / 20) : 0)));
          const toFinish = r.course.finishX - p.x;
          if (r.tenths) {
            // 1952 (12.3, item 9): the crowd is along the whole corridor, a roar that travels with the skier; single
            // shouts and mittened clapping as he passes; the wooden skis rattle on the hard snow. No bells.
            const near = Math.min(1, v / 9);
            set(loops.crowd.g.gain, (0.1 + 0.17 * near + 0.12 * Math.max(0, 1 - toFinish / 60)) * (r.phase === 'finished' ? 1.3 : 1), 0.3);
            set(loops.crowd.b.frequency, 500 + 500 * near, 0.3);
            const chatter = 0.55 + 0.45 * Math.sin(ctx.currentTime * 47) * Math.sin(ctx.currentTime * 13.3);
            const rough = r.dh ? 0.35 * (p.rough || 0) + 0.15 * Math.max(0, Math.min(1, p.stance || 0)) : 0;
            set(loops.rattle.g.gain, p.fallen || p.air ? 0 : Math.min(0.5, (v / (r.dh ? 25 : 12)) * (0.25 + skid * 0.75 + rough) * chatter), 0.03);
            set(loops.rattle.b.frequency, 220 + v * 9, 0.1);
            if (dt > 0 && v > 3 && r.phase === 'run') {
              r.shoutT = (r.shoutT ?? 0.8) - dt;
              if (r.shoutT <= 0) {
                this.shout();
                r.shoutT = 0.5 + Math.random() * 1.4;
              }
              r.clapT = (r.clapT ?? 1.5) - dt;
              if (r.clapT <= 0) {
                this.claps(3 + ((Math.random() * 5) | 0));
                r.clapT = 1.2 + Math.random() * 2;
              }
            }
          } else {
            set(loops.rattle.g.gain, 0);
            set(loops.crowd.g.gain, 0.22 * Math.max(0, Math.min(1, 1 - toFinish / 140)) * (r.phase === 'finished' ? 1.4 : 1), 0.4);
          }
        },
        /** a voice in the crowd: two syllables through a vowel-like band ("hei-a!", "kom igjen!") */
        shout() {
          if (!ensure() || !level()) return;
          const t0 = ctx.currentTime;
          const f0 = 170 + Math.random() * 190;
          const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
          if (pan) pan.pan.value = Math.random() * 1.6 - 0.8;
          for (let i = 0; i < 2; i++) {
            const a = t0 + i * (0.16 + Math.random() * 0.08);
            const o = ctx.createOscillator(), b = band('bandpass', 700 + Math.random() * 500, 2.2), g = ctx.createGain();
            o.type = 'sawtooth';
            o.frequency.setValueAtTime(f0 * (i ? 1.25 : 1), a);
            o.frequency.linearRampToValueAtTime(f0 * (i ? 1.05 : 1.2), a + 0.2);
            g.gain.setValueAtTime(0.0001, a);
            g.gain.linearRampToValueAtTime(0.09, a + 0.03);
            g.gain.exponentialRampToValueAtTime(0.001, a + 0.24);
            o.connect(b).connect(g).connect(pan || out);
            o.start(a);
            o.stop(a + 0.3);
          }
          if (pan) pan.connect(out);
        },
        /** mittens: dull, uneven claps */
        claps(n) {
          let at = 0;
          for (let i = 0; i < n; i++) {
            burst(650 + Math.random() * 250, 1.1, 0.05, 0.22 + Math.random() * 0.12, at);
            at += 0.13 + Math.random() * 0.09;
          }
        },
        quiet() {
          if (!loops) return;
          for (const l of Object.values(loops)) set(l.g.gain, 0, 0.3);
        },
        clack(hard) {
          burst(2400, 2, 0.07, hard ? 0.9 : 0.6);
          blip(hard ? 520 : 760, 0.05, 0.25, 'square');
        },
        flap() {
          burst(700, 0.7, 0.18, 0.5);
        },
        beeps(old) {
          // 1952: no electronic start; a shout from the starter's side instead
          // the starter's "go" at 1.0 s, with the last beep's timing (5.1); his "ready" and "set" are on the screen
          if (old) {
            setTimeout(() => this.shout(), 1000);
            return;
          }
          blip(880, 0.12, 0.35, 'sine', 0);
          blip(880, 0.12, 0.35, 'sine', 0.5);
          blip(1320, 0.3, 0.35, 'sine', 1.0);
        },
        wand() {
          blip(1320, 0.25, 0.3);
          burst(1200, 1, 0.12, 0.4);
        },
        bell(old) {
          // 1952: no bells and no loudspeaker: the crowd at the finish
          if (old) {
            this.shout();
            this.claps(9);
            return;
          }
          for (const [f, a] of [[1046, 0], [1318, 0.18], [1568, 0.36]]) blip(f, 0.9, 0.3, 'triangle', a);
          // cow bells in the crowd
          for (let i = 0; i < 6; i++) blip(520 + Math.random() * 200, 0.25, 0.12, 'square', 0.3 + i * 0.17);
        },
        whistle() {
          for (let i = 0; i < 2; i++) {
            blip(2900, 0.32, 0.25, 'sine', i * 0.4);
            blip(3050, 0.32, 0.12, 'sine', i * 0.4);
          }
        },
        thud() {
          blip(90, 0.4, 0.6, 'sine');
          burst(400, 0.6, 0.5, 0.6);
        },
        /** the downhill: skis coming down off a crest, k 0..1 how hard */
        land(k) {
          blip(70 + 30 * k, 0.25, 0.25 + 0.4 * k, 'sine');
          burst(500, 0.8, 0.22, 0.25 + 0.4 * k);
        },
      };
    }
    // the browser lets sound start only after a key or a touch
    for (const type of ['keydown', 'pointerdown']) window.addEventListener(type, () => A.active && snd.ensure(), true);
    const buzz = (ms) => {
      if (!game.settings?.muted && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(ms);
    };

    // ---------- the HUD ----------
    const el = vgp.el;
    function makeHud(r) {
      const time = el('div', 'vgp-alp-time', '0.00');
      const speed = el('div', 'vgp-alp-speed', '0');
      const gate = el('div', 'vgp-alp-gate', '');
      const split = el('div', 'vgp-alp-split', '');
      const msg = el('div', 'vgp-alp-msg', '');
      const help = el('div', 'vgp-alp-help', [el('b', 'kb-only', t(r.tenths ? 'ready52' : 'ready')), el('b', 'touch-only', t(r.tenths ? 'readyTouch52' : 'readyTouch')), el('span', 'kb-only', t(r.dh ? 'keysDH' : 'keys')), el('span', 'touch-only', t(r.dh ? 'touchHelpDH' : 'touchHelp'))]);
      const title = el('div', 'vgp-alp-title', [el('span', 'vgp-alp-bib', `${r.o.bib ?? ''}`), el('span', '', `${r.o.nation || ''}  ${t(r.course.disc)}${r.dh ? '' : ` · ${t(r.course.run === 2 ? 'run2' : 'run1')}`}`), r.o.note ? el('span', 'vgp-alp-beat', r.o.note) : null]);
      const bar = el('i');
      const edge = el('div', 'vgp-alp-edge', [bar]);
      const lens = el('div', 'vgp-alp-lens');
      // a red shimmer round the edges of the picture as the skier nears a fall
      const danger = el('div', 'vgp-alp-danger');
      // the balance bar (13.1), low in the picture under the skier: back on the left, forward on the right
      const balMark = el('i', 'mark');
      const balZone = el('i', 'zone');
      const bal = el('div', 'vgp-alp-bal', [el('span', 'lb', t('balBack')), el('div', 'track', [balZone, balMark]), el('span', 'lf', t('balFwd'))], { 'aria-label': t('balance') });
      // touch: the left of the screen for the thumb, two buttons on the right, pause at the top
      const zone = el('div', 'vgp-alp-zone');
      const thumb = el('div', 'vgp-alp-thumb');
      zone.append(thumb);
      const bUp = el('button', 'vgp-alp-tb up', t('start'), { type: 'button' });
      const bDown = el('button', 'vgp-alp-tb down', t(r.dh ? 'crouch' : 'tuck'), { type: 'button' });
      const bPause = el('button', 'vgp-alp-tp', '❚❚', { type: 'button', 'aria-label': t('pause'), onclick: () => !r.panel && togglePause() });
      // 1952: the spectator's view, beside pause
      const bView = r.tenths ? el('button', 'vgp-alp-tp view', '◎', { type: 'button', 'aria-label': t('view'), title: `${t('view')} (C)`, onclick: () => !r.panel && !r.paused && toggleView(r) }) : null;
      const pad = el('div', 'vgp-alp-touch', [zone, el('div', 'vgp-alp-tbs', [bUp, bDown]), bPause].concat(bView ? [bView] : []));
      const capture = (node, ev) => {
        try {
          node.setPointerCapture(ev.pointerId);
        } catch {
          /* a pointer the browser no longer knows: no capture, the events still come */
        }
      };
      const hold = (btn, key) => {
        const on = (ev) => {
          ev.preventDefault();
          capture(btn, ev);
          held[key] = true;
          tapped[key] = true;
          btn.classList.add('on');
        };
        const off = () => {
          held[key] = false;
          btn.classList.remove('on');
        };
        btn.addEventListener('pointerdown', on);
        for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(e, off);
      };
      hold(bUp, 'action');
      hold(bDown, 'tuck');
      zone.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        capture(zone, ev);
        touch.id = ev.pointerId;
        touch.x0 = ev.clientX;
        touch.y0 = ev.clientY;
        touch.steer = 0;
        touch.weight = 0;
        touch.on = true;
        thumb.style.left = `${ev.clientX - zone.getBoundingClientRect().left}px`;
        thumb.style.top = `${ev.clientY - zone.getBoundingClientRect().top}px`;
        thumb.classList.add('on');
      });
      zone.addEventListener('pointermove', (ev) => {
        if (ev.pointerId !== touch.id) return;
        touch.steer = Math.max(-1, Math.min(1, (ev.clientX - touch.x0) / 60));
        // up and down: the weight (13.1), up is forward over the tips; 50 px is a full push, 10 px does nothing
        const dy = touch.y0 - ev.clientY;
        touch.weight = Math.max(-1, Math.min(1, (Math.abs(dy) < 10 ? 0 : dy - Math.sign(dy) * 10) / 40));
        thumb.style.setProperty('--dx', `${touch.steer * 60}px`);
        thumb.style.setProperty('--dy', `${-touch.weight * 50}px`);
      });
      const lift = (ev) => {
        if (ev.pointerId !== touch.id) return;
        touch.id = null;
        touch.on = false;
        touch.steer = 0;
        touch.weight = 0;
        thumb.classList.remove('on');
        thumb.style.setProperty('--dx', '0px');
        thumb.style.setProperty('--dy', '0px');
      };
      for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(e, lift);
      const node = el('div', 'vgp-alp-hud', [danger, lens, bal, pad, el('div', 'vgp-alp-top', [el('div', 'vgp-alp-clock', [time, el('div', 'vgp-alp-sub', [speed, el('span', '', ' km/h'), gate]), edge]), split]), title, msg, help]);
      vgp.ui()?.append(node);
      return { node, time, speed, gate, split, msg, help, bar, edge, lens, bUp, bal, balMark, balZone, danger };
    }

    // the disciplines: slalom, giant slalom and (Oslo 1952) the downhill; anything else is a giant slalom, as before
    const DISCS = ['sl', 'gs', 'dh'];
    const runTitle = (disc, runNo) => (disc === 'dh' ? t('dh') : `${t(disc)} · ${t(runNo === 2 ? 'run2' : 'run1')}`);

    // ---------- the slope with no run on it (the event's boards and opening shots) ----------
    /** Put up the slope of a course, with nobody on it. Resolves when it is up. */
    A.show = async (o = {}) => {
      const venue = o.venue || 'hafjell';
      const disc = DISCS.includes(o.disc) ? o.disc : 'gs';
      const runNo = o.run === 2 && disc !== 'dh' ? 2 : 1;
      await W.models();
      if (R) finishRun();
      const course = Course.course(venue, disc, runNo);
      const era = o.era || course.year || 1994;
      const easy = (o.difficulty || vgp.game?.settings?.difficulty) === 'easy';
      if (A.active && R0.slope && R0.slope.course === course && R0.slope.era === era && !!R0.slope.easy === easy) return R0.slope;
      const slope = W.build(course, { era, line: easy, title: o.title || runTitle(disc, runNo) });
      slope.era = era;
      slope.easy = easy;
      if (R0.slope) R0.slope.dispose();
      R0.slope = slope;
      if (!A.active) {
        R0.release = vgp.lockInput();
        W.enter(slope);
      } else W.swap(slope);
      A.active = true;
      R0.idle = null;
      film.set(era === 1952 ? 1 : 0); // the opening of a 1952 event: full strength
      return slope;
    };

    // ---------- a run ----------
    /** Start a run on the slope. Resolves with the result when the skier has stopped. */
    A.run = async (o = {}) => {
      const venue = o.venue || 'hafjell';
      const disc = DISCS.includes(o.disc) ? o.disc : 'gs';
      const runNo = o.run === 2 && disc !== 'dh' ? 2 : 1;
      const kit = o.kit || `${disc}${Course.VENUES[venue]?.year || 1994}`; // the skis of the venue's Games
      await W.models();
      if (R) finishRun();
      const course = Course.course(venue, disc, runNo);
      const era = o.era || (Phys.SKIS[kit]?.era === 1952 ? 1952 : course.year || 1994);
      const easy = (o.difficulty || vgp.game?.settings?.difficulty) === 'easy';
      const reuse = A.active && R0.slope && R0.slope.course === course && R0.slope.era === era && !!R0.slope.easy === easy;
      const slope = reuse ? R0.slope : W.build(course, { era, line: easy, title: o.title || runTitle(disc, runNo) });
      slope.era = era;
      slope.easy = easy;
      if (!reuse) {
        if (R0.slope) R0.slope.dispose();
        R0.slope = slope;
        if (!A.active) {
          R0.release = vgp.lockInput();
          W.enter(slope);
        } else {
          game.scene.add(slope.group);
          W.swap?.(slope);
        }
      }
      A.active = true;
      const skier = vgp.alpineSkier.create({ disc, era, paint: o.paint || '#c8102e', second: o.second || '#1b1b1b', helmet: o.helmet, bib: o.bib ?? 1, nation: o.nation || 'NOR' });
      slope.group.add(skier.group);
      // balance (13.1): the game takes 80 % of each push on easy, with a zone half again as wide; 60 % on normal (zone a quarter wider); 30 % on hard
      const diff = o.difficulty || vgp.game?.settings?.difficulty || 'normal';
      const help = diff === 'easy' ? 0.8 : diff === 'hard' ? 0.3 : 0.6;
      const race = new Course.Race(course, kit, { grip: easy ? 1.12 : 1, straddle: easy ? 0.3 : diff === 'hard' ? 0 : 0.15, help, zone: easy ? 1.5 : diff === 'hard' ? 1 : 1.25 });
      for (const k of Object.keys(held)) held[k] = false;
      return new Promise((resolve) => {
        R = {
          o,
          course,
          slope,
          skier,
          race,
          kit,
          tenths: era === 1952, // hand timing in 1952
          dh: disc === 'dh', // the downhill: the crouch, the pre-jump, the control gates (DOWNHILL.md)
          diff,
          resolve,
          acc: 0,
          steer: 0,
          phase: 'gate',
          endT: 0,
          pushT: 0,
          paused: false,
          panel: null,
          hud: null,
          cam: null,
          prevGate: 0,
        };
        // the scripted driver at the controls (testing: &auto=1, or o.auto)
        if (o.auto || A.testAuto) R.driver = new Course.Driver(course, kit, {});
        // the edge assist: the player picks the side and the moment, the driver's planner (kept to that side) sets
        // how hard the edge bites and when to skid. Without it a held key is a full edge or none, and no hand is
        // quick enough to ski the gates at racing speed that way (vikersund-gp/alpine/assist.mjs measures it).
        // `vgp.alpine.rawSteer = true` switches it off.
        else if (!A.rawSteer) {
          const as = Course.ASSIST?.[kit] || Course.ASSIST?.[disc] || {};
          R.assist = new Course.Driver(course, kit, as);
          R.mix = as.mix ?? 1;
        }
        A.current = R;
        R.hud = makeHud(R);
        R.best = bestOf(course, kit);
        slope.setScore(['--.--']);
        slope.tracks.clear();
        snd.start();
        snd.beeps(R.tenths);
        R.view = 'chase';
        R.rec = R.tenths ? [] : null;
        film.set(R.tenths ? 0.25 : 0);
        frame(0);
      });
    };
    const R0 = { slope: null, release: null };

    function finishRun() {
      if (!R) return;
      snd.quiet();
      R.hud?.node.remove();
      R.replayNode?.remove();
      R.panel?.remove();
      // a run that ends while it is paused (the page was hidden, or the event moved on) takes its pause sheet with it:
      // left behind, the sheet covered the menu with two buttons that had no run to act on
      R.pauseNode?.remove();
      R.pauseNode = null;
      if (R.paused) snd.pause(false);
      R.skier.dispose();
      R = null;
    }
    /** No pause sheet may outlive its run. */
    const clearPause = () => document.querySelectorAll('.vgp-alp-pause').forEach((n) => n.remove());

    /** Out of the alpine world at once: the jumping world back as it was. */
    A.leave = () => {
      if (R) {
        const r = R;
        finishRun();
        if (r.race.state !== 'finished' && r.race.state !== 'out') r.resolve({ status: 'dnf', time: null, splits: r.race.splits.slice(), why: 'left' });
        else r.resolve(r.race.result());
      }
      clearPause();
      if (!A.active) return;
      A.active = false;
      snd.stop();
      film.off();
      W.leave();
      R0.slope = null;
      R0.release?.();
      R0.release = null;
      for (const k of Object.keys(held)) held[k] = false;
    };

    A.reloadModels = async () => {
      await W.models(true);
      if (!R) return;
      // rebuild what is on screen with the new parts, and carry on where the run was
      const r = R;
      const slope = W.build(r.course, { era: r.slope.era, title: r.o.title || runTitle(r.course.disc, r.course.run) });
      slope.era = r.slope.era;
      r.slope.dispose();
      W.swap(slope);
      R0.slope = slope;
      r.slope = slope;
      r.skier.dispose();
      r.skier = vgp.alpineSkier.create({ disc: r.course.disc, era: slope.era, paint: r.o.paint || '#c8102e', second: r.o.second || '#1b1b1b', helmet: r.o.helmet, bib: r.o.bib ?? 1, nation: r.o.nation || 'NOR' });
      slope.group.add(r.skier.group);
    };

    // ---------- pause ----------
    function togglePause() {
      if (!R) return clearPause();
      if (R.paused) {
        R.paused = false;
        snd.pause(false);
        R.pauseNode?.remove();
        R.pauseNode = null;
        return;
      }
      R.paused = true;
      snd.pause(true);
      for (const k of Object.keys(held)) held[k] = false;
      const keep = el('button', 'mb-btn primary', [el('span', '', t('keepOn')), el('kbd', 'kb-only', 'Esc')], { type: 'button', onclick: () => togglePause() });
      const quit = el('button', 'mb-btn ghost', t('leave'), { type: 'button', onclick: () => leaveRun() });
      const btns = [keep, quit];
      // 1952: the old film look can be switched off (it is always off with reduced motion)
      if (R.tenths && !reduced) {
        const filmBtn = el('button', 'mb-btn ghost', '', { type: 'button' });
        const label = () => (filmBtn.textContent = t(vgp.store.get('alpine.v1', {}).film === false ? 'filmOff' : 'filmOn'));
        filmBtn.onclick = () => {
          const all = vgp.store.get('alpine.v1', { best: {} });
          all.film = all.film === false;
          vgp.store.set('alpine.v1', all);
          label();
          film.set(R?.replay ? 1 : 0.25);
        };
        label();
        btns.push(filmBtn);
      }
      R.pauseNode = el('div', 'vgp-alp-pause', [el('div', 'vgp-alp-card', [el('h2', '', t('paused')), el('div', 'vgp-alp-btns', btns)])]);
      vgp.ui()?.append(R.pauseNode);
      keep.focus({ preventScroll: true });
    }
    /** Leave from the pause: the run ends as 'left'; the caller decides what comes next. */
    function leaveRun() {
      if (!R) return clearPause();
      const r = R;
      r.pauseNode?.remove();
      finishRun();
      r.resolve({ status: 'dnf', time: null, splits: r.race.splits.slice(), why: 'left' });
      if (r.o.test) A.leave();
    }

    // ---------- every frame ----------
    const DT = Phys.DT;
    vgp.beforeRender((dt) => {
      if (!A.active) return;
      if (vgp.director?.busy) return;
      frame(dt);
    });

    function frame(dt) {
      film.tick(dt);
      if (!R) {
        if (R0.slope) {
          R0.slope.update(dt);
          idleCamera(R0.slope, dt);
        }
        return;
      }
      const r = R;
      if (r.replay) return replayFrame(r, dt);
      const race = r.race;
      const p = race.phys;
      if (!r.paused) {
        // the edge from keys ramps: 0 to full in 0.25 s, back to flat in 0.15 s, straight through to the other side
        // (`r.key` is the hand's own edge; `r.steer` is what reaches the skis, after the assist)
        if (touch.on) r.key = touch.steer; // the thumb gives the edge directly
        else {
          const want = (held.right || tapped.right ? 1 : 0) - (held.left || tapped.left ? 1 : 0);
          const up = want !== 0 && Math.sign(want) === Math.sign(r.key || want);
          const rate = up ? 4 : 1 / 0.15;
          r.key = (r.key || 0) + Math.max(-rate * dt, Math.min(rate * dt, want - (r.key || 0)));
        }
        r.steer = r.key;
        // half a second of slow motion as the clock stops
        let sim = dt;
        if (r.slow > 0) {
          r.slow -= dt;
          sim = dt * 0.3;
        }
        r.acc = Math.min(r.acc + sim, DT * 8);
        while (r.acc >= DT) {
          r.acc -= DT;
          // the weight: held keys push at a steady rate; a tap pushes for 0.12 s; the thumb gives it directly
          if (tapped.fwd) r.wTap = 0.12;
          if (tapped.back) r.wTap = -0.12;
          let weight = touch.on ? touch.weight : (held.fwd ? 1 : 0) - (held.back ? 1 : 0);
          if (!weight && r.wTap) weight = Math.sign(r.wTap);
          if (r.wTap) r.wTap = Math.sign(r.wTap) * Math.max(0, Math.abs(r.wTap) - DT);
          r.weight = weight;
          // for testing: `vgp.alpine.ownWeight = true` lets the driver steer while the weight comes from the keys
          const di = r.driver ? r.driver.input(race) : null;
          let inp = di ? (A.ownWeight ? Object.assign({}, di, { weight }) : di) : { steer: r.steer, tuck: held.tuck || !!tapped.tuck, action: held.action || !!tapped.action, weight };
          // the downhill's pre-jump (3.2): letting go of the crouch, or pressing the weight back, just before a crest
          if (r.dh && !di) inp.prejump = prejumpFor(r, inp, weight);
          // past the start and its pole pushes, the assist turns the held side into an edge
          if (!di && r.assist && race.state === 'run' && !(race.pushes < 3 && p.x < 15)) {
            const side = touch.on ? (Math.abs(touch.steer) < 0.2 ? 0 : Math.sign(touch.steer)) : (held.right || tapped.right ? 1 : 0) - (held.left || tapped.left ? 1 : 0);
            r.assist.hands = { side, skid: inp.action };
            const a = r.assist.input(race);
            // `mix`: how much of the edge is the assist's (1 in slalom; half in giant slalom, where a hand keeps up)
            r.steer = r.key + (a.steer - r.key) * r.mix;
            inp = { steer: r.steer, tuck: inp.tuck && !a.action, action: a.action, weight, prejump: inp.prejump };
          }
          race.step(inp);
          for (const k of Object.keys(tapped)) tapped[k] = false;
          for (const ev of race.events) onEvent(r, ev);
          if (race.state === 'finished' || race.state === 'out') r.endT += DT;
        }
        // the count before the start: the beeps as three lights (1994), the starter's words (1952)
        if (race.state === 'start') {
          const i = race.pre >= race.goAt - 1e-6 ? 2 : race.pre >= race.goAt - 0.5 ? 1 : 0;
          if (r.countI !== i) {
            r.countI = i;
            r.hud.msg.textContent = r.tenths ? t('count52')[i] : ['●', '● ●', '● ● ●'][i];
            r.hud.msg.className = `vgp-alp-msg show count${i === 2 ? ' go' : ''}`;
          }
        }
        if (r.msgHide > 0) {
          r.msgHide -= dt;
          if (r.msgHide <= 0) r.hud.msg.classList.remove('show');
        }
        if (race.state === 'run' && r.phase === 'gate') r.phase = 'run';
        if (race.state === 'finished') r.phase = 'finished';
        if (race.state === 'out') r.phase = 'out';
        if (r.pushT > 0) r.pushT = Math.max(0, r.pushT - dt / 0.45);
      }
      // the arm that clears a slalom pole: the next turning pole close ahead, on the skier's inside
      let block = 0;
      const g = race.course.gates[race.next];
      if (g && race.course.disc === 'sl' && r.phase === 'run') {
        const ahead = g.x - p.x, m = (p.z - g.z) * g.side;
        if (ahead > 0 && ahead < 2.2 && m > -0.2 && m < 1.0) block = -g.side;
      }
      // the lunge for the finish beam: in over the last 5 m, held 4 m past the line, then up again
      const toLine = race.course.finishX - p.x;
      const lunge = p.fallen || (r.phase !== 'run' && r.phase !== 'finished') ? 0 : toLine > 5 ? 0 : toLine > 0 ? 1 - toLine / 5 : toLine > -4 ? 1 : Math.max(0, 1 + (toLine + 4) / 6);
      const move = r.pushT > 0 ? { kind: r.startKind || 'pole', k: 1 - r.pushT, side: r.skateSide || 1 } : null;
      const info = { phase: r.phase === 'gate' ? 'gate' : r.phase, ground: race.course.hill, dt, push: r.pushT, block, lunge, move };
      r.skier.pose(p, info);
      bendSkier(r, p);
      // 1952: every frame of the run is kept for the replay
      if (r.rec && !r.paused && dt > 0 && r.phase !== 'gate' && r.rec.length < 20000) r.rec.push({ dt, s: snap(p), phase: info.phase, push: r.pushT, block, lunge, move });
      if (!r.paused) {
        r.slope.update(dt, p);
        snowFx(r, dt);
      }
      W.sunOn(p.x, p.y, p.z);
      hud(r);
      r.slope.gates?.mark?.(race.state === 'finished' || race.state === 'out' ? -9 : race.next, r.paused ? 0 : dt);
      snd.update(r, p, r.paused ? 0 : dt);
      if (r.view === 'spec' && r.phase !== 'gate') spectatorCamera(r, p, r.paused ? 0 : dt);
      else cameraFor(r, r.paused ? 0 : dt);
      if ((r.phase === 'finished' || r.phase === 'out') && r.endT > (r.phase === 'out' ? 1.8 : 2.2) && !r.done) {
        r.done = true;
        const res = race.result();
        if (res.status === 'ok') saveBest(r, res);
        // 1952: the replay from the rope before the boards (12.3, item 7); Space or a tap skips it
        if (r.rec && r.rec.length > 30 && !A.noReplay) return startReplay(r, res);
        endRun(r, res);
      }
    }
    /** The downhill's pre-jump from the hands: the crouch let go, or the weight pressed back (a new press). On easy the
     * game does it for a player who is in the crouch 0.3 s before a crest. */
    function prejumpFor(r, inp, weight) {
      const p = r.race.phys;
      const tuck = !!inp.tuck, back = weight < -0.5;
      let go = (r.wasTuck && !tuck) || (back && !r.wasBack);
      r.wasTuck = tuck;
      r.wasBack = back;
      if (r.diff === 'easy' && !p.air && p.stance > 0.5 && r.race.state === 'run') {
        const crests = r.course.hill.crests || [];
        const c = crests.find((q) => q.x > p.x - 1 && q.x < p.x + 40);
        if (c && r.easyCrest !== c && Course.takeoffIn(r.course.hill, p.x, p.z, p.speed, 0.5) < 0.3) {
          r.easyCrest = c;
          go = true;
        }
      }
      return go;
    }
    function endRun(r, res) {
      if (r.o.test) showTestPanel(r, res);
      r.resolve(res);
    }

    // ---------- the replay (1952) ----------
    const SNAP = ['x', 'y', 'z', 'psi', 'phi', 'theta', 'delta', 'speed', 'air', 'fallen', 'stance', 'load', 'pivot', 'stumbleT', 'vx', 'vz', 'use', 'bal', 'balZ', 'balOn', 'rough'];
    function snap(p) {
      const o = {};
      for (const k of SNAP) o[k] = p[k];
      return o;
    }
    function startReplay(r, res) {
      r.replay = { i: 0, acc: 0, res, rate: 1.5 };
      if (r.dh) {
        // not the whole run (it would take 100 s): the five crests and the finish, about 25 s (5.2)
        const ranges = [];
        const spans = (r.course.hill.crests || []).map((q) => [q.x - 70, q.to + 45]).concat([[r.course.finishX - 90, Infinity]]);
        for (const [a, b] of spans) {
          const i0 = r.rec.findIndex((f) => f.s.x >= a);
          if (i0 < 0) continue;
          let i1 = r.rec.findIndex((f, i) => i > i0 && f.s.x > b);
          if (i1 < 0) i1 = r.rec.length - 1;
          if (i1 > i0) ranges.push([i0, i1]);
        }
        if (ranges.length) {
          // played a little fast, so the six stretches come to about 25 s
          const span = ranges.reduce((a, [i0, i1]) => a + r.rec.slice(i0, i1).reduce((b, f) => b + f.dt, 0), 0);
          Object.assign(r.replay, { ranges, k: 0, i: ranges[0][0], rate: Math.max(1, span / 25) });
        }
      }
      r.view = 'spec';
      r.spec = null;
      r.slope.tracks.clear();
      for (const k of Object.keys(tapped)) tapped[k] = false;
      r.hud.node.style.display = 'none';
      const skip = () => {
        if (r.replay) r.replay.skip = true;
      };
      r.replayNode = el('div', 'vgp-alp-replay', [el('b', '', t('replay')), el('span', '', t('skip'))]);
      r.replayNode.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        skip();
      });
      vgp.ui()?.append(r.replayNode);
      film.set(1);
    }
    function replayFrame(r, dt) {
      const R_ = r.replay;
      if (!r.paused) {
        if (tapped.action) R_.skip = true;
        for (const k of Object.keys(tapped)) tapped[k] = false;
        R_.acc += dt * R_.rate;
        while (R_.i < r.rec.length - 1 && R_.acc >= r.rec[R_.i].dt) {
          R_.acc -= r.rec[R_.i].dt;
          R_.i++;
          // the downhill: from the end of one stretch to the start of the next
          if (R_.ranges && R_.i > R_.ranges[R_.k][1]) {
            R_.k++;
            if (R_.k >= R_.ranges.length) {
              R_.i = r.rec.length - 1;
              break;
            }
            R_.i = R_.ranges[R_.k][0];
            r.slope.tracks.clear();
          }
        }
      }
      const f = r.rec[R_.i];
      const sdt = r.paused ? 0 : dt * R_.rate;
      r.skier.pose(f.s, { phase: f.phase, ground: r.course.hill, dt: sdt, push: f.push, block: f.block, lunge: f.lunge, move: f.move });
      bendSkier(r, f.s);
      if (!r.paused) {
        r.slope.update(sdt, f.s);
        snowFx(r, sdt, f.s, f.phase);
      }
      W.sunOn(f.s.x, f.s.y, f.s.z);
      snd.update(r, f.s, r.paused ? 0 : sdt);
      spectatorCamera(r, f.s, r.paused ? 0 : dt);
      if (R_.skip || R_.i >= r.rec.length - 1) {
        const res = R_.res;
        r.replay = null;
        r.replayNode?.remove();
        r.replayNode = null;
        r.hud.node.style.display = '';
        r.view = 'chase';
        film.set(0.25);
        // the skier back where the run ended
        r.skier.pose(r.race.phys, { phase: r.phase, ground: r.course.hill, dt: 1 });
        bendSkier(r, r.race.phys);
        endRun(r, res);
      }
    }
    function toggleView(r) {
      if (!r.tenths || r.replay) return;
      r.view = r.view === 'spec' ? 'chase' : 'spec';
      r.spec = null;
      if (r.cam) r.cam.reset = true;
      if (r.view === 'chase') camera.rotation.z = 0;
    }

    /** What the board says when a run ends early. A skier who comes to a stop has not fallen: he did not finish. */
    const outText = (why, detail) => t(why === 'missed' ? 'missed' : why === 'straddle' ? 'straddle' : why === 'left' ? 'left' : detail === 'stopped' || detail === 'trees' || detail === 'deep' ? 'dnf' : 'fall');

    function onEvent(r, ev) {
      const p = r.race.phys;
      const slope = r.slope;
      switch (ev.type) {
        case 'wand': {
          // a start on the beep (5.1): a word for it
          const q = ev.quality || 0;
          if (q >= 0.3 && !r.driver) {
            r.hud.msg.textContent = t(q >= 0.8 ? 'perfectStart' : 'goodStart');
            r.hud.msg.className = 'vgp-alp-msg show ok start';
          } else r.hud.msg.className = 'vgp-alp-msg';
          r.msgHide = 1.4;
          r.startKind = r.tenths ? 'pole' : 'kick';
          r.pushN = 0;
        }
          slope.start.wand && (slope.start.wand.rotation.y = 0);
          r.wandOpen = 0.001;
          r.pushT = 1;
          r.hud.help.classList.add('gone');
          r.hud.bUp.textContent = t('pivot');
          snd.wand();
          break;
        case 'push':
          r.pushT = 1;
          // 1994: two double-pole pushes after the kick, then a skating stroke; 1952: one pole push, then skating
          r.pushN = (r.pushN || 0) + 1;
          r.startKind = (r.tenths ? r.pushN >= 1 : r.pushN >= 3) ? 'skate' : 'pole';
          r.skateSide = r.pushN % 2 ? 1 : -1;
          break;
        case 'stumble':
          buzz(120);
          r.kick = Math.max(r.kick || 0, 0.06);
          break;
        case 'land':
          r.kick = Math.max(r.kick || 0, Math.min(0.12, (ev.speed || 2) * 0.025));
          snowBurst(r, Math.min(1.5, 0.5 + (ev.speed || 2) * 0.2));
          // the downhill: a thud and a jolt as he comes down off a crest
          if (r.dh && (ev.speed || 0) > 1) {
            snd.land(Math.min(1, (ev.speed || 0) / 4));
            buzz(Math.round(20 + 15 * (ev.speed || 0)));
          }
          break;
        case 'prejump':
          // timed: the word for a second (3.2); nothing when it was not
          r.hud.msg.textContent = t('prejump');
          r.hud.msg.className = 'vgp-alp-msg show ok start';
          r.msgHide = 1;
          break;
        case 'deep':
          r.hud.msg.textContent = t('deep');
          r.hud.msg.className = 'vgp-alp-msg show bad start';
          r.msgHide = 1.2;
          snowBurst(r, 1.4);
          break;
        case 'pole':
        case 'panel': {
          const g = r.course.gates[ev.gate];
          if (g.kind === 'control') {
            // a control gate's flag: rigid poles that barely give; the body against one is a knock (3.4)
            const zf = ev.flag ? g.z + g.width : g.z;
            if (Math.abs(p.z - zf) < 1.2) {
              slope.gates.hit(ev.gate * 2 + (ev.flag ? 1 : 0), p.vx, p.vz, ev.hard ? 1 : 0.4);
              snd.flap();
              if (ev.hard) {
                snd.clack(true);
                buzz(80);
              }
              r.kick = Math.max(r.kick || 0, ev.hard ? 0.1 : 0.02);
            }
            break;
          }
          const margin = ev.type === 'pole' ? 0.9 : 0.8;
          const gm = (p.z - g.z) * g.side;
          if (gm < margin) {
            slope.gates.hit(ev.gate * 2, p.vx, p.vz - g.side * 2 * p.speed * 0.2, ev.type === 'pole' ? 1 : 0.6);
            if (ev.type === 'pole') snd.clack(ev.hard);
            else snd.flap();
            buzz(ev.hard ? 60 : 25);
            r.kick = Math.max(r.kick || 0, ev.hard ? 0.08 : 0.025);
            // snow over the lens when the skier passes close
            if (gm < 0.5) {
              r.hud.lens.classList.remove('hit');
              void r.hud.lens.offsetWidth;
              r.hud.lens.classList.add('hit');
            }
          }
          break;
        }
        case 'split': {
          const b = r.best?.splits?.[ev.n];
          const diff = b != null ? ev.t - b : null;
          r.hud.split.textContent = `${t('split')} ${ev.n + 1}  ${fmt(ev.t, r.tenths)}${diff != null ? `  ${diff <= 0 ? '−' : '+'}${fmt(Math.abs(diff), r.tenths)}` : ''}`;
          r.hud.split.className = `vgp-alp-split show${diff == null ? '' : diff <= 0 ? ' good' : ' bad'}`;
          clearTimeout(r.splitHide);
          r.splitHide = setTimeout(() => r.hud?.split.classList.remove('show'), 3000);
          break;
        }
        case 'finish':
          r.hud.msg.textContent = fmt(ev.t, r.tenths);
          r.hud.msg.className = 'vgp-alp-msg show ok';
          r.slow = 0.5;
          snd.bell(r.tenths);
          slope.setScore([fmt(ev.t, r.tenths), r.o.name || '', r.o.nation || '']);
          break;
        case 'out': {
          r.hud.msg.textContent = outText(ev.why, ev.detail);
          r.hud.msg.className = 'vgp-alp-msg show bad';
          if (ev.why === 'fall') {
            snd.thud();
            buzz(200);
          } else snd.whistle();
          if (ev.why !== 'fall') slope.gates.hit((ev.gate ?? r.race.next) * 2, p.vx, p.vz, 0.4);
          break;
        }
      }
    }

    function hud(r) {
      const race = r.race;
      const h = r.hud;
      const tm = race.state === 'start' ? 0 : race.state === 'finished' ? race.time : race.t;
      h.time.textContent = fmt(tm, r.tenths);
      h.speed.textContent = String(Math.round(race.phys.speed * 3.6));
      const p = race.phys;
      const use = Math.min(1, p.use || 0);
      const skid = Math.abs(Math.sin(p.delta || 0)) > 0.14; // 8° of slip: a real skid, not the steered turn of the old skis
      h.bar.style.width = `${Math.round(use * 100)}%`;
      h.edge.classList.toggle('skid', skid && p.speed > 3);
      // the balance bar: the track is ±1.8 zones (beyond that he falls at once); green zone, yellow at its edge, red out
      if (p.balOn || race.state === 'start') {
        const span = 1.8 * (p.balZoneK || 1);
        const zw = Math.min(1, p.balZ / span);
        const a = Math.abs(p.bal) / p.balZ;
        h.balZone.style.width = `${(zw * 100).toFixed(1)}%`;
        h.balMark.style.left = `${(50 + Math.max(-1, Math.min(1, p.bal / span)) * 50).toFixed(1)}%`;
        h.bal.className = `vgp-alp-bal ${a > 1 ? 'out' : a > 0.8 ? 'edge' : ''}`;
        // the red shimmer: from three quarters of the way to the zone's edge, full a quarter beyond it, and in a stumble
        const near = p.fallen || race.state !== 'run' ? 0 : Math.max(p.stumbleT > 0 ? 1 : 0, Math.min(1, (a - 0.75) / 0.5));
        r.danger = (r.danger || 0) + (near - (r.danger || 0)) * (near > (r.danger || 0) ? 0.35 : 0.08);
        h.danger.style.opacity = r.danger < 0.02 ? '0' : r.danger.toFixed(2);
      } else {
        h.bal.className = 'vgp-alp-bal gone';
        h.danger.style.opacity = '0';
        r.danger = 0;
      }
      h.gate.textContent = `  ·  ${t('gate')} ${Math.min(race.next + (race.state === 'finished' ? 0 : 1), r.course.gates.length)} ${t('of')} ${r.course.gates.length}`;
      // the wand swings open once the skier is through it: the bar turns on its hinge post (round y) towards the slope
      if (r.wandOpen != null && r.slope.start.wand) {
        r.wandOpen = Math.min(1, r.wandOpen + 0.08);
        r.slope.start.wand.rotation.y = r.wandOpen * 1.4;
      }
    }

    // ---------- snow in the air and tracks in the snow ----------
    function snowFx(r, dt, p = r.race.phys, phase = r.phase) {
      if (phase === 'gate' || p.speed < 1 || dt <= 0) return;
      const cp = Math.cos(p.psi), sp = Math.sin(p.psi);
      const rx = -sp, rz = cp; // the skier's right, on the map
      const stance = 0.25 + 0.35 * Math.min(1, Math.abs(p.theta) / 60);
      const slip = Math.abs(Math.sin(p.delta || 0));
      if (!p.air) {
        for (let i = 0; i < 2; i++) {
          const side = i ? 1 : -1;
          const x = p.x + rx * side * stance * 0.5, z = p.z + rz * side * stance * 0.5;
          const w = p.fallen ? 0.6 : 0.05 + Math.min(r.tenths ? 0.16 : 0.5, slip * p.speed * 0.05);
          r.slope.tracks.mark(i, x, r.course.hill.h(x, z), z, cp, sp, w, (p.fallen ? 0.4 : Math.min(1, 0.5 + slip * 3)) * (r.tenths ? 0.45 : 1)); // loose 1952 snow: a faint smear
        }
      }
      if (p.air) return;
      // spray: from the outside ski's tail, thrown out of the turn; a lot more in a skid or a fall
      const turn = Math.sign(p.phi) || 1;
      const amount = p.speed * (Math.min(1, Math.abs(p.phi) / 45) * 0.5 * Math.min(2, p.load || 1) + slip * 6 + (p.fallen ? 3 : 0) + (phase !== 'run' ? 1.5 : 0));
      r.sprayAcc = (r.sprayAcc || 0) + amount * dt * 3;
      const n = Math.floor(r.sprayAcc);
      if (n <= 0) return;
      r.sprayAcc -= n;
      const side = -turn;
      const x = p.x + rx * side * stance * 0.5 - cp * 0.7, z = p.z + rz * side * stance * 0.5 - sp * 0.7;
      const out = 1 + slip * p.speed * 0.25 + Math.abs(p.phi) / 40;
      r.slope.spray.emit(Math.min(n, 30), x, r.course.hill.h(x, z) + 0.05, z, p.vx * 0.45 + rx * side * out, 0.8 + slip * 2, p.vz * 0.45 + rz * side * out, 0.6 + slip * 1.5, 0.1 + slip * 0.25, 0.5 + slip * 0.6);
      // 1952: a cloud as tall as the skier at every hard turn, hanging after he has gone (12.3, item 4)
      if (r.tenths) {
        const hard = slip * p.speed * Math.min(2.2, p.load || 1);
        r.plumeAcc = (r.plumeAcc || 0) + Math.max(0, hard - 1.2) * dt * 5;
        const m = Math.floor(r.plumeAcc);
        if (m > 0) {
          r.plumeAcc -= m;
          // as tall as the skier, as in the film: thrown up hard, slowed by the air, hanging
          r.slope.spray.emit(Math.min(m, 18), x, r.course.hill.h(x, z) + 0.2, z, p.vx * 0.3 + rx * side * out * 0.6, 3.2 + slip * 3.2, p.vz * 0.3 + rz * side * out * 0.6, 0.9 + slip, 0.55 + slip * 0.6, 1.6 + slip, 1.5, 1.1);
        }
        // on the wall (13.3): loose snow set off by each turn slides on down the slope
        const ang = r.course.hill.angle(p.x);
        if (ang > 27 && hard > 1) {
          r.slideAcc = (r.slideAcc || 0) + hard * dt * 3;
          const k = Math.floor(r.slideAcc);
          if (k > 0) {
            r.slideAcc -= k;
            const v = 2 + Math.random() * 2.5, tn = Math.tan(ang * RAD);
            r.slope.spray.emit(Math.min(k, 8), x, r.course.hill.h(x, z) + 0.06, z, v, -v * tn, (Math.random() - 0.5) * 1.2, 0.25, 0.22, 2.2, 0, 0.5);
          }
        }
      }
    }
    /** A burst of snow all round the skis: a landing, a hop turn. */
    function snowBurst(r, strength = 1) {
      const p = r.race.phys;
      const y = r.course.hill.h(p.x, p.z) + 0.1;
      r.slope.spray.emit(Math.round(18 * strength), p.x, y, p.z, p.vx * 0.35, 1.4 * strength, p.vz * 0.35, 1.6 * strength, 0.35, 1.0, 2.2, 0.9);
    }

    // the player's best time and splits on each course (storage vgp.alpine.v1)
    const keyOf = (course, kit) => `${course.key || `${course.venue}/${course.disc}/${course.run}`}/${kit}`;
    function bestOf(course, kit) {
      return vgp.store.get('alpine.v1', { best: {} }).best[keyOf(course, kit)] || null;
    }
    function saveBest(r, res) {
      const all = vgp.store.get('alpine.v1', { best: {} });
      const k = keyOf(r.course, r.kit);
      const old = all.best[k];
      if (!old || res.time < old.time) {
        all.best[k] = { time: res.time, splits: res.splits };
        vgp.store.set('alpine.v1', all);
      }
    }

    // ---------- the camera ----------
    // The spectator's view (12.3, item 7): the film's own camera at the rope, at four or five places down the course,
    // at head height behind the rope, with another spectator's head close in front. It pans with the skier and cuts to
    // the next place as he passes.
    let headGeo = null;
    function spectatorSpots(slope) {
      if (slope.specSpots) return slope.specSpots;
      const c = slope.course, h = c.hill, edge = c.width / 2;
      const spots = [];
      if (c.disc === 'dh') {
        // the downhill: behind the fence below each crest, and beside the finish (DOWNHILL.md 5.2, the replay)
        (h.crests || []).forEach((q, i) => {
          // on the bank behind the fence, far enough below the lip to see him come over it and land
          const x = q.to + 40, side = i % 2 ? 1 : -1, z = side * (h.widthAt(x) / 2 + 4);
          spots.push({ x, z, side, y: slope.heightAt(x, z) + 2.8, wide: true });
        });
        const x = c.finishX - 25, z = -(h.widthAt(x) / 2 + 4.5);
        spots.push({ x, z, side: -1, y: slope.heightAt(x, z) + 1.62 });
        slope.specSpots = spots;
        return spots;
      }
      const xs = [0, 1, 2, 3, 4].map((i) => c.finishX * (0.09 + 0.2 * i));
      // one place in the hollow below the wall, looking straight up it (13.3)
      if (h.wall) {
        let k = 0;
        xs.forEach((x, i) => Math.abs(x - h.wall.x1) < Math.abs(xs[k] - h.wall.x1) && (k = i));
        xs[k] = h.wall.x1 + 10;
        xs.sort((a, b) => a - b);
      }
      xs.forEach((x, i) => {
        const side = i % 2 ? 1 : -1;
        const z = side * (edge + 0.75);
        spots.push({ x, z, side, y: h.h(x, z) + 1.62 });
      });
      // a spectator just in front of each place, up the hill and on the crowd's side, so his back and hat stand in the
      // corner of the picture as the skier comes down
      if (!headGeo) headGeo = W.partGeometry(W.part('crowd52a'), W.lin('#26221f'), W.lin('#1c1a18'));
      const mat = W.lambert();
      for (const s of spots) {
        const m = new W.T.Mesh(headGeo, mat);
        const hx = s.x - 1.25, hz = s.z + s.side * 0.45;
        m.position.set(hx, h.h(hx, hz) - 0.02, hz);
        m.rotation.y = s.side < 0 ? -Math.PI / 2 - 0.5 : Math.PI / 2 + 0.5;
        m.scale.setScalar(0.97);
        slope.group.add(m);
        W.warpRigid(m, h);
      }
      slope.specSpots = spots;
      return spots;
    }
    function spectatorCamera(r, p, dt) {
      const spots = spectatorSpots(r.slope);
      // the place he has not yet passed (by 8 m); the last one keeps him to the finish
      let i = spots.findIndex((s) => p.x < s.x + 8);
      if (i < 0) i = spots.length - 1;
      const s = spots[i];
      const cut = !r.spec || r.spec.i !== i;
      if (cut) r.spec = { i, lx: p.x, ly: p.y + 0.9, lz: p.z, t: 0 };
      const S = r.spec;
      S.t += dt;
      // the cameraman pans after him, a moment late
      const k = Math.min(1, dt * 4.5);
      S.lx += (p.x - S.lx) * k;
      S.ly += (p.y + 0.9 - S.ly) * k;
      S.lz += (p.z - S.lz) * k;
      const sway = reduced ? 0 : Math.sin(S.t * 1.7) * 0.012 + Math.sin(S.t * 4.1) * 0.006;
      aim(r.course.hill, s.x, s.y + sway, s.z, S.lx, S.ly + sway * 4, S.lz);
      // a long lens: the skier fills about a third of the picture's height wherever he is, as in the film
      const d = Math.hypot(p.x - s.x, p.z - s.z, p.y + 0.9 - s.y);
      const fov = Math.max(s.wide ? 20 : 9, Math.min(52, (2 * Math.atan((s.wide ? 6 : 2.7) / Math.max(1, d)) * 180) / Math.PI)) * (camera.aspect < 1 ? 1.5 : 1);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
    /** The opening of a 1952 event: cut from place to place along the rope, each looking up the course. */
    function openingCamera(slope, dt) {
      const spots = spectatorSpots(slope);
      const I = R0.idle;
      const n = Math.floor(I.t / 3.6) % spots.length;
      const s = spots[spots.length - 1 - n];
      const u = (I.t % 3.6) / 3.6;
      const h = slope.course.hill;
      const lx = Math.max(0, s.x - 40 + u * 10), lz = s.z * 0.2;
      aim(h, s.x, s.y, s.z, lx, h.h(lx, lz) + 1.2, lz);
      const fov = 36 + (camera.aspect < 1 ? 12 : 0);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      W.sunOn(s.x, s.y, s.z);
    }
    /** With no run on the slope: from the finish area, up the whole piste, drifting slowly. */
    /** The downhill's opening: three shots, the start on the summit with the lake below, the plunge into the forest from
     * the bank, the finish from the lake side (DOWNHILL.md 5.2). */
    function openingDH(slope, dt) {
      const c = slope.course, h = c.hill, fx = c.finishX, I = R0.idle;
      const n = Math.floor(I.t / 4.5) % 3, u = (I.t % 4.5) / 4.5;
      const crest = (h.crests || [])[2] || { x: fx * 0.47, to: fx * 0.47 };
      let p, l;
      if (n === 0) {
        p = [-10 + u * 4, h.h(0, 0) + 3.2, 7];
        l = [260, h.h(260, 0) - 20, -10 + u * 10];
      } else if (n === 1) {
        const x = crest.to + 28, z = h.widthAt(x) / 2 + 7;
        p = [x, slope.heightAt(x, z) + 3.5, z];
        l = [crest.x - 30 + u * 20, h.h(crest.x - 20, 0) + 1, 0];
      } else {
        const x = fx + 70, z = -22;
        p = [x - u * 6, slope.heightAt(x, z) + 3, z];
        l = [fx - 120, h.h(fx - 120, 0) + 4, 0];
      }
      slope.viewX = n === 0 ? 0 : n === 1 ? crest.x - 60 : fx - 200;
      aim(h, p[0], p[1], p[2], l[0], l[1], l[2]);
      const fov = 44 + (camera.aspect < 1 ? 12 : 0);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      W.sunOn(p[0], p[1], p[2]);
    }
    function idleCamera(slope, dt) {
      if (slope.course.disc === 'dh') {
        if (!R0.idle) R0.idle = { t: 0 };
        R0.idle.t += dt;
        return openingDH(slope, dt);
      }
      if (slope.era === 1952 && slope.course.disc === 'sl') {
        if (!R0.idle) R0.idle = { t: 0 };
        R0.idle.t += dt;
        return openingCamera(slope, dt);
      }
      const c = slope.course, h = c.hill;
      const fx = c.finishX;
      if (!R0.idle) R0.idle = { t: 0 };
      R0.idle.t += dt;
      const sway = Math.sin(R0.idle.t * 0.08) * 6;
      const x = fx + 34, z = -10 + sway;
      const lx = fx * 0.45;
      aim(h, x, h.h(fx, 0) + 7, z, lx, h.h(lx, 0) + 8, 0);
      const fov = 46 + (camera.aspect < 1 ? 14 : 0);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      W.sunOn(fx * 0.8, h.h(fx * 0.8, 0), 0);
    }

    // Behind and above the skier, low and close (5.4, 5.5): it follows the course more than the skier, opens its view
    // with speed and leans into the turns.
    const v3 = new Vector3();
    // the bends (13.2): the cameras work in the course's own frame, and are put into the world here
    const wa = [0, 0], wb = [0, 0];
    function aim(hill, px, py, pz, lx, ly, lz) {
      W.bend(hill, px, pz, wa);
      W.bend(hill, lx, lz, wb);
      camera.position.set(wa[0], py, wa[1]);
      camera.up.set(0, 1, 0);
      camera.lookAt(v3.set(wb[0], ly, wb[1]));
    }
    /** The skier is posed in the course's frame; his group turns and moves him into the world as a whole. */
    function bendSkier(r, s) {
      const h = r.course.hill, g = r.skier.group;
      if (!h.bends?.length) return;
      const t = h.theta(s.x), c = Math.cos(t), sn = Math.sin(t);
      h.warp(s.x, s.z, wa);
      g.matrixAutoUpdate = false;
      g.matrix.set(c, 0, -sn, wa[0] - (c * s.x - sn * s.z), 0, 1, 0, 0, sn, 0, c, wa[1] - (sn * s.x + c * s.z), 0, 0, 0, 1);
      g.matrixWorldNeedsUpdate = true;
    }
    function cameraFor(r, dt) {
      const p = r.race.phys;
      const disc = r.course.disc;
      const hill = r.course.hill;
      const phone = camera.aspect < 1;
      const k = Math.min(1, dt * 4);
      const sl = disc === 'sl';
      // 1952: lower and nearer, as the film's cameraman on skis (12.3, item 7): 3.5 m back, 1.4 m up, 9 m ahead, so
      // the gates and the keepers pass beside the lens
      const film = r.tenths && sl;
      let back = film ? 3.5 : sl ? 4.5 : 8, up = film ? 1.4 : sl ? 1.9 : 3.2, ahead = film ? 9 : sl ? 12 : 25;
      const vmax = sl ? 16 : disc === 'dh' ? 27 : 23;
      const sp = Math.min(1, p.speed / vmax);
      back += film ? sp * 0.5 : sp; // drops back as the speed builds
      if (disc === 'dh') {
        // the downhill (DOWNHILL.md 5.2): further back above the trees (the open mountain needs the horizon), nearer in the
        // forest, where trunks, bales and people pass the lens; the crouch closes in 15 % and drops 0.3 m; a flight lifts it
        const inForest = hill.treeX && p.x > hill.treeX - 30 ? 1 : 0;
        r.forestK = (r.forestK ?? inForest) + (inForest - (r.forestK ?? inForest)) * Math.min(1, dt * 0.8);
        const fk = r.forestK, ck = Math.max(0, Math.min(1, p.stance || 0));
        r.airCam = (r.airCam || 0) + ((p.air ? 1 : 0) - (r.airCam || 0)) * Math.min(1, dt * (p.air ? 3 : 2));
        back = (9.5 - 3 * fk + sp) * (1 - 0.15 * ck);
        up = 3.4 - 1.0 * fk - 0.3 * ck + 0.6 * r.airCam;
        ahead = 30 - 9 * fk;
      }
      if (phone) back *= 1.3;
      // on a steep pitch (the wall, 13.3) the lens rises and looks nearer, so it looks down the slope and the drop reads
      const steepDeg = Math.atan(Math.abs(hill.slope(p.x, 0, [0, 0])[0])) / RAD;
      const steepK = Math.max(0, Math.min(1, (steepDeg - 25) / 8));
      r.steepK = (r.steepK || 0) + (steepK - (r.steepK || 0)) * Math.min(1, dt * 2);
      up += r.steepK * 1.3;
      ahead *= 1 - 0.35 * r.steepK;
      // where the course goes: towards the gate after next, mixed with where the skier goes
      const gates = r.course.gates;
      const g1 = gates[Math.min(r.race.next + 1, gates.length - 1)] || { x: r.course.finishX, z: 0 };
      const toX = r.race.next >= gates.length ? r.course.finishX + 20 : g1.x, toZ = r.race.next >= gates.length ? 0 : g1.z;
      let cx = toX - p.x, cz = toZ - p.z;
      let cl = Math.hypot(cx, cz) || 1;
      cx /= cl;
      cz /= cl;
      // never more than 35° off the fall line
      const ca = Math.atan2(cz, cx);
      const lim = 35 * RAD;
      if (Math.abs(ca) > lim) {
        cx = Math.cos(Math.sign(ca) * lim);
        cz = Math.sin(Math.sign(ca) * lim);
      }
      const vl = Math.hypot(p.vx, p.vz);
      const vx = vl > 1 ? p.vx / vl : 1, vz = vl > 1 ? p.vz / vl : 0;
      let dx = 0.7 * cx + 0.3 * vx, dz = 0.7 * cz + 0.3 * vz;
      cl = Math.hypot(dx, dz) || 1;
      dx /= cl;
      dz /= cl;
      if (!r.cam) r.cam = { dx, dz, x: p.x - back * dx, z: p.z - back * dz - 2, y: p.y + up + 1, roll: 0, fov: 58, shake: 0 };
      const c = r.cam;
      if (r.phase === 'gate') {
        // in the start house: from the side and a little ahead
        c.tx = p.x + 2.4;
        c.tz = p.z + 3.4;
        c.ty = p.y + 1.5;
        c.lx = p.x + 0.4;
        c.lz = p.z;
        c.ly = p.y + 0.9;
        c.fov = 58;
      } else if (r.phase !== 'run' && r.endT > 0.6 && r.race.state === 'finished') {
        // after the finish: from the finish area, with the scoreboard
        const b = r.slope.finish.board || [r.course.finishX + 32, p.y, 13];
        c.tx = r.course.finishX + 24;
        c.tz = -4.5;
        c.ty = hill.h(c.tx, c.tz) + 1.8;
        c.lx = (p.x + b[0]) / 2;
        c.lz = (p.z + b[2]) / 2;
        c.ly = (p.y + 1 + b[1]) / 2;
      } else {
        c.dx += (dx - c.dx) * Math.min(1, dt * 3);
        c.dz += (dz - c.dz) * Math.min(1, dt * 3);
        const l = Math.hypot(c.dx, c.dz) || 1;
        const ddx = c.dx / l, ddz = c.dz / l;
        c.tx = p.x - back * ddx;
        c.tz = p.z - back * ddz;
        // sinks a little as the load builds
        const sink = Math.min(0.35, Math.max(0, (p.load || 1) - 1) * 0.2);
        const hw = (hill.widthAt ? hill.widthAt(p.x) : r.course.width) / 2;
        const wz = (z) => Math.max(-hw, Math.min(hw, z));
        c.ty = Math.max(hill.h(c.tx, wz(c.tz)) + (film ? 0.9 : 0.6), p.y + up - sink);
        // over a knoll: keep the skier in sight past the crest between the lens and him
        if (film) c.ty = Math.max(c.ty, hill.h((c.tx + p.x) / 2, wz((c.tz + p.z) / 2)) + 0.8);
        c.lx = p.x + ahead * ddx;
        c.lz = p.z + ahead * ddz;
        c.ly = hill.h(c.lx, wz(c.lz)) + (sl ? 0.4 : 0.2);
        c.fov = 58 + 22 * (1 - Math.cos(Math.PI * sp)) / 2 + (disc === 'dh' ? 6 * Math.max(0, Math.min(1, p.stance || 0)) : 0);
        // in the first metres the camera behind him would be inside the start house: it waits beside him, in front
        // of the house, and drops in behind once he is far enough out
        const front = 1.2;
        if (c.tx < front) {
          const k2 = Math.min(1, (front - c.tx) / 4);
          c.tx = front;
          c.tz = p.z + 3.2 * k2;
          c.ty = Math.max(c.ty, p.y + 1.2);
          // and looks at him, not past him
          c.lx += (p.x + 1.5 - c.lx) * k2;
          c.ly += (p.y + 0.8 - c.ly) * k2;
          c.lz += (p.z - c.lz) * k2;
        }
        // after a fall or a missed gate the camera stops and watches
        if (r.phase === 'out') {
          if (!c.hold) c.hold = { x: c.x, y: c.y, z: c.z };
          c.tx = c.hold.x;
          c.ty = c.hold.y;
          c.tz = c.hold.z;
          c.lx = p.x;
          c.ly = p.y + 0.6;
          c.lz = p.z;
        }
      }
      const kk = r.phase === 'gate' ? 1 : k;
      if (c.x == null || c.reset) {
        c.x = c.tx;
        c.y = c.ty;
        c.z = c.tz;
        c.reset = false;
      }
      const follow = r.phase === 'run' ? Math.min(1, dt * 7) : kk;
      c.x += (c.tx - c.x) * follow;
      c.y += (c.ty - c.y) * follow;
      c.z += (c.tz - c.z) * follow;
      // never under the snow while it catches up
      const hwc = (hill.widthAt ? hill.widthAt(c.x) : r.course.width) / 2;
      if (r.phase === 'run') c.y = Math.max(c.y, hill.h(c.x, Math.max(-hwc, Math.min(hwc, c.z))) + 0.45);
      c.Lx = c.Lx == null ? c.lx : c.Lx + (c.lx - c.Lx) * Math.min(1, dt * 6);
      c.Ly = c.Ly == null ? c.ly : c.Ly + (c.ly - c.Ly) * Math.min(1, dt * 6);
      c.Lz = c.Lz == null ? c.lz : c.Lz + (c.lz - c.Lz) * Math.min(1, dt * 6);
      // shake that means something: the load and a skid make a fast small tremble, a hit or a landing a knock
      let sx = 0, sy = 0;
      if (!reduced && r.phase === 'run' && dt > 0) {
        const trem = Math.min(0.02, Math.max(0, (p.load || 1) - 1.2) * 0.006 + Math.abs(Math.sin(p.delta || 0)) * 0.05 * Math.min(1, p.speed / 10));
        r.kick = Math.max(0, (r.kick || 0) - dt * 0.4);
        // out of balance (13.1): a wobble that grows as the marker leaves the zone
        const out = p.balOn && p.balZ ? Math.max(0, Math.abs(p.bal) / p.balZ - 0.9) : 0;
        // the downhill's rough snow: a fast small shake (5.2)
        const rough = r.dh ? Math.min(0.025, (p.rough || 0) * 0.02 * Math.min(1, p.speed / 15)) : 0;
        const a = trem + r.kick + Math.min(0.05, out * 0.08) + rough;
        sx = (Math.random() - 0.5) * 2 * a;
        sy = (Math.random() - 0.5) * 2 * a;
      }
      aim(hill, c.x + sx * 0.5, c.y + sy, c.z + sx * 0.5, c.Lx, c.Ly, c.Lz);
      // leans into the turn: a quarter of the skier's lean, 8° at most
      const rollT = r.phase === 'run' && !p.fallen ? Math.max(-8, Math.min(8, (p.theta || 0) * 0.25)) * RAD : 0;
      c.roll += (rollT - c.roll) * Math.min(1, dt * 5);
      camera.rotateZ(-c.roll);
      const fov = (c.fovNow = c.fovNow == null ? c.fov : c.fovNow + (c.fov - c.fovNow) * Math.min(1, dt * 2)) + (phone ? 12 : 0);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }

    // ---------- the test panel (?alpine=) ----------
    function showTestPanel(r, res) {
      const line = res.status === 'ok' ? fmt(res.time, r.tenths) : outText(res.why, r.race.whyDetail);
      const again = el('button', 'mb-btn primary', t('again'), {
        type: 'button',
        onclick: () => {
          r.panel?.remove();
          A.run(r.o);
        },
      });
      const menu = el('button', 'mb-btn ghost', t('menu'), { type: 'button', onclick: () => A.leave() });
      r.hud.msg.classList.remove('show');
      r.panel = el('div', 'vgp-alp-pause', [el('div', 'vgp-alp-card', [el('h2', '', line), el('div', 'vgp-alp-btns', [again, menu])])]);
      vgp.ui()?.append(r.panel);
      again.focus({ preventScroll: true });
    }

    // ?alpine=gs|sl: straight into a run once the menu is up
    const want = params.get('alpine');
    if (want === 'gs' || want === 'sl' || want === 'dh') {
      const go = () =>
        A.run({ test: true, auto: params.get('auto') === '1', venue: params.get('venue') || (want === 'dh' ? 'norefjell' : 'hafjell'), disc: want, run: params.get('run') === '2' ? 2 : 1, kit: params.get('kit') || undefined, bib: 7, nation: 'NOR' }).catch((err) => console.error('[vgp] alpine run failed', err));
      setTimeout(go, 600);
    }
  });
})();
