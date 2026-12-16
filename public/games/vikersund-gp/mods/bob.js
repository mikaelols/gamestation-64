// Vikersund GP mods: one heat of the four-man bobsleigh at Les Pèlerins, Chamonix 1924. See vikersund-gp/BOBSLEIGH.md,
// sections 4 and 6.
//
//   vgp.bob.run(o) -> Promise<{ time, out, wallHits, splits, strides, bobs } | { quit: true }>
//     o: { heat (1..4), help ('easy' | 'normal' | 'hard'), number (the sled's), nation, paint (the badge's colour),
//          title, leader: { name, time, splits: [s, s, s] } (the splits' card), auto (the driver drives), view ('pilot'),
//          replay (false: no newsreel) }
//   vgp.bob.opening(o) -> Promise   the iris on the valley, the cards, the start with its crowd (6.3)
//   vgp.bob.practice(o)             runs one heat after another from the menu or ?bob=1924 until the player leaves
//   vgp.bob.fmt(s)                  1' 26" 54
// Keys: at the start W or ↑ as each stride mark reaches the line, and Space as the load-in marker (the last, larger
// one) does; Space among the strides and W by the load-in do nothing, and no press ends the push. Then A / D or ← / → turn the
// wheel, S or ↓ is the brake, Space a bob when the call is on, C the pilot's view, Esc the pause card. Touch: the
// start, a tap anywhere for every marker; then a steering zone on the left (the thumb's distance from where it came
// down) and two buttons on the right.
// The simulation is bob-physics.js on bob-track.js; the world is bob-world.js; the sound bob-sound.js.
(() => {
  'use strict';
  const vgp = window.__vgp;
  const BP = window.BobPhysics;
  const BT = window.BobTrack;
  if (!vgp || !BP || !BT) return;
  const TX = {
    horn: { en: 'The track is clear…', nb: 'Banen er klar…' },
    push: { en: 'Push!', nb: 'Fraspark!' },
    loadIn: { en: 'Jump on!', nb: 'Hopp på!' },
    perfect: { en: 'Perfect', nb: 'Perfekt' },
    good: { en: 'Good', nb: 'Bra' },
    miss: { en: 'Miss', nb: 'Bom' },
    early: { en: 'Too early', nb: 'For tidlig' },
    late: { en: 'He stumbles on', nb: 'Han snubler på' },
    missed: { en: 'He stumbles on', nb: 'Han snubler på' },
    clean: { en: 'All aboard', nb: 'Alle om bord' },
    tooHigh: { en: 'Too high', nb: 'For høyt' },
    bank: { en: 'Bank', nb: 'Dosering' },
    brake: { en: 'Brake', nb: 'Brems' },
    bob: { en: 'Bob', nb: 'Bob' },
    heat: { en: 'Heat', nb: 'Omgang' },
    over: { en: 'Left the track', nb: 'Kjørte ut' },
    overturn: { en: 'Overturned', nb: 'Veltet' },
    straw: { en: 'Into the straw: the crowd laughs. The time stands.', nb: 'Inn i halmen: publikum ler. Tiden står.' },
    stop: { en: 'Hold the brake to stop', nb: 'Hold bremsen for å stoppe' },
    helpStart: { en: 'W on each stride · Space as he jumps on', nb: 'W på hvert steg · mellomrom når han hopper på' },
    helpStartBob: { en: 'On the straights: Space as the ring touches the dial, and the crew bob.', nb: 'På rettstrekkene: mellomrom når ringen treffer skiven, og mannskapet bobber.' },
    helpTouchStartBob: { en: 'On the straights: tap HOP as the ring touches the dial, and the crew bob.', nb: 'På rettstrekkene: trykk HOP når ringen treffer skiven, og mannskapet bobber.' },
    help: { en: 'A D / ← → steer · S ↓ brake · Space bob · C view · Esc pause', nb: 'A D / ← → styr · S ↓ brems · Mellomrom bob · C visning · Esc pause' },
    helpTouch: { en: 'Left: steer · right: brake and bob', nb: 'Venstre: styr · høyre: brems og bob' },
    beatHint: { en: 'Press Space as the ring touches the dial', nb: 'Trykk mellomrom når ringen treffer skiven' },
    beatHintTouch: { en: 'Tap HOP as the ring touches the dial', nb: 'Trykk HOP når ringen treffer skiven' },
    space: { en: 'SPACE', nb: 'MELLOMROM' },
    helpTouchStart: { en: 'Tap on each stride, and once more as he jumps on', nb: 'Trykk på hvert steg, og én gang til når han hopper på' },
    paused: { en: 'Paused', nb: 'Pause' },
    go: { en: 'Continue', nb: 'Fortsett' },
    quit: { en: 'Leave the event', nb: 'Forlat øvelsen' },
    filmOn: { en: 'Old film look: on', nb: 'Gammel film: på' },
    filmOff: { en: 'Old film look: off', nb: 'Gammel film: av' },
    replay: { en: 'The newsreel · Space skips', nb: 'Filmjournalen · Mellomrom hopper over' },
    again: { en: 'Another run', nb: 'En omgang til' },
    leave: { en: 'Leave', nb: 'Forlat' },
    practice: { en: 'Practice · Piste des Pèlerins', nb: 'Trening · Piste des Pèlerins' },
    best: { en: 'Best run', nb: 'Beste omgang' },
    time: { en: 'Time', nb: 'Tid' },
    vsLeader: { en: 'against', nb: 'mot' },
    kmh: { en: 'km/h', nb: 'km/t' },
  };
  const t = (k, ...a) => {
    const v = vgp.t(TX[k] || k);
    return typeof v === 'function' ? v(...a) : v;
  };
  /** 1' 26" 54 */
  const fmt = (s) => {
    if (s == null || !isFinite(s)) return '–';
    const h = Math.floor(s * 100 + 1e-6);
    const m = Math.floor(h / 6000), sec = Math.floor((h % 6000) / 100), cs = h % 100;
    return `${m}' ${String(sec).padStart(2, '0')}" ${String(cs).padStart(2, '0')}`;
  };
  const MANCHE = ['', '1re manche', '2e manche', '3e manche', '4e manche'];
  const S = (vgp.bob = { active: false, TX, fmt, MANCHE });
  const STORE = 'vgp.bob.v1';
  S.store = () => vgp.store.get(STORE, {});
  S.save = (o) => vgp.store.set(STORE, { ...S.store(), ...o });
  const params = new URLSearchParams(location.search);

  vgp.ready((game) => {
    const BW = vgp.bobWorld;
    const SND = () => vgp.bobSound;
    if (!BW) return;
    const el = vgp.el;
    const ui = () => vgp.ui() || document.body;
    const camera = game.camera;
    let R = null; // the heat under way

    // ---------- keys ----------
    const MAP = { ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R', ArrowDown: 'brake', KeyS: 'brake', ArrowUp: 'push', KeyW: 'push', Space: 'bob', KeyC: 'view' };
    const held = { L: false, R: false, brake: false };
    vgp.onKey((ev) => {
      if (!S.active || !R) return false;
      if (R.replaying) {
        if (ev.type === 'keydown' && (ev.code === 'Space' || ev.code === 'Escape' || ev.code === 'Enter')) R.skipReplay = true;
        return true;
      }
      if (ev.code === 'Escape') {
        if (ev.type === 'keydown' && !ev.repeat && !R.ending) togglePause();
        return true;
      }
      const k = MAP[ev.code];
      if (!k) return !(ev.target instanceof HTMLElement && ev.target.closest('button'));
      const down = ev.type === 'keydown';
      if (k === 'push' || k === 'bob') {
        if (down && !ev.repeat) R.queue.push(k);
      } else if (k === 'view') {
        if (down && !ev.repeat) R.view = R.view === 'pilot' ? 'chase' : 'pilot';
      } else held[k] = down;
      return true;
    });
    const letGo = () => Object.keys(held).forEach((k) => (held[k] = false));
    window.addEventListener('blur', letGo);
    // touch: at the start a tap anywhere is the one key (every stride and the load-in); then the steering zone on the
    // left (the thumb's offset from where it came down) and the brake and bob buttons on the right
    const touchSteer = { id: null, x0: 0, v: 0 };
    window.addEventListener('pointerdown', (ev) => {
      if (!S.active || !R || R.paused || ev.pointerType === 'mouse') return;
      if (ev.target instanceof Element && ev.target.closest('button, .vgp-card24-layer, .vgp-bob-pause')) return;
      if (R.replaying) {
        R.skipReplay = true;
        return;
      }
      const left = ev.clientX < window.innerWidth / 2;
      if (R.st.phase === 'push' || R.st.phase === 'hold') R.queue.push('tap');
      else if (left && touchSteer.id == null) {
        touchSteer.id = ev.pointerId;
        touchSteer.x0 = ev.clientX;
        touchSteer.v = 0;
      }
      ev.preventDefault();
    }, { capture: true, passive: false });
    window.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== touchSteer.id) return;
      const span = Math.min(window.innerWidth, window.innerHeight) * 0.14;
      touchSteer.v = Math.max(-1, Math.min(1, -(ev.clientX - touchSteer.x0) / span));
    }, { passive: true });
    const endTouch = (ev) => {
      if (ev.pointerId === touchSteer.id) {
        touchSteer.id = null;
        touchSteer.v = 0;
      }
    };
    window.addEventListener('pointerup', endTouch);
    window.addEventListener('pointercancel', endTouch);

    // ---------- the picture's furniture: the clock card, the dial, the start's bar, the cards ----------
    function hud(o) {
      const node = el('div', 'vgp-bob-hud');
      node.innerHTML = `
<div class="vgp-bob-clock"><b class="tm">0' 00" 00</b><small class="ht">${MANCHE[o.heat] || ''}</small><small class="no">No ${o.number ?? ''}</small></div>
<button type="button" class="vgp-bob-tp" aria-label="${t('paused')}">❚❚</button>
<div class="vgp-bob-name"></div>
<div class="vgp-bob-split"></div>
<div class="vgp-bob-msg"></div>
<div class="vgp-bob-dash"><div class="lever"><i></i><small>${t('brake')}</small></div><canvas class="dial" width="260" height="150"></canvas><canvas class="cue" width="360" height="200"></canvas><div class="spd"><b>0</b> ${t('kmh')}<small class="gain"></small></div><b class="hop">HOP<kbd>${t('space')}</kbd></b><b class="rate"></b><div class="high"><b>TROP HAUT</b><small>${t('tooHigh')}</small></div></div>
<div class="vgp-bob-start"><canvas width="560" height="90"></canvas></div>
<div class="vgp-bob-help"><span class="kb-only">${t('helpStart')}<br>${t('helpStartBob')}</span><span class="touch-only">${t('helpTouchStart')}<br>${t('helpTouchStartBob')}</span></div>
<div class="vgp-bob-teach"><span class="kb-only">${t('beatHint')}</span><span class="touch-only">${t('beatHintTouch')}</span></div>
<div class="vgp-bob-touch"><div class="zone"><i></i></div><button type="button" class="tb brake">${t('brake')}</button><button type="button" class="tb bob">HOP !</button></div>`;
      ui().append(node);
      const q = (s) => node.querySelector(s);
      const els = { tm: q('.tm'), name: q('.vgp-bob-name'), split: q('.vgp-bob-split'), msg: q('.vgp-bob-msg'), dial: q('.dial'), cue: q('.cue'), hop: q('.hop'), rate: q('.rate'), gain: q('.spd .gain'), tbBob: q('.tb.bob'), spd: q('.spd b'), lever: q('.lever'), high: q('.high'), start: q('.vgp-bob-start'), bar: q('.vgp-bob-start canvas'), help: q('.vgp-bob-help'), teach: q('.vgp-bob-teach'), dash: q('.vgp-bob-dash') };
      q('.vgp-bob-tp').addEventListener('click', () => R && !R.ending && togglePause());
      const tb = (sel, on, off) => {
        const b = q(sel);
        b.addEventListener('pointerdown', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          on();
        });
        for (const e2 of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(e2, () => off?.());
      };
      tb('.tb.brake', () => (held.brake = true), () => (held.brake = false));
      tb('.tb.bob', () => R?.queue.push(R.st.phase === 'push' || R.st.phase === 'hold' ? 'tap' : 'bob'));
      const put = (e, k, v) => {
        if (e['_' + k] === v) return;
        e['_' + k] = v;
        if (k === 'text') e.textContent = v;
        else if (k === 'className') e.className = v;
        else if (k.startsWith('--')) e.style.setProperty(k, v);
        else e.style[k] = v;
      };
      let msgT = 0, nameT = 0, splitT = 0, helpT = null;
      const dctx = els.dial.getContext('2d');
      const bctx = els.bar.getContext('2d');
      const kctx = els.cue.getContext('2d');
      // the bob call's answer on the dial: the rating, the speed it gave, when; the cue's fade
      let beatFx = null, cueA = 0, teachOn = false, wasOn = false;
      return {
        node,
        /** a bob was rated (bob-physics.js): answer it on the dial at once (a flash of its rim, a shake, the gain) */
        beat(e, clock) {
          beatFx = { rating: e.rating, gain: e.gain || 0, t: clock };
        },
        msg(text, s = 1.6, cls = '') {
          els.msg.textContent = text;
          els.msg.className = `vgp-bob-msg show ${cls}`;
          msgT = s;
        },
        name(text) {
          els.name.textContent = text;
          els.name.className = 'vgp-bob-name show';
          nameT = 1.5;
        },
        split(text, cls) {
          els.split.textContent = text;
          els.split.className = `vgp-bob-split show ${cls || ''}`;
          splitT = 2;
        },
        update(r, dt) {
          const st = r.st;
          if (msgT > 0 && (msgT -= dt) <= 0) els.msg.classList.remove('show');
          if (nameT > 0 && (nameT -= dt) <= 0) els.name.classList.remove('show');
          if (splitT > 0 && (splitT -= dt) <= 0) els.split.classList.remove('show');
          const running = st.phase === 'run';
          if (running && helpT == null) {
            helpT = 4;
            els.help.innerHTML = `<span class="kb-only">${t('help')}</span><span class="touch-only">${t('helpTouch')}</span>`;
          }
          if (helpT > 0 && (helpT -= dt) <= 0) els.help.classList.add('gone');
          const time = st.time != null ? st.time : st.tStart != null ? st.t - st.tStart : 0;
          put(els.tm, 'text', fmt(time));
          put(els.spd, 'text', (st.v * 3.6).toFixed(0));
          put(els.lever, 'className', `lever${st.brakeAmt > 0.05 ? ' on' : ''}`);
          // the bob call (6.2): a thin ring outside the dial's rim closing onto it once a beat, touching it on the beat;
          // there only while a bob is worth something (the call on), fading in and out over 0.2 s
          const nb = BP.nextBeat(st);
          // not while the start's bar is still up (or fading): the dial is dimmed under it
          const startUp = st.tLoad == null || st.t - st.tLoad < 1.3 || st.t < BP.loadTime(st.P) + st.P.start.loadWin + 0.5;
          const beatOn = running && !!nb && !r.replaying && !startUp;
          cueA = Math.max(0, Math.min(1, cueA + (beatOn ? dt : -dt) / 0.2));
          const fx = beatFx && r.clock - beatFx.t < 0.6 ? beatFx : null;
          if (cueA > 0 || fx || els.cue._drawn) {
            drawCue(kctx, st, r, nb, cueA, fx);
            els.cue._drawn = cueA > 0 || !!fx;
          }
          put(els.hop, 'className', `hop${beatOn ? ' on' : ''}`);
          // the press's word just over the rim for 0.6 s: white Perfect, grey Good and Miss (gold, cream and the dial's
          // red without the film look); a bob where none is called has no word, only the shake
          const word = fx && fx.rating !== 'curve' && r.clock - fx.t < 0.6 ? fx.rating : null;
          if (word) {
            put(els.rate, 'text', t(word));
            const film = !!vgp.film?.on;
            put(els.rate, 'color', word === 'perfect' ? (film ? '#ffffff' : '#d9b45e') : word === 'good' ? (film ? '#a8a8a8' : '#efe8d6') : film ? '#a8a8a8' : '#c0392b');
          }
          put(els.rate, 'className', `rate${word && r.clock - fx.t < 0.45 ? ' show' : ''}`);
          put(els.gain, 'text', fx && fx.rating !== 'miss' && fx.rating !== 'curve' && r.clock - fx.t < 0.5 ? ` +${(fx.gain * 3.6).toFixed(1)}` : '');
          // the miss: a short shake of the dial and its cue
          const shake = fx && (fx.rating === 'miss' || fx.rating === 'curve') && r.clock - fx.t < 0.25 ? Math.sin((r.clock - fx.t) * 70) * 4 * (1 - (r.clock - fx.t) / 0.25) : 0;
          const tf = shake ? `translateX(${shake.toFixed(1)}px)` : '';
          put(els.dial, 'transform', tf);
          put(els.cue, 'transform', tf);
          put(els.rate, 'transform', tf);
          // on a phone the bob button's outline closes the same way
          const onBeat = beatOn && (nb.in < 0.07 || nb.in > st.P.bobBeat - 0.05);
          put(els.tbBob, 'className', `tb bob${beatOn ? ' call' : ''}${onBeat ? ' beat' : ''}`);
          put(els.tbBob, '--k', beatOn ? (nb.in / st.P.bobBeat).toFixed(3) : '0');
          // the sentence under the dial for a whole call: the first three calls of an event, every call in practice
          // (6.2); the help line makes way for it
          if (beatOn && !wasOn) {
            const tc = r.o.teach;
            teachOn = !!r.o.practice || !tc || tc.calls < 3;
            if (tc && teachOn) tc.calls++;
          }
          wasOn = beatOn;
          const teach = beatOn && teachOn;
          put(els.teach, 'className', `vgp-bob-teach${teach ? ' on' : ''}`);
          if (teach && helpT > 0) {
            helpT = 0;
            els.help.classList.add('gone');
          }
          // TROP HAUT
          const hot = running && st.T > 0.55;
          put(els.high, 'className', `high${hot ? ' on' : ''}${st.T > 0.85 ? ' shake' : ''}`);
          // the start's bar: on until the push zone is over (the load-in window passed) and the press has been shown
          // against the window for 0.8 s; only then it fades (4.1)
          const Sx = st.P.start, lt = BP.loadTime(st.P);
          const barOn = st.phase === 'push' || st.phase === 'hold' || (st.loadIn && st.tLoad != null && (st.t < lt + Sx.loadWin + 0.15 || st.t - st.tLoad < 0.8));
          put(els.start, 'className', `vgp-bob-start${barOn ? ' on' : ''}`);
          put(els.dash, 'className', `vgp-bob-dash${barOn ? ' dim' : ''}`);
          drawDial(dctx, st, r);
          if (barOn || st.t - (st.tLoad ?? 0) < 1.2) drawBar(bctx, st, r);
        },
        remove() {
          node.remove();
        },
      };
    }

    // the dial: a brass-rimmed inclinometer; the needle the sled's height on the bank (left, right), a hatched band
    // where the bank balances at this speed, the top of the scale black (it grows with T)
    function drawDial(c, st, r) {
      const W2 = 260, H2 = 150, cx = 130, cy = 138, R0 = 112;
      const film = vgp.film?.on;
      c.clearRect(0, 0, W2, H2);
      const jit = st.T > 0.85 && !BW.reduced ? (Math.random() - 0.5) * 3 : 0;
      c.save();
      c.translate(jit, jit * 0.5);
      // the face
      c.beginPath();
      c.arc(cx, cy, R0 + 9, Math.PI, 0);
      c.closePath();
      c.fillStyle = '#c9a45a';
      c.fill();
      c.beginPath();
      c.arc(cx, cy, R0, Math.PI, 0);
      c.closePath();
      c.fillStyle = '#efe8d6';
      c.fill();
      // angle of a height h (−1 right wall's rim .. +1 left wall's rim): the needle sweeps 160°
      const ang = (h) => -Math.PI / 2 - Math.max(-1, Math.min(1, h)) * (80 * Math.PI) / 180;
      const arc = (h0, h1, r0, r1, fill) => {
        c.beginPath();
        c.arc(cx, cy, r1, ang(h0), ang(h1), h1 > h0);
        c.arc(cx, cy, r0, ang(h1), ang(h0), h1 <= h0);
        c.closePath();
        c.fillStyle = fill;
        c.fill();
      };
      // the black top on both sides, growing as T rises
      const blk = 0.8 - Math.min(0.5, st.T * 0.4);
      const danger = film ? '#111' : '#b3241c';
      arc(blk, 1, 40, R0, danger);
      arc(-blk, -1, 40, R0, danger);
      // the balanced band at this speed, on the side of the curve near (hatched)
      const c0 = BT.curveAt(st.track, st.s + Math.max(0, st.v) * 0.6);
      if (c0 && st.phase === 'run') {
        const v = Math.max(3, st.v);
        const th = Math.atan((v * v) / (9.81 * c0.r));
        const hb = Math.min(1.1, (c0.rho * (1 - Math.cos(th))) / c0.H);
        const sgn = c0.outside;
        const a = sgn * Math.max(0, hb - 0.08), b = sgn * Math.min(1, hb + 0.08);
        c.save();
        c.beginPath();
        c.arc(cx, cy, R0 - 4, ang(a), ang(b), b > a);
        c.arc(cx, cy, 52, ang(b), ang(a), b <= a);
        c.closePath();
        c.clip();
        c.strokeStyle = '#5a5a5a';
        c.lineWidth = 3;
        for (let i = -20; i < 30; i++) {
          c.beginPath();
          c.moveTo(i * 10, 0);
          c.lineTo(i * 10 + 80, H2);
          c.stroke();
        }
        c.restore();
      }
      // the ticks
      c.strokeStyle = '#2a241a';
      for (let i = -10; i <= 10; i++) {
        const a = ang(i / 10);
        c.lineWidth = i % 5 ? 1.5 : 3;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * (R0 - 2), cy + Math.sin(a) * (R0 - 2));
        c.lineTo(cx + Math.cos(a) * (R0 - (i % 5 ? 12 : 22)), cy + Math.sin(a) * (R0 - (i % 5 ? 12 : 22)));
        c.stroke();
      }
      // the needle: the height on the wall it is on (+ left)
      const h = st.side ? st.side * Math.min(1.1, st.h) : 0;
      r.needle = r.needle == null ? h : r.needle + (h - r.needle) * 0.35;
      const a = ang(r.needle);
      c.strokeStyle = '#141414';
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(a) * (R0 - 10), cy + Math.sin(a) * (R0 - 10));
      c.stroke();
      c.fillStyle = '#c9a45a';
      c.beginPath();
      c.arc(cx, cy, 9, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    // the start's bar: the brakeman's strides as markers sliding to a gate, then the load-in marker to its window
    function drawBar(c, st, r) {
      const W2 = 560, H2 = 90, gx = 120;
      const P = st.P, Sx = P.start;
      c.clearRect(0, 0, W2, H2);
      c.fillStyle = 'rgba(16,14,12,0.72)';
      c.fillRect(0, 18, W2, 54);
      c.strokeStyle = '#e8e2d2';
      c.lineWidth = 2;
      c.strokeRect(1, 18, W2 - 2, 54);
      const now = st.phase === 'hold' ? -1 : st.t;
      const pxs = 120; // px a second
      // the gate
      c.fillStyle = '#e8e2d2';
      c.fillRect(gx - 3, 12, 6, 66);
      // the strides
      for (let k = 0; k < Sx.strides; k++) {
        const due = BP.strideTime ? BP.strideTime(P, k) : Sx.lead + k * Sx.stride;
        const x = gx + (due - now) * pxs;
        if (x < -20 || x > W2 + 20) continue;
        const rated = st.strides[k];
        c.fillStyle = rated === 'perfect' ? '#ffffff' : rated === 'good' ? '#bdbdbd' : rated ? '#555' : '#e8e2d2';
        c.globalAlpha = rated ? 0.45 : 1;
        c.fillRect(x - 5, 28, 10, 34);
        c.globalAlpha = 1;
      }
      // the load-in window and its marker
      const lt = BP.loadTime(P);
      const wx = gx + (lt - now) * pxs;
      c.fillStyle = 'rgba(200,200,200,0.35)';
      c.fillRect(wx - Sx.loadWin * pxs, 22, Sx.loadWin * 2 * pxs, 46);
      c.strokeStyle = '#ffffff';
      c.strokeRect(wx - Sx.loadWin * pxs, 22, Sx.loadWin * 2 * pxs, 46);
      c.fillStyle = '#e8e2d2';
      c.font = '700 15px Georgia, serif';
      // (right-aligned to the window's far edge when the window sits at the bar's end, so it is not cut off)
      c.textAlign = wx + 60 > W2 ? 'right' : 'center';
      if (!st.loadIn) {
        // each label with its key (4.1): W at the strides' line, Space on the load-in's window (none on a phone)
        const keys = !document.querySelector('.mb-ui.vgp-alp-touchy');
        const cap = (txt, x, yMid, side) => {
          c.font = '700 11px Georgia, serif';
          const w = c.measureText(txt).width + 10;
          const x0 = side > 0 ? x : x - w;
          c.fillStyle = 'rgba(16,14,12,0.85)';
          c.fillRect(x0, yMid - 8, w, 16);
          c.strokeStyle = '#e8e2d2';
          c.lineWidth = 1.5;
          c.strokeRect(x0 + 0.75, yMid - 7.25, w - 1.5, 14.5);
          c.fillStyle = '#e8e2d2';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(txt, x0 + w / 2, yMid + 0.5);
          c.textBaseline = 'alphabetic';
          c.font = '700 15px Georgia, serif';
        };
        const lj = t('loadIn').toUpperCase();
        const right = wx + 60 > W2;
        const lx = right ? Math.min(W2 - 4, wx + Sx.loadWin * pxs) : wx;
        c.fillStyle = '#e8e2d2';
        c.fillText(lj, lx, 14);
        const lw = c.measureText(lj).width;
        if (keys) cap(t('space'), right ? lx - lw - 6 : lx + lw / 2 + 6, 9, right ? -1 : 1);
        const pj = t('push').toUpperCase();
        c.fillStyle = '#e8e2d2';
        c.textAlign = 'center';
        c.fillText(pj, gx, H2 - 2);
        if (keys) cap('W', gx + c.measureText(pj).width / 2 + 6, H2 - 7, 1);
      }
      // where the press landed against the window: a tick and the word
      if (st.loadIn) {
        const tx = st.loadAt != null ? wx + st.loadAt * pxs : wx + (Sx.loadWin + 0.37) * pxs;
        const good = st.loadIn === 'clean';
        c.fillStyle = good ? '#ffffff' : '#d8a040';
        c.fillRect(tx - 2, 16, 4, 58);
        c.font = '700 italic 17px Georgia, serif';
        c.textAlign = tx > W2 - 120 ? 'right' : tx < 120 ? 'left' : 'center';
        c.fillText(t(st.loadIn), Math.max(8, Math.min(W2 - 8, tx)), 14);
      }
    }

    /** the bob cue (6.2), on a canvas laid over the dial at its scale (the dial's centre at 180, 188 here, its brass
     * rim 112..121): a thin arc outside the rim closing linearly onto it over each beat, touching it on the beat, the
     * rim pulsing bright then; a press's answer flashes the rim (white a Perfect, grey a Good). Black, white and one
     * grey in the film look; the dial's gold without it */
    function drawCue(c, st, r, nb, alpha, fx) {
      const cx = 180, cy = 188, RIM = 121, TRAVEL = 44;
      c.clearRect(0, 0, 360, 200);
      const film = !!vgp.film?.on;
      const light = film ? '#f4efe2' : '#e2bf6a';
      const B = st.P.bobBeat;
      const arc = (rad, w, colour, a) => {
        c.globalAlpha = a;
        c.strokeStyle = colour;
        c.lineWidth = w;
        c.beginPath();
        c.arc(cx, cy, rad, Math.PI, 0);
        c.stroke();
      };
      if (alpha > 0 && nb) {
        const k = Math.max(0, Math.min(1, nb.in / B)); // 1 just after a beat .. 0 on the next
        const rad = RIM + 2 + TRAVEL * k;
        // the target: the rim's outer edge drawn as a thin line all the while the cue is on, so the eye sees where
        // the ring is going; over the ring's last fifth it brightens steadily, peaking on the beat
        const near = k < 0.2 ? (0.2 - k) / 0.2 : 0;
        const since = B - nb.in;
        const after = since < 0.12 ? 1 - since / 0.12 : 0;
        const glow = Math.max(near, after);
        arc(RIM + 1.5, 4, 'rgba(10,9,8,0.55)', alpha);
        arc(RIM + 1.5, 1.5 + 2 * glow, light, alpha * (0.45 + 0.55 * glow));
        if (glow > 0) arc(RIM - 4.5, 9, '#ffffff', alpha * glow * glow * 0.9);
        // the ring: a dark edge so it reads on the snow, the light line over it, thickening as it arrives
        const w = 2.5 + 1.8 * near;
        arc(rad, w + 2.5, 'rgba(10,9,8,0.7)', alpha);
        arc(rad, w, light, alpha);
      }
      if (fx && fx.rating !== 'miss' && fx.rating !== 'curve') {
        const a = Math.max(0, 1 - (r.clock - fx.t) / 0.35);
        if (a > 0) {
          arc(RIM - 4.5, 10, fx.rating === 'perfect' ? '#ffffff' : '#9a9a9a', a);
          arc(RIM + 3, 3, fx.rating === 'perfect' ? '#ffffff' : '#9a9a9a', a * 0.8);
        }
      }
      c.globalAlpha = 1;
    }

    // ---------- pause ----------
    function togglePause() {
      if (!R) return;
      if (R.paused) {
        R.paused.remove();
        R.paused = null;
        return;
      }
      letGo();
      const go = el('button', 'mb-btn primary', [el('span', '', t('go')), el('kbd', 'kb-only', 'Esc')], { type: 'button', onclick: () => togglePause() });
      const KEY = 'cham24.v1';
      const filmLabel = () => t(vgp.store.get(KEY, {}).film === false ? 'filmOff' : 'filmOn');
      const film = el('button', 'mb-btn ghost', filmLabel(), { type: 'button' });
      film.addEventListener('click', () => {
        const all = vgp.store.get(KEY, {});
        all.film = all.film === false;
        vgp.store.set(KEY, all);
        film.textContent = filmLabel();
        vgp.film?.enter();
      });
      const quit = el('button', 'mb-btn ghost', t('quit'), { type: 'button', onclick: () => end({ quit: true }) });
      const box = el('div', 'vgp-alp-pause vgp-bob-pause', [el('div', 'vgp-alp-card', [el('h2', '', t('paused')), el('div', 'vgp-alp-btns', [go, film, quit])])]);
      ui().append(box);
      R.paused = box;
      go.focus({ preventScroll: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && R && !R.paused && !R.ending && !R.replaying) togglePause();
    });

    // ---------- one heat ----------
    S.run = (o = {}) => new Promise(async (resolve) => {
      await BW.enter();
      const track = BW.trackOf();
      const groove = BP.groove(track, 'bob1924', BT);
      const st = BP.create(track, 'bob1924', { heat: o.heat || 1, help: o.auto ? 'hard' : o.help || 'normal', groove });
      st.env = BW.env; // the ground, the trunks and the plank walls beyond the banks, for a flight off the track
      BW.resetCrowd?.();
      const sled = BW.makeSled({ number: o.number ?? 10, paint: o.paint });
      BW.world.group.add(sled.group);
      BW.starter(false);
      vgp.film?.enter();
      ui().classList.add('vgp-oly-1924', 'vgp-bob');
      const release = vgp.lockInput();
      S.active = true;
      letGo();
      R = {
        o, st, sled, resolve, release, queue: [], acc: 0, clock: 0, hud: hud({ heat: o.heat || 1, number: o.number ?? 10 }),
        view: o.view === 'pilot' || params.get('view') === 'pilot' ? 'pilot' : 'chase', cam: null, hist: [], rec: [], recN: 0,
        holdT: 2.2, hornDone: false, shake: 0, rang: new Set(), shouted: new Set(), bobT: 0, outT: 0, stopT: 0, auto: !!o.auto,
        lastWall: -9, leanS: 0,
      };
      R.hud.msg(t('horn'), 2.4, 'count');
      SND()?.run(false);
    });

    function end(res) {
      const r = R;
      if (!r) return;
      R = null;
      S.active = false;
      letGo();
      r.paused?.remove();
      r.hud.remove();
      r.replayNode?.remove();
      r.release?.();
      SND()?.run(false);
      r.sled.dispose();
      BW.pusher(null, false);
      ui().classList.remove('vgp-bob');
      r.resolve(res);
    }
    S.debug = () => R;
    S.leave = () => {
      // nothing to do when the bobsleigh is not on screen (olympics.js calls this after every event)
      if (!R && !BW.active && !ui().classList.contains('vgp-bob') && !S.dressed) return;
      S.dressed = false;
      if (R) end({ quit: true });
      ui().classList.remove('vgp-oly-1924', 'vgp-bob');
      BW.leave();
      vgp.film?.leave();
    };

    // the camera (vgp.bob.CAM for trying others)
    const CAM = (S.CAM = { aim: 0.4, back: 4.2, backFast: 3.4, up: 1.1, upFast: 0.9, ahead: 12, roll: 0.7, fov: 58, fovFast: 74, lag: 0.15, tall: { back: 5.4, up: 1.9, fov: 66, fovFast: 78 } });
    const mix = (a, b, k) => a + (b - a) * k;
    vgp.beforeRender((dt) => {
      const r = R;
      if (!r || r.paused) return;
      dt = Math.max(0, Math.min(dt, 0.1));
      r.clock += dt;
      if (r.replaying) return replayFrame(r, dt);
      const st = r.st;
      // the horn: two notes and the starter lifts his hook
      if (st.phase === 'hold') {
        r.holdT -= dt;
        r.queue.length = 0;
        if (r.holdT <= 0) {
          SND()?.horn();
          SND()?.run(true);
          BP.go(st);
          BW.starter(true);
          r.hud.msg(t('push'), 1, 'count go');
        }
      } else if (st.phase !== 'stopped') {
        r.acc += dt;
        let n = 0;
        while (r.acc >= BP.DT && n++ < 14) {
          r.acc -= BP.DT;
          const inp = input(r);
          BP.step(st, inp, BT);
          r.lastInp = inp;
          // the newsreel's record: 30 a second
          if (r.recN++ % 4 === 0) r.rec.push({ t: st.t, s: st.s, u: st.u, w: st.w, v: st.v, wheel: st.wheel, rake: st.brakeAmt, bob: r.bobT > 0 ? 1 : 0, phase: st.phase });
        }
        handle(r);
      }
      if (r.bobT > 0) r.bobT -= dt;
      if (r.shake > 0) r.shake -= dt;
      // the sled and the men
      const f = r.sled.put(st);
      const kNow = BT.at(st.track, st.track.k, st.s);
      r.leanS += (Math.max(-1, Math.min(1, kNow * 18 + st.wheel * 0.4)) - r.leanS) * Math.min(1, dt * 5);
      r.sled.pose({ wheel: st.wheel, rake: st.brakeAmt, lean: r.leanS, bob: r.bobT > 0 ? Math.sin(Math.min(1, (0.35 - r.bobT) / 0.35) * Math.PI) : 0, duck: Math.min(1, st.v / 25), shake: Math.min(1, st.v / 20), t: r.clock });
      // the brakeman pushing at the start
      BW.pusher(r.sled, st.phase === 'push' || st.phase === 'hold', st.phase === 'push' ? st.t / st.P.start.stride : 0, r.o.paint);
      BW.near(st.s);
      camFrame(r, dt, f);
      sound(r);
      r.hud.update(r, dt);
      // the end of the heat
      // (out, and slid to a stop: the physics calls that 'stopped', with st.out kept)
      // off the track: the men thrown off tumble until they lie in the snow
      if (r.throwHeld && --r.throwHeld.n <= 0) {
        r.sled.throwMen?.(r.throwHeld.v, st.seed);
        r.throwHeld = null;
      }
      if (r.sled.loose) {
        // (in the trough, where the world has no ground, they land on the track's floor)
        const gw = r.floorY != null ? (x, z) => BW.groundW(x, z) ?? r.floorY : BW.groundW;
        for (const h of r.sled.stepLoose(dt, gw)) {
          BW.burst([h[0], h[1], h[2]], Math.min(1, h[3] / 9) * 0.6);
          SND()?.thud?.(Math.min(1, h[3] / 9));
        }
      }
      if (!r.gathered && st.out && st.phase === 'stopped') {
        r.gathered = true;
        const p = r.sled.group.position;
        // (the bank shot looks from the track's side: the crowd leaves that side open)
        const c = BW.frame(st.s, 0).p;
        r.gathered = BW.gather?.([p.x, p.y, p.z], 40, st.fly ? [c[0] - p.x, c[2] - p.z] : null) || true;
      }
      if (st.fly) {
        // flying, sliding, at rest: the heat ends once it has lain still a while, after the shot from the bank
        if (st.fly.rest) {
          r.restT = (r.restT || 0) + dt;
          if (r.restT > 1.4 && !r.outCam) {
            r.sled.standUp?.(BW.groundW);
            const side = st.fly.side || 1;
            // the shot from the bank: from the track's side of the sled, 8 m off and 3 m up, at the sled and the men
            const p = r.sled.group.position;
            const c = BW.frame(st.s, 0).p;
            let dx = c[0] - p.x, dz = c[2] - p.z;
            const dl = Math.hypot(dx, dz) || 1;
            dx /= dl;
            dz /= dl;
            const fx = p.x + dx * 8, fz = p.z + dz * 8;
            const gy = BW.groundW(fx, fz);
            const pts = [[p.x, p.y, p.z], ...(r.sled.loose || []).map((L) => L.man.g.position.toArray())];
            const mid = pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length, a[2] + q[2] / pts.length], [0, 0, 0]);
            r.outCam = { from: [fx, (gy ?? p.y) + 3, fz], look: [mid[0], mid[1] + 0.4, mid[2]] };
          }
          if (r.restT > 9 && !r.ending) finishOut(r);
        }
      } else if (st.out?.held && st.phase === 'stopped') {
        // held by the planks and slid to a stop in the track: the crew gets up, the crowd comes; a shot from beyond the
        // inside rim, at the sled and the men
        r.restT = (r.restT || 0) + dt;
        if (r.restT > 1.2 && !r.outCam) {
          const p = r.sled.group.position;
          const pts = [[p.x, p.y, p.z], ...(r.sled.loose || []).map((L) => L.man.g.position.toArray())];
          const mid = pts.reduce((a2, q) => [a2[0] + q[0] / pts.length, a2[1] + q[1] / pts.length, a2[2] + q[2] / pts.length], [0, 0, 0]);
          r.outCam = { from: BW.tripod([st.s - 17, -(st.onSide || 1), 1.5, 6]), look: [mid[0], mid[1] - 0.6, mid[2]] };
        }
        if (r.restT > 9 && !r.ending) finishOut(r);
      } else if (st.phase === 'out' || (st.phase === 'stopped' && st.out && st.time == null)) {
        r.outT += dt;
        if (r.outT > (st.out?.held ? 9 : 3.2) && !r.ending) finishOut(r);
      } else if (st.phase === 'stopped' && st.time != null) {
        r.stopT += dt;
        if (r.stopT > 1.2 && !r.ending) finishRun(r);
      }
    });

    function input(r) {
      const st = r.st;
      const inp = { steer: 0, brake: false, push: false, bob: false };
      if (r.auto) {
        Object.assign(inp, BP.driver(st, {}, BT));
        if (inp.bob) r.bobT = st.loadIn ? 0.35 : 0;
      } else {
        const q = r.queue.shift();
        // at the start W / ↑ for the strides, Space for the load-in, a tap for both (4.1); after it Space is a bob
        if (st.phase === 'push' || st.phase === 'hold') {
          inp.push = q === 'push';
          inp.bob = q === 'bob';
          inp.tap = q === 'tap';
        } else if (q === 'bob') inp.bob = true;
        if (inp.bob && st.phase === 'run') r.bobT = 0.35;
        const key = (held.L ? 1 : 0) - (held.R ? 1 : 0);
        inp.steer = touchSteer.id != null ? touchSteer.v : key;
        inp.brake = held.brake;
        // after the finish, the run-out: the player holds the brake
      }
      if (st.help.steer || st.help.brake) {
        const h = BP.helper(st, BT);
        inp.helpSteer = h.steer;
        if (h.brake) inp.brake = true;
      }
      return inp;
    }

    function handle(r) {
      const st = r.st;
      const snd = SND();
      for (const e of st.events.splice(0)) {
        if (e.type === 'stride') {
          snd?.stride(e.rating === 'perfect' ? 1 : e.rating === 'good' ? 0.6 : 0.2);
          r.hud.msg(t(e.rating), 0.5, e.rating);
        } else if (e.type === 'load') {
          r.hud.msg(t(e.rating), 1.2, e.rating === 'clean' ? 'perfect' : 'miss');
          snd?.hop(e.rating === 'clean' ? 'perfect' : 'miss');
          r.bobT = 0.35;
        } else if (e.type === 'bob') {
          // answered on the beat bar (the word, a flash, the speed it gave); a bob where none is called in the middle
          r.hud.beat(e, r.clock);
          r.bobT = 0.35;
          snd?.hop(e.rating);
        } else if (e.type === 'curve') {
          if (e.name) r.hud.name(e.name);
        } else if (e.type === 'split') {
          const L = r.o.leader;
          const lt = L?.splits?.[st.splits.length - 1];
          const d = lt != null ? e.time - lt : null;
          r.hud.split(`${e.name}  ${fmt(e.time)}${d != null ? `  ${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}` : ''}`, d == null ? '' : d <= 0 ? 'good' : 'bad');
        } else if (e.type === 'wall') {
          snd?.scrape(Math.min(1, e.hit / 3));
          r.shake = 0.35;
        } else if (e.type === 'finish') {
          r.hud.msg(fmt(e.time), 3.5, 'ok');
          snd?.shout();
          if (!r.auto) r.hud.split(t('stop'), '');
        } else if (e.type === 'straw') {
          r.hud.msg(t('straw'), 3, '');
          snd?.shout();
          r.straw = true;
          const sp = r.sled.group.position;
          BW.gather?.([sp.x, sp.y, sp.z], 20);
        } else if (e.type === 'out') {
          r.hud.msg(`${t(e.kind === 'overturn' ? 'overturn' : 'over')}`, 3, 'bad');
          if (e.kind === 'over' || e.kind === 'air') {
            // into the air (bob-physics.js 3.3): the crowd cries out; the camera follows the flight
            snd?.gasp?.();
            snd?.shout();
            snd?.run(false);
          } else {
            snd?.crash();
            // the shot from the bank: a tripod outside, looking back at the sled in the snow
            // (held by the planks it slides on down the track on its side: the chase follows, the shot comes at the stop)
            const side = st.side || 1;
            if (!e.held) r.outCam = { from: BW.tripod([e.s + 9, side, 5, 2.6]) };
          }
        } else if (e.type === 'planks') {
          // the plank wall on the rim: broken through, tipped over, or held
          const wp = BW.toWorld(e.p);
          if (e.kind === 'broken') BW.breakPlanks?.(wp);
          else if (e.kind !== 'clear') BW.burst(wp, e.kind === 'held' ? 0.4 : 0.6, true);
          if (e.kind !== 'clear') {
            snd?.crack?.(e.kind === 'broken' ? 1 : 0.6);
            r.shake = 0.6;
          }
          if ((e.kind === 'broken' || e.kind === 'top') && r.throwAtPlanks && st.fly) r.sled.throwMen?.(st.fly.v, st.seed);
          if (e.kind === 'held') {
            // held: the sled falls back onto its side and the crew spills out along the track's floor
            st.out.held = true;
            const fr = BW.frame(e.s, 0);
            const v = Math.min(12, st.v) * 0.45;
            r.floorY = fr.p[1];
            // (a frame later, from where the sled lies back in the track, not from the planks)
            r.throwHeld = { v: [fr.f[0] * v - fr.L[0] * e.side * 1.2, 0, fr.f[2] * v - fr.L[2] * e.side * 1.2], n: 2 };
          }
        } else if (e.type === 'leave') {
          // a fast roll off the rim throws them in the air
          // (where a plank wall stands on that rim, the men stay in until the planks have held or given way)
          const pw = (st.env?.planks || []).some((q) => q.side === st.fly?.side && st.fly.s >= q.s0 && st.fly.s <= q.s1);
          if (st.fly && Math.abs(st.fly.spin[0]) > 2.6) {
            if (pw) r.throwAtPlanks = true;
            else r.sled.throwMen?.(st.fly.v, st.seed);
          }
        } else if (e.type === 'impact' || e.type === 'tree') {
          const k = Math.min(1, (e.type === 'tree' ? 6 : e.into) / 6);
          BW.burst(BW.toWorld(e.p), k);
          if (k > 0.25) {
            snd?.crack?.(k);
            r.shake = 0.5 * k + 0.2;
          }
          if (!r.cried && k > 0.3) {
            r.cried = true;
            snd?.crash();
          }
          if (st.fly && (e.type === 'tree' || e.into > 2.5)) r.sled.throwMen?.(st.fly.v, st.seed);
        }
      }
    }

    function camFrame(r, dt, f) {
      const st = r.st;
      const wide = Math.max(0, Math.min(1, ((camera.aspect || 1.78) - 0.6) / 0.9));
      if (st.fly && !r.outCam) {
        // the flight: behind and a little above, watching it come down; it keeps the last way it went once stopped
        const p = r.sled.group.position;
        const V = st.fly.v;
        const hv = Math.hypot(V[0], V[2]);
        if (hv > 0.5) r.flyDir = [V[0] / hv, V[2] / hv];
        const d = r.flyDir || [Math.cos(st.fly.head), Math.sin(st.fly.head)];
        const want = [p.x - d[0] * 7.5, p.y + 3.4, p.z - d[1] * 7.5];
        const gy = BW.groundW(want[0], want[2]);
        if (gy != null) want[1] = Math.max(want[1], gy + 1.6);
        if (!r.flyFrom) r.flyFrom = r.cam?.from ? r.cam.from.slice() : want;
        const kk = Math.min(1, dt * 4);
        for (let i = 0; i < 3; i++) r.flyFrom[i] += (want[i] - r.flyFrom[i]) * kk;
        r.cam = { from: r.flyFrom.slice(), look: [p.x, p.y + 0.5, p.z], fov: 60 };
        BW.view(r.cam);
        return;
      }
      if (r.outCam) {
        const p = r.sled.group.position;
        BW.view({ from: r.outCam.from, look: r.outCam.look || [p.x, p.y + 0.4, p.z], fov: 50 });
        return;
      }
      // the push: behind and above the brakeman, a little to the left, down the apron (the sled, the five, the starter
      // and the first metres of track all seen); eased into the chase once he is aboard
      if (st.phase === 'push') {
        const p = r.sled.group.position;
        const fr = BW.frame(Math.max(st.track.s0, st.s), 0);
        const P = BW.pusherPos?.() || [p.x - fr.f[0] * 3.6, p.y, p.z - fr.f[2] * 3.6];
        // (aimed at the sled's bow, low: his feet stay above the start's bar, the apron ahead in the upper third)
        const from = [P[0] - fr.f[0] * 3 + fr.L[0] * 0.8, P[1] + 1.9, P[2] - fr.f[2] * 3 + fr.L[2] * 0.8];
        const want = { from, look: [p.x + fr.f[0] * 1.5, p.y - 0.4, p.z + fr.f[2] * 1.5], fov: 58 };
        r.cam = r.cam && !r.cam.chase && r.cam.push ? { ...want, from: r.cam.from.map((v, i) => v + (from[i] - v) * Math.min(1, dt * 6)), push: true } : { ...want, push: true };
        r.easeT = 0;
        BW.view(r.cam);
        return;
      }
      // the start: from the crowd's place by the sled (still 4) until the horn; on the right, so the starter at the
      // bow (on the left) stands beyond the sled in the picture, not against the lens
      if (st.phase === 'hold') {
        const p = r.sled.group.position;
        const fr = BW.frame(0.2, 0);
        const from = [p.x + fr.f[0] * 1.8 - fr.L[0] * 4.2, p.y + 1.7, p.z + fr.f[2] * 1.8 - fr.L[2] * 4.2];
        const want = { from, look: [p.x - fr.f[0] * 0.6, p.y + 0.5, p.z - fr.f[2] * 0.6], fov: 52 };
        r.cam = want;
        BW.view(want);
        return;
      }
      if (r.view === 'pilot') {
        const m = r.sled.body.matrixWorld;
        r.sled.group.updateMatrixWorld(true);
        const V = (x, y, z) => {
          const e = m.elements;
          return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
        };
        const from = V(0.15, 1.17, 0);
        const look = V(12, -0.6, 0);
        const upP = V(0, 1, 0), o0 = V(0, 0, 0);
        r.sled.men[0].torso.children[0].visible = false;
        BW.view({ from, look, up: [upP[0] - o0[0], upP[1] - o0[1], upP[2] - o0[2]], fov: 72 });
        r.pilotHidden = true;
        return;
      }
      if (r.pilotHidden) {
        r.sled.men[0].torso.children[0].visible = true;
        r.pilotHidden = false;
      }
      // the chase: the sled's line a little late (the tail going out is seen)
      r.hist.push({ u: st.u, s: st.s, psi: f.psi, t: r.clock });
      while (r.hist.length > 2 && r.clock - r.hist[0].t > CAM.lag) r.hist.shift();
      const lag = r.hist[0];
      const k = Math.min(1, st.v / 25);
      const back = mix(mix(CAM.tall.back, CAM.back, wide), CAM.backFast, k);
      const upH = mix(mix(CAM.tall.up, CAM.up, wide), CAM.upFast, k * wide);
      const sc = st.s - back;
      // behind the sled where it is on the bank (its place across and its height on the wall, 0.15 s late)
      const side = lag.u >= 0 ? 1 : -1;
      const uRim = BT.wall(st.track, sc, side).uRim - 0.15;
      const uc = Math.max(-uRim, Math.min(uRim, lag.u));
      const fc = BW.frame(sc, uc);
      const roll = (reducedRoll() ? 0.35 : CAM.roll) * lag.psi;
      // up along the wall's normal (towards the trough's middle on a bank) and a little straight up
      let from = [fc.p[0] + fc.n[0] * upH, fc.p[1] + fc.n[1] * upH + 0.25 + (1 - fc.n[1]) * 0.3, fc.p[2] + fc.n[2] * upH];
      // aimed between the sled and its line ahead, so the sled stays in the middle of the picture
      const fs = BW.frame(st.s, st.u), fa = BW.frame(st.s + CAM.ahead * 0.6, lag.u);
      const sp = [fs.p[0] + fs.n[0] * 0.6, fs.p[1] + fs.n[1] * 0.6, fs.p[2] + fs.n[2] * 0.6];
      const ap = [fa.p[0] + fa.n[0] * 0.5, fa.p[1] + fa.n[1] * 0.5, fa.p[2] + fa.n[2] * 0.5];
      const look = sp.map((v, i) => v + (ap[i] - v) * CAM.aim);
      // shake: the rattle (small and fast), a wall (one knock), the brake (a judder); none with reduced motion
      if (!BW.reduced) {
        const amp = 0.012 * Math.min(1, st.v / 15) * st.ice.rattle + (r.shake > 0 ? 0.08 * r.shake : 0) + 0.02 * st.brakeAmt;
        from = from.map((x, i) => x + (Math.random() - 0.5) * amp * (i === 1 ? 1 : 0.6));
      }
      const up = [Math.sin(roll) * -fc.L[0], Math.cos(roll), Math.sin(roll) * -fc.L[2]];
      const fov = mix(mix(CAM.tall.fov, CAM.fov, wide), mix(CAM.tall.fovFast, CAM.fovFast, wide), Math.min(1, st.v / 28));
      if (!r.cam || (!r.cam.chase && !r.cam.push)) r.cam = { from, look, up, fov, chase: true };
      // from the push's camera into the chase over about a second
      r.easeT = (r.easeT ?? 1) + dt;
      const kk = Math.min(1, dt * mix(4.5, 10, Math.min(1, r.easeT / 0.7)));
      r.cam = { from: r.cam.from.map((v, i) => v + (from[i] - v) * kk), look: r.cam.look.map((v, i) => v + (look[i] - v) * Math.min(1, dt * 14)), up, fov, chase: true };
      BW.view(r.cam);
    }
    const reducedRoll = () => BW.reduced;

    function sound(r) {
      const st = r.st, snd = SND();
      if (!snd) return;
      const t2 = st.track;
      // the bell men: each rings as the sled comes
      for (const b of BW.bells || []) if (!r.rang.has(b.n) && st.s > b.s - 35 && st.s < b.s) {
        r.rang.add(b.n);
        BW.bell(b.n);
        snd.bell();
      }
      // a shout from the knots of people at the named curves' exits and the last 250 m
      for (const c of t2.curves) if (c.named && !r.shouted.has(c.n) && st.s > c.sOut && st.s < c.sOut + 15 && st.phase === 'run') {
        r.shouted.add(c.n);
        snd.shout();
      }
      const near = st.s > t2.length - 250 || t2.curves.some((c) => c.named && st.s > c.sOut - 5 && st.s < c.sOut + 25);
      const g = st.groove ? st.groove[Math.max(0, Math.min(st.groove.length - 1, Math.round(st.s - t2.s0)))] : 0;
      snd.update({ v: st.phase === 'out' || st.phase === 'stopped' ? 0 : st.v, load: st.load, scrub: Math.min(1, Math.abs(st.Fr - st.P.damp * st.w) / 6), sheen: Math.abs(st.u - g) < 0.25 ? 1 : 0, rattle: st.ice.rattle * 0.8, brake: st.brakeAmt, crowd: near ? 1 : 0.2 });
    }

    // ---------- the end of a heat ----------
    async function finishOut(r) {
      r.ending = true;
      const st = r.st;
      const kind = st.out?.kind || 'over';
      await vgp.film?.card({ lines: [kind === 'over' ? 'Sorti de la piste' : 'Renversé', t(kind === 'over' ? 'over' : 'overturn')], hold: 4 });
      if (R !== r) return;
      end({ time: null, out: kind, s: st.out?.s, wallHits: st.wallHits, splits: st.splits, strides: st.strides, bobs: st.bobs });
    }
    async function finishRun(r) {
      r.ending = true;
      const st = r.st;
      SND()?.run(false);
      if (r.o.replay !== false && r.rec.length > 60) await replay(r);
      if (R !== r) return;
      end({ time: st.time, out: null, wallHits: st.wallHits, splits: st.splits, strides: st.strides, bobs: st.bobs, straw: !!r.straw });
    }

    // ---------- the newsreel: five tripods, the sled passing each, at the film's speed ----------
    function replay(r) {
      return new Promise((resolve) => {
        const shots = BW.shots().map((sh) => {
          const i0 = r.rec.findIndex((f) => f.s >= sh.s0);
          let i1 = r.rec.findIndex((f) => f.s >= sh.s1);
          if (i1 < 0) i1 = r.rec.length - 1;
          return { ...sh, i0, i1 };
        }).filter((sh) => sh.i0 >= 0 && sh.i1 > sh.i0);
        if (!shots.length) return resolve();
        r.replaying = true;
        r.skipReplay = false;
        r.shots = shots;
        r.shotI = 0;
        r.rt = r.rec[shots[0].i0].t;
        r.replayDone = resolve;
        r.hud.node.classList.add('replay');
        r.replayNode = el('div', 'vgp-bob-replay', t('replay'));
        ui().append(r.replayNode);
      });
    }
    function replayFrame(r, dt) {
      const sh = r.shots[r.shotI];
      r.rt += dt * 1.25; // the film's speed
      const recs = r.rec;
      let i = sh.i0;
      while (i < sh.i1 && recs[i + 1].t <= r.rt) i++;
      const a = recs[i], b = recs[Math.min(recs.length - 1, i + 1)];
      const k = b.t > a.t ? Math.max(0, Math.min(1, (r.rt - a.t) / (b.t - a.t))) : 0;
      const fr = { s: a.s + (b.s - a.s) * k, u: a.u + (b.u - a.u) * k, w: a.w + (b.w - a.w) * k, v: a.v + (b.v - a.v) * k };
      r.sled.put(fr);
      r.sled.pose({ wheel: a.wheel, rake: a.rake, lean: Math.max(-1, Math.min(1, BT.at(r.st.track, r.st.track.k, fr.s) * 18)), bob: a.bob, duck: Math.min(1, fr.v / 25), t: r.clock });
      BW.pusher(r.sled, a.phase === 'push', a.t / r.st.P.start.stride, r.o.paint);
      BW.near(fr.s, 80, 200);
      const from = BW.tripod(sh.from);
      const look0 = BW.point(sh.look, sh.lookU || 0, 0.6);
      const p = r.sled.group.position;
      const pan = 0.65;
      BW.view({ from, look: [look0[0] + (p.x - look0[0]) * pan, look0[1] + (p.y + 0.6 - look0[1]) * pan, look0[2] + (p.z - look0[2]) * pan], fov: sh.fov || 44 });
      if (r.skipReplay || i >= sh.i1 - 1) {
        r.shotI++;
        if (r.skipReplay || r.shotI >= r.shots.length) {
          r.replaying = false;
          r.replayNode?.remove();
          r.replayNode = null;
          r.hud.node.classList.remove('replay');
          const done = r.replayDone;
          r.replayDone = null;
          done?.();
          return;
        }
        r.rt = recs[r.shots[r.shotI].i0].t;
      }
    }

    // ---------- the opening (6.3): the valley, the cards, the start with its crowd ----------
    S.opening = async (o = {}) => {
      await BW.enter();
      vgp.film?.enter();
      ui().classList.add('vgp-oly-1924', 'vgp-bob');
      const tr = BW.trackOf();
      const iris = el('div', 'vgp-bob-iris');
      ui().append(iris);
      // the valley from above the finish (still 2)
      const fin = BW.finishPlace.p;
      BW.all();
      BW.view({ from: [fin[0] + 30, fin[1] + 40, fin[2] - 40], look: [fin[0] - 400, fin[1] - 60, fin[2] + 200], fov: 50 });
      requestAnimationFrame(() => iris.classList.add('open'));
      const card = (lines, hold) => (vgp.film?.card ? vgp.film.card({ lines, hold }) : Promise.resolve('next'));
      let how = await card(['LE BOBSLEIGH', 'Piste des Pèlerins, 2 février 1924'], 4);
      if (how !== 'skip') {
        // the start, the crowd round the waiting sleds
        const sp = BW.startPlace;
        BW.near(0);
        BW.view({ from: [sp.p[0] + sp.f[0] * 7 + sp.L[0] * 5, sp.p[1] + 2.2, sp.p[2] + sp.f[2] * 7 + sp.L[2] * 5], look: [sp.p[0] - sp.f[0] * 6, sp.p[1] + 0.6, sp.p[2] - sp.f[2] * 6], fov: 55 });
        how = await card([vgp.t({ en: '1,370 metres · 19 curves', nb: '1370 meter · 19 svinger' }), vgp.t({ en: `From 1,210 m down to 1,054 m. ${o.runs || 4} heats, the times added.`, nb: `Fra 1210 m ned til 1054 m. ${o.runs || 4} omganger, tidene lagt sammen.` })], 5);
      }
      iris.remove();
      void tr;
    };

    // ---------- practice: from the menu or ?bob=1924 ----------
    S.practice = async (o = {}) => {
      let heat = o.heat || +(params.get('heat') || 1) || 1;
      for (;;) {
        const res = await S.run({ heat, help: vgp.olympics?.help?.() || o.help || 'normal', number: 10, auto: o.auto ?? params.get('auto') === '1', view: o.view, practice: true });
        if (res.quit) break;
        const st = S.store();
        if (res.time != null && (!st.best || res.time < st.best)) S.save({ best: res.time });
        const lines = [res.time != null ? `${t('time')}  ${fmt(res.time)}` : t(res.out === 'over' ? 'over' : 'overturn'), `${t('best')}  ${fmt(S.store().best)}`];
        const again = await new Promise((resolve) => {
          const btns = el('div', 'vgp-bob-btns', [
            el('button', 'mb-btn primary', t('again'), { type: 'button', onclick: () => (box.remove(), resolve(true)) }),
            el('button', 'mb-btn ghost', t('leave'), { type: 'button', onclick: () => (box.remove(), resolve(false)) }),
          ]);
          const box = el('div', 'vgp-card24-layer vgp-bob-result', el('div', 'vgp-card24', [el('i', 'fan top'), el('i', 'fan bottom'), el('i', 'grain'), el('div', 'body', [el('h2', '', 'Piste des Pèlerins'), el('p', '', t('practice')), ...lines.map((l) => el('p', '', l))]), btns]));
          ui().append(box);
          box.querySelector('button')?.focus({ preventScroll: true });
        });
        if (!again) break;
        heat = (heat % 4) + 1;
      }
      S.leave();
      vgp.emit?.('bobPracticeEnd');
    };

    // ?bob=1924: straight to a run
    if (params.get('bob') === '1924') {
      setTimeout(() => {
        S.practice({ auto: params.get('auto') === '1', view: params.get('view') || undefined });
      }, 600);
    }
  });
})();
