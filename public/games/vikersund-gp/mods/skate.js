// Vikersund GP mods: one speed skating race at Bislett, Oslo 1952. See vikersund-gp/SKATING.md, step S3.
//
//   vgp.skate.race({ D, lane, me, opp, frac, records, title, pair }) -> Promise<{ time, laps, opp } | { quit: true }>
//     D: 500 | 1500 | 5000 | 10000; lane: 'inner' | 'outer' (the player's start lane); me / opp: { name, nation },
//     opp.time: the opponent's real 1952 time; frac: where the pair skates in the day (0 first, 1 last: soft ice on
//     the 10,000 m); records: { wr, wrBy, or, orBy } in seconds; title: the event's name; pair: its number, as the bib.
// Keys: the strokes come as markers sliding out from the middle of the stride bar, left, right, left, … on the beat.
// The running start's markers (the first P.C.oneKey) slide out in pairs to both gates, which read Space: one key (or a
// tap anywhere; ← and → count too), his feet alternating by themselves. Then the gates turn into L and R, with a cue
// as the first single marker comes: ← (or A) as one lands in the left gate, → (or D) in the right (or a tap on that
// half of the screen); Space then does nothing. Each press is
// rated Perfect, Good or Miss. He leans into the turns by himself. Shift is the sprint with the arms swinging (the
// markers come faster); Esc pauses. The simulation is skate-physics.js.
(() => {
  'use strict';
  const vgp = window.__vgp;
  const P = window.SkatePhysics;
  if (!vgp || !P) return;
  const TX = {
    ready: { en: 'Go to the start…', nb: 'Gå til start…' },
    set: { en: 'Ready…', nb: 'Klar…' },
    perfect: { en: 'Perfect!', nb: 'Perfekt!' },
    good: { en: 'Good', nb: 'Bra' },
    miss: { en: 'Miss', nb: 'Bom' },
    wide: { en: 'Drifting wide: hit the markers in the turn', nb: 'Glir utover: treff markørene i svingen' },
    bank: { en: 'Into the snowbank!', nb: 'I snøkanten!' },
    bell: { en: 'The bell: last lap!', nb: 'Klokka: siste runde!' },
    yield: { en: 'Crossing: the inner lane has right of way', nb: 'Veksling: indre bane har forkjørsrett' },
    gave: { en: 'Crossing: your right of way', nb: 'Veksling: din forkjørsrett' },
    go2: { en: 'Go!', nb: 'Gå!' },
    helpHead: { en: 'Space as the markers land in the gates', nb: 'Mellomrom når markørene lander i portene' },
    help: { en: 'Space, then ← A left · → D right · Shift sprint · Esc pause', nb: 'Mellomrom, så ← A venstre · → D høyre · Shift spurt · Esc pause' },
    helpTouch: { en: 'Tap as the markers land, then the left or right half', nb: 'Trykk når markørene lander, så venstre eller høyre halvdel' },
    space: { en: 'Space', nb: 'Mellomrom' },
    tapKey: { en: 'Tap', nb: 'Trykk' },
    switchLR: { en: 'Left · Right', nb: 'Venstre · Høyre' },
    sprint: { en: 'Sprint', nb: 'Spurt' },
    lap: { en: 'Lap', nb: 'Runde' },
    toGo: { en: 'to go', nb: 'igjen' },
    legs: { en: 'Legs', nb: 'Krefter' },
    paused: { en: 'Paused', nb: 'Pause' },
    pause: { en: 'Pause', nb: 'Pause' },
    go: { en: 'Continue', nb: 'Fortsett' },
    quit: { en: 'Leave the event', nb: 'Forlat øvelsen' },
    inner: { en: 'inner lane', nb: 'indre bane' },
    outer: { en: 'outer lane', nb: 'ytre bane' },
  };
  const t = (k) => vgp.t(TX[k]);
  const fmt = (s) => (vgp.alpine?.fmt ? vgp.alpine.fmt(s, true) : s.toFixed(1));
  const S = (vgp.skate = { active: false, TX });

  vgp.ready((game) => {
    const SW = vgp.skateWorld;
    if (!SW) return;
    const el = vgp.el;
    let R = null; // the race under way

    // ---------- keys ----------
    const MAP = { ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R', Space: 'S', ShiftLeft: 'sprint', ShiftRight: 'sprint' };
    const held = { sprint: false };
    vgp.onKey((ev) => {
      if (!S.active || !R) return false;
      if (ev.code === 'Escape') {
        if (ev.type === 'keydown' && !ev.repeat && R.started) togglePause();
        return true;
      }
      const k = MAP[ev.code];
      if (!k) return !(ev.target instanceof HTMLElement && ev.target.closest('button'));
      const down = ev.type === 'keydown';
      if (k === 'L' || k === 'R' || k === 'S') {
        if (down && !ev.repeat) R.queue.push(k);
      } else held[k] = down;
      return true;
    });
    const letGo = () => Object.keys(held).forEach((k) => (held[k] = false));
    window.addEventListener('blur', letGo);
    // touch (and the mouse): a tap on the left or the right half of the screen is the left or the right press (on the
    // running start's markers either counts)
    window.addEventListener('pointerdown', (ev) => {
      if (!S.active || !R || R.paused || (ev.target instanceof Element && ev.target.closest('button, .vgp-skt-card, .vgp-alp-pause'))) return;
      const foot = ev.clientX < window.innerWidth / 2 ? 'L' : 'R';
      if (ev.pointerType === 'touch') R.hud.tapped(foot);
      if (R.started) R.queue.push(foot);
      ev.preventDefault();
    }, { capture: true, passive: false });

    // ---------- sound: the pistol, the brass bell, the blades, the crowd ----------
    let ac = null, out = null, noiseBuf = null, crowd = null;
    const level = () => (game.settings?.muted ? 0 : 0.6 * (game.settings?.volume ?? 0.7));
    function audio() {
      if (ac || !level()) return ac;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      out = ac.createGain();
      out.gain.value = level();
      out.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return ac;
    }
    function noise(dur, freq, q, gain, type = 'bandpass') {
      if (!audio()) return;
      const s = ac.createBufferSource();
      s.buffer = noiseBuf;
      const f = ac.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ac.createGain();
      const now = ac.currentTime;
      g.gain.setValueAtTime(gain, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      s.connect(f).connect(g).connect(out);
      s.start(now, Math.random());
      s.stop(now + dur + 0.05);
    }
    const pistol = () => {
      noise(0.5, 1200, 0.5, 1.4, 'lowpass');
      noise(0.08, 3000, 0.7, 1.2);
    };
    function bell() {
      if (!audio()) return;
      const now = ac.currentTime;
      for (let r = 0; r < 6; r++) for (const [f, a] of [[880, 0.25], [2290, 0.12], [3540, 0.06]]) {
        const o = ac.createOscillator();
        o.frequency.value = f;
        const g = ac.createGain();
        const t0 = now + r * 0.28;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(a, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2);
        o.connect(g).connect(out);
        o.start(t0);
        o.stop(t0 + 1.3);
      }
    }
    const stroke = (q) => noise(0.22, 2400 + q * 1500, 1.2, 0.12 + 0.1 * q);
    function crowdOn(on) {
      if (!audio()) return;
      if (on && !crowd) {
        const s = ac.createBufferSource();
        s.buffer = noiseBuf;
        s.loop = true;
        const f = ac.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 600;
        f.Q.value = 0.6;
        const g = ac.createGain();
        g.gain.value = 0.05;
        s.connect(f).connect(g).connect(out);
        s.start();
        crowd = { s, g };
      } else if (!on && crowd) {
        crowd.s.stop();
        crowd = null;
      }
    }

    // ---------- the HUD: the same broadcast as the alpine events (alpine.js), its look in mods.css and theme.css ----------
    // The title plate top left (the pair as the bib, the event, the lane) with the records under it; the clock plate top
    // right with the laps, and chips under it for the other skater and each lap against the gold schedule; the stride
    // gates at the foot of the picture, under the skater. The markers move by transform alone.
    const ui = () => vgp.ui() || document.body;
    function hud(o) {
      const plain = (s) => String(s).replace(/</g, '&lt;');
      const node = el('div', 'vgp-alp-hud vgp-skt-hud');
      node.innerHTML = `
<div class="vgp-skt-head"><div class="vgp-alp-title vgp-skt-title"><span class="vgp-alp-bib">${o.pair ?? ''}</span><span>${plain(o.me?.nation || '')}  ${plain(o.title)}</span><span class="vgp-alp-beat lane"></span></div>
<div class="vgp-skt-recs"><span><b>WR</b> ${fmt(o.records.wr)} <i>${plain(o.records.wrBy)}</i></span><span><b>OR</b> ${fmt(o.records.or)} <i>${plain(o.records.orBy)}</i></span></div>
<button type="button" class="vgp-alp-tp" aria-label="${t('pause')}">❚❚</button></div>
<div class="vgp-alp-top"><div class="vgp-alp-clock"><div class="vgp-alp-time">0.0</div><div class="vgp-alp-sub lapinfo"></div></div>
<div class="vgp-alp-split show vgp-skt-opp"></div><div class="vgp-alp-split vgp-skt-lap"></div></div>
<div class="vgp-alp-msg"></div>
<div class="vgp-alp-help vgp-skt-help"><b class="kb-only">${t('helpHead')}</b><b class="touch-only">${t('helpTouch')}</b><span class="kb-only">${t('help')}</span></div>
<div class="vgp-skt-stride"><div class="rail"><i class="zone zL"></i><i class="zone zR"></i><i class="mid"></i></div><div class="marks"></div>
<div class="gate gL"><span class="k">L</span><span class="k1"><span class="kb-only">${t('space')}</span><span class="touch-only">${t('tapKey')}</span></span></div><div class="gate gR"><span class="k">R</span><span class="k1"><span class="kb-only">${t('space')}</span><span class="touch-only">${t('tapKey')}</span></span></div>
<div class="read"><span class="spd"><b>0</b> km/h</span><span class="legs"><small>${t('legs')}</small><span class="bar"><i></i></span><span class="tag">${t('sprint')}</span></span></div></div>
<div class="vgp-alp-touch vgp-skt-touch"><div class="vgp-skt-tap tL"><b>‹</b><span class="pk">L</span><span class="p1">${t('tapKey')}</span></div><div class="vgp-skt-tap tR"><span class="pk">R</span><span class="p1">${t('tapKey')}</span><b>›</b></div></div>`;
      ui().append(node);
      const q = (s) => node.querySelector(s);
      const msgEl = q('.vgp-alp-msg');
      const help = q('.vgp-skt-help');
      const stride = q('.vgp-skt-stride');
      const marksEl = q('.marks');
      const gate = { L: q('.gL'), R: q('.gR') };
      const tap = { L: q('.tL'), R: q('.tR') };
      q('.vgp-alp-tp').addEventListener('click', () => R?.started && !R.st.done && togglePause());
      // write a text or a class only when it changes: the HUD runs every frame
      const put = (e, k, v) => {
        if (e['_' + k] === v) return;
        e['_' + k] = v;
        if (k === 'text') e.textContent = v;
        else if (k === 'className') e.className = v;
        else e.style[k] = v;
      };
      const els = { time: q('.vgp-alp-time'), lap: q('.lapinfo'), opp: q('.vgp-skt-opp'), split: q('.vgp-skt-lap'), spd: q('.spd b'), bar: q('.bar i'), lane: q('.lane') };
      let half = 0; // half the stride's width in px, for the markers' transforms
      const measure = () => (half = stride.clientWidth / 2);
      measure();
      window.addEventListener('resize', measure);
      let msgT = 0, helpT = null, splitT = 0, done = false, cued = false;
      const fx = { L: null, R: null }; // the rating on each gate: { cls, t }
      const marks = new Map(); // marker k -> its element
      const oppName = String(o.opp?.name || '').split(' ').pop();
      return {
        node,
        /** flash a rating on a gate: the word and a burst, fresh elements so their animations start again */
        rate(foot, cls) {
          fx[foot] = { cls, t: cls === 'miss' ? 0.4 : 0.26 };
          const g = gate[foot];
          g.querySelectorAll('.word, .burst').forEach((n) => n.remove());
          g.append(el('b', `word ${cls}`, t(cls)), el('i', `burst ${cls}`));
        },
        /** a tap on a half of the screen lights its pad */
        tapped(foot) {
          const p = tap[foot];
          p.classList.remove('on');
          void p.offsetWidth;
          p.classList.add('on');
        },
        msg(text, s = 1.6, cls = '') {
          msgEl.textContent = text;
          msgEl.className = `vgp-alp-msg show ${cls}`;
          msgT = s;
        },
        lap(n, time, diff) {
          els.split.textContent = `${t('lap')} ${n}  ${fmt(time)}  ${diff <= 0 ? '−' : '+'}${Math.abs(diff).toFixed(1)}`;
          els.split.className = `vgp-alp-split vgp-skt-lap show ${diff <= 0 ? 'good' : 'bad'}`;
          splitT = 3;
        },
        update(r, dt) {
          const st = r.st;
          if (msgT > 0 && (msgT -= dt) <= 0) msgEl.classList.remove('show');
          if (splitT > 0 && (splitT -= dt) <= 0) els.split.classList.remove('show');
          if (r.started && helpT == null) helpT = 4;
          if (helpT > 0 && (helpT -= dt) <= 0) help.classList.add('gone');
          if (st.done && !done) {
            done = true;
            this.msg(fmt(st.finish), 4, 'ok');
          }
          put(els.time, 'text', fmt(st.done ? st.finish : st.t));
          const laps = Math.ceil(P.DIST[st.D].laps);
          const lapsLeft = Math.ceil((st.D - st.s) / 400 - 1e-6);
          put(els.lap, 'text', `${t('lap')} ${Math.min(laps, Math.max(1, laps - lapsLeft + 1))}/${laps} · ${Math.max(0, Math.round(st.D - st.s))} m ${t('toGo')}`);
          const lead = Math.round(st.s - r.oppS);
          put(els.opp, 'text', `${oppName}  ${lead > 0 ? '+' : lead < 0 ? '−' : '±'}${Math.abs(lead)} m`);
          put(els.opp, 'className', `vgp-alp-split show vgp-skt-opp${lead > 0 ? ' good' : lead < 0 ? ' bad' : ''}`);
          put(els.lane, 'text', t(st.lane));
          put(els.spd, 'text', (st.v * 3.6).toFixed(0));
          put(els.bar, 'transform', `scaleX(${st.tank.toFixed(3)})`);
          const due = P.marker(st.next);
          // the running start (its markers due): one key, both gates read Space; then they turn into L and R
          const one = due.one && !st.done;
          if (node._one !== one) node.classList.toggle('one', (node._one = one));
          put(stride, 'className', `vgp-skt-stride${st.sprint ? ' sprint' : ''}${st.tank < 0.2 ? ' low' : ''}${r.started ? '' : ' wait'}${one ? ' one' : ''}`);
          // the cue for the change, as the first single marker sets off (a few start markers still to come)
          const first = P.marker(P.C.oneKey + 1);
          if (!cued && r.started && st.beat >= first.due - P.C.ahead) {
            cued = true;
            this.msg(t('switchLR'), 2, 'count lr');
          }
          // the markers: k slides from the middle (pos 1) to its gate (pos 0), C.ahead beats; a pressed one is gone, a
          // missed one slides on past the gate and fades. A running start's marker is a pair, one to each gate.
          const fast = P.beatOf(st) < P.C.beat - 0.01;
          const seen = new Set();
          for (let k = Math.max(1, st.next - 2); k <= st.next + P.C.ahead + 1; k++) {
            const m = P.marker(k);
            const pos = (m.due - st.beat) / P.C.ahead;
            const res = r.res[k];
            if (pos > 1.0001 || res === 'hit' || pos < -0.3) continue;
            for (const side of m.one ? [-1, 1] : [m.foot === 'L' ? -1 : 1]) {
              const id = `${k}${side}`;
              seen.add(id);
              let e = marks.get(id);
              if (!e) {
                e = el('i', 'mk');
                marksEl.append(e);
                marks.set(id, e);
              }
              const x = side * (1 - pos) * 0.88 * half;
              put(e, 'transform', `translate3d(${x.toFixed(1)}px,0,0) skewX(-14deg)`);
              // past the gate it can still be pressed (late) for half a beat; a Miss turns red; both fade out. The first
              // single marker after the start is marked out.
              put(e, 'className', `mk${res === 'miss' ? ' gone' : fast ? ' fast' : ''}${pos < 0.1 && pos > -0.1 && res !== 'miss' ? ' near' : ''}${k === first.k ? ' first' : ''}`);
              put(e, 'opacity', (pos < 0 ? Math.max(0, 1 + pos / 0.3) * 0.85 : !r.started ? 0.5 : Math.min(1, (1 - pos) / 0.12 + 0.15)).toFixed(2));
            }
          }
          for (const [k, e] of marks) if (!seen.has(k)) (e.remove(), marks.delete(k));
          for (const f of ['L', 'R']) {
            const x = fx[f];
            if (x && (x.t -= dt) <= 0) fx[f] = null;
            const near = r.started && !st.done && (one || due.foot === f) && Math.abs(due.due - st.beat) < 0.2;
            put(gate[f], 'className', `gate g${f}${fx[f] ? ` ${fx[f].cls}` : near ? ' due' : ''}`);
          }
        },
        remove() {
          window.removeEventListener('resize', measure);
          node.remove();
        },
      };
    }

    // ---------- pause: the alpine pause card ----------
    function togglePause() {
      if (!R) return;
      if (R.paused) {
        R.paused.remove();
        R.paused = null;
        return;
      }
      letGo();
      const go = el('button', 'mb-btn primary', [el('span', '', t('go')), el('kbd', 'kb-only', 'Esc')], { type: 'button', onclick: () => togglePause() });
      const quit = el('button', 'mb-btn ghost', t('quit'), { type: 'button', onclick: () => end({ quit: true }) });
      const box = el('div', 'vgp-alp-pause vgp-skt-pause', [el('div', 'vgp-alp-card', [el('h2', '', t('paused')), el('div', 'vgp-alp-btns', [go, quit])])]);
      ui().append(box);
      R.paused = box;
      go.focus({ preventScroll: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && R && R.started && !R.paused && !R.st.done) togglePause();
    });

    // ---------- one race ----------
    S.race = (o) => new Promise((resolve) => {
      const D = o.D;
      const st = P.create({ D, lane: o.lane || 'inner', ice: P.iceFactor(D, o.frac || 0) });
      const sp = P.startPhase(D);
      SW.enter({ light: SW.DAYS[D].light });
      SW.starterAt(sp);
      SW.lapBoard(null, null);
      const me = SW.figure({ suit: o.me.suit || '#7a1e2a', cap: '#1a1a1a' });
      const opp = SW.figure({ suit: o.opp.suit || '#25406a', cap: '#d8d8d8' });
      SW.world.group.add(me.group, opp.group);
      const release = vgp.lockInput();
      S.active = true;
      letGo(); // a key held when the last race ended (its keyup went to a panel) must not sprint this one
      R = {
        st, D, sp, me, oppFig: opp, queue: [], res: {}, started: false, oppS: 0, oppLane: st.lane === 'inner' ? 'outer' : 'inner', oppDelay: 0, acc: 0, clock: 0,
        opp: o.opp, oppT: o.opp.time * (D === 10000 ? 1 : 1), resolve, release, hud: hud(o), cam: null, oppFoot: 'L', oppStrokeT: 0, after: 0,
      };
      R.hud.msg(t('ready'), 3, 'count');
      crowdOn(true);
      // the starter: "ready", then the pistol after a held moment
      const hold = 2.2 + Math.random() * 1.2;
      R.startIn = hold + 1.2;
      setTimeout(() => R && R.st === st && R.hud.msg(t('set'), 2, 'count'), 1200);
    });

    function end(res) {
      const r = R;
      if (!r) return;
      R = null;
      S.active = false;
      letGo();
      r.paused?.remove();
      r.hud.remove();
      r.release?.();
      crowdOn(false);
      r.me.group.parent?.remove(r.me.group);
      r.oppFig.group.parent?.remove(r.oppFig.group);
      r.me.dispose?.();
      r.oppFig.dispose?.();
      r.resolve(res);
    }

    /** the opponent's place: his real time, the same shape of race as the gold schedule */
    const oppAt = (r, time) => P.paceAt(r.D, r.oppT, Math.max(0, time - r.oppDelay));
    const crossings = (D, s) => Math.floor((P.startPhase(D) + s - 200) / 400) - Math.floor((P.startPhase(D) - 200) / 400);

    // the race camera (vgp.skate.CAM, for trying others): metres behind the skater, outside him and over the ice, how
    // far down the track it looks and at what height, and its angle of view at a standstill. It looks down enough to
    // keep his skates clear of the stride gates at the foot of the picture. `tall` is the same for a picture taller
    // than it is wide (a phone held upright), where he would be out of the side of the picture: straight behind him.
    const CAM = (S.CAM = {
      back: 6.5, out: 2.2, up: 2.0, ahead: 12, lookY: 0.3, fov: 48, lane: 0.5,
      tall: { out: 0.5, ahead: 8, fov: 56, lane: 1 },
    });
    const mix = (a, b, k) => a + (b - a) * k;
    vgp.beforeRender((dt) => {
      const r = R;
      if (!r || r.paused) return;
      dt = Math.min(dt, 0.1);
      r.clock += dt;
      const st = r.st;
      if (!r.started) {
        r.startIn -= dt;
        r.queue.length = 0; // no false starts: a stroke before the pistol does nothing
        if (r.startIn <= 0) {
          r.started = true;
          st.started = true;
          SW.puff();
          pistol();
          r.hud.msg(t('go2'), 0.9, 'count go');
        }
      } else if (!st.done) {
        r.acc += dt;
        let n = 0;
        while (r.acc >= 1 / 120 && n++ < 12) {
          r.acc -= 1 / 120;
          const foot = r.queue.shift() || null;
          P.step(st, { stroke: foot, sprint: held.sprint });
        }
        handle(r);
      } else {
        r.after += dt;
      }
      // the opponent
      const tNow = st.done ? st.finish + r.after : st.t;
      const prev = r.oppS;
      r.oppS = r.started ? oppAt(r, tNow) : 0;
      const oLane = crossings(r.D, r.oppS) % 2 ? (r.oppLane === 'inner' ? 'outer' : 'inner') : r.oppLane;
      const op = (r.sp + r.oppS) % 400;
      const ov = (r.oppS - prev) / Math.max(dt, 1e-3);
      SW.put(r.oppFig, op, SW.offset(op, oLane, 0), P.where(r.D, r.oppS).turn ? P.needLean(ov, oLane) : 0);
      r.oppStrokeT += dt;
      if (r.started && r.oppS < r.D && r.oppStrokeT > P.C.beat * 0.92) {
        r.oppStrokeT = 0;
        r.oppFoot = r.oppFoot === 'L' ? 'R' : 'L';
      }
      const oFinal = r.D - r.oppS < 400 || r.oppS < 40;
      // before the pistol both hold the start stance, still (his first stroke after it is the right foot's)
      r.oppFig.pose({ crouch: r.oppS >= r.D ? 0.3 : r.started ? 0.85 : 0.6, stroke: r.oppStrokeT / P.C.beat, foot: r.started ? r.oppFoot : null, arms: !r.started ? 'stance' : oFinal || P.where(r.D, r.oppS).turn ? 'swing' : 'back', lead: 1, t: r.clock });
      // the player
      const w = P.where(r.D, st.s);
      const d = SW.offset(w.phase, st.lane, st.off);
      SW.put(r.me, w.phase, d, st.lean);
      const beat = P.beatOf(st);
      const swing = st.s < 40 || st.sprint || r.D - st.s < 400 || w.turn;
      // the start stance, still, until the first stroke (marker 1, the left foot); then the arms follow the strokes
      r.me.pose({ crouch: st.done ? 0.35 : r.started ? 0.85 : 0.6, stroke: Math.min(1, st.sinceStroke / beat), foot: st.lastFoot, arms: !st.lastFoot ? 'stance' : swing ? 'swing' : 'back', lead: -1, t: r.clock });
      // the camera: low and close, behind and outside, looking down the track (the skater a good sixth of the
      // picture's height, the front rows of the crowd passing near)
      // wide 1 on a wide picture, 0 on an upright one
      const wide = Math.max(0, Math.min(1, ((game.camera?.aspect || 1.78) - 0.6) / 0.9));
      // (the camera eases after him, a quarter of a second behind: at speed it is set that much nearer, most of it)
      const behind = CAM.back - Math.min(CAM.back - 3.5, st.v * 0.17);
      const [cx, cz] = SW.at((((r.sp + st.s - behind) % 400) + 400) % 400, d + mix(CAM.tall.out, CAM.out, wide));
      const [lx, lz] = SW.at((w.phase + mix(CAM.tall.ahead, CAM.ahead, wide)) % 400, d * mix(CAM.tall.lane, CAM.lane, wide));
      const want = { from: [cx, CAM.up + Math.min(1, st.v * 0.07), cz], look: [lx, CAM.lookY, lz] };
      if (!r.cam) r.cam = want;
      const k = Math.min(1, dt * 4);
      r.cam = { from: r.cam.from.map((v, i) => v + (want.from[i] - v) * k), look: r.cam.look.map((v, i) => v + (want.look[i] - v) * k), fov: mix(CAM.tall.fov, CAM.fov, wide) + Math.min(8, st.v * 0.6) };
      SW.shot(r.cam);
      r.hud.update(r, dt);
      // the end: both over the line, or two seconds after the player if the other is far behind
      if (st.done && (r.oppS >= r.D || r.after > 2.5)) {
        const oppTime = r.oppT + r.oppDelay;
        end({ time: st.finish, laps: [...st.laps], opp: oppTime, perfects: st.perfects, goods: st.goods, misses: st.misses });
      }
    });

    function handle(r) {
      const st = r.st;
      for (const e of st.events.splice(0)) {
        if (e.type === 'stroke') {
          stroke(e.q);
          r.res[e.k] = 'hit';
          // a running start's marker is rated on both gates
          for (const f of P.marker(e.k).one ? ['L', 'R'] : [e.foot]) r.hud.rate(f, e.rating);
        } else if (e.type === 'miss') {
          // pressed off the beat or on the wrong side: gone; passed unpressed: it slides on and fades
          r.res[e.k] = e.press ? 'hit' : 'miss';
          for (const f of P.marker(e.k).one ? ['L', 'R'] : [e.foot]) r.hud.rate(f, 'miss');
          noise(0.3, 900, 0.8, e.press ? 0.3 : 0.15);
          if (P.where(st.D, st.s).turn && st.off + st.push > 0.5) r.hud.msg(t('wide'), 1.2, 'bad');
        } else if (e.type === 'bank') r.hud.msg(t('bank'), 1.4, 'bad');
        else if (e.type === 'bell') {
          bell();
          SW.ringBell();
          r.hud.msg(t('bell'), 2.2, 'ok');
        } else if (e.type === 'lap') {
          // the lap-board man holds up the last lap and + or − against the gold schedule
          SW.lapBoard(e.time, e.t - P.goldAt(r.D, e.s));
          r.hud.lap(st.laps.length, e.time, e.t - P.goldAt(r.D, e.s));
        } else if (e.type === 'cross') {
          // the crossing straight: the skater coming out of the outer lane gives way to the inner lane
          const level = Math.abs(r.oppS - st.s) < 4;
          if (level && st.lane === 'inner') {
            st.v *= 0.95;
            r.hud.msg(t('yield'), 1.8);
          } else if (level) {
            r.oppDelay += 0.4;
            r.hud.msg(t('gave'), 1.4);
          }
        }
      }
    }
  });
})();
