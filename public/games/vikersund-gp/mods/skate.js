// Vikersund GP mods: one speed skating race at Bislett, Oslo 1952. See vikersund-gp/SKATING.md, step S3.
//
//   vgp.skate.race({ D, lane, me, opp, frac, records }) -> Promise<{ time, laps, opp } | { quit: true }>
//     D: 500 | 1500 | 5000 | 10000; lane: 'inner' | 'outer' (the player's start lane); me / opp: { name, nation },
//     opp.time: the opponent's real 1952 time; frac: where the pair skates in the day (0 first, 1 last: soft ice on
//     the 10,000 m); records: { wr, or } in seconds.
// Keys: the strokes come as markers sliding out from the middle of the stride bar, left, right, left, … on the beat;
// ← (or A) as one lands in the left ring, → (or D) in the right (or a tap on that half of the screen). Each press is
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
    help: { en: '← or A as a marker lands in the left ring, → or D in the right · Shift sprint · Esc pause', nb: '← eller A når en markør treffer venstre ring, → eller D i høyre · Shift spurt · Esc pause' },
    helpTouch: { en: 'Tap the left or right half as a marker lands in its ring', nb: 'Trykk på venstre eller høyre halvdel når en markør treffer ringen' },
    lap: { en: 'Lap', nb: 'Runde' },
    toGo: { en: 'to go', nb: 'igjen' },
    legs: { en: 'Legs', nb: 'Krefter' },
    paused: { en: 'Paused', nb: 'Pause' },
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
    const MAP = { ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R', ShiftLeft: 'sprint', ShiftRight: 'sprint' };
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
      if (k === 'L' || k === 'R') {
        if (down && !ev.repeat) R.queue.push(k);
      } else held[k] = down;
      return true;
    });
    const letGo = () => Object.keys(held).forEach((k) => (held[k] = false));
    window.addEventListener('blur', letGo);
    // touch (and the mouse): a tap on the left or the right half of the screen is the left or the right press
    window.addEventListener('pointerdown', (ev) => {
      if (!S.active || !R || R.paused || (ev.target instanceof Element && ev.target.closest('button, .vgp-skt-card'))) return;
      if (ev.pointerType === 'touch') R.touch = true;
      if (R.started) R.queue.push(ev.clientX < window.innerWidth / 2 ? 'L' : 'R');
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

    // ---------- the HUD ----------
    function hud(o) {
      const root = el('div', 'vgp-skt-hud');
      root.innerHTML = `<div class="top"><div><div class="clock">0.0</div><div class="lapinfo"></div><div class="opp"></div></div><div class="rec"></div></div>
<div class="msg"></div><div class="help">${t('help')}</div>
<div class="stride"><div class="track"></div><div class="ring rL">L<em></em></div><div class="ring rR">R<em></em></div>
<div class="bot"><div><div class="lab">${t('legs')}</div><div class="bar"><i></i></div><div class="lab spd"></div></div>
<div><div class="lab lanei"></div></div></div></div>`;
      root.querySelector('.rec').innerHTML = `${o.title}<br>WR ${fmt(o.records.wr)} · ${o.records.wrBy}<br>OR ${fmt(o.records.or)} · ${o.records.orBy}`;
      document.body.append(root);
      const q = (s) => root.querySelector(s);
      let msgT = 0;
      const stride = q('.stride');
      const ring = { L: q('.rL'), R: q('.rR') };
      const fx = { L: null, R: null }; // the rating flashed on each ring: { cls, word, t }
      const marks = new Map(); // marker k -> its element
      let touchHelp = false;
      return {
        root,
        /** flash a rating on a ring */
        rate(foot, cls) {
          fx[foot] = { cls, t: cls === 'miss' ? 0.45 : 0.3 };
          const em = ring[foot].querySelector('em');
          em.className = cls;
          em.textContent = t(cls);
        },
        msg(text, s = 1.6) {
          q('.msg').textContent = text;
          msgT = s;
        },
        update(r, dt) {
          const st = r.st;
          msgT -= dt;
          if (msgT <= 0) q('.msg').textContent = '';
          q('.clock').textContent = fmt(st.t);
          const lapsLeft = Math.ceil((st.D - st.s) / 400 - 1e-6);
          q('.lapinfo').textContent = `${Math.round(st.D - st.s)} m ${t('toGo')} · ${t('lap')} ${Math.max(1, Math.ceil(P.DIST[st.D].laps) - lapsLeft + 1)}/${Math.ceil(P.DIST[st.D].laps)}`;
          const gap = r.oppS - st.s;
          q('.opp').textContent = `${r.opp.name}: ${gap >= 0 ? '+' : '−'}${Math.abs(gap).toFixed(0)} m`;
          q('.bar i').style.width = `${(st.tank * 100).toFixed(0)}%`;
          q('.spd').textContent = `${(st.v * 3.6).toFixed(0)} km/h${st.sprint ? ' · SPRINT' : ''}`;
          if (r.touch && !touchHelp) {
            touchHelp = true;
            q('.help').textContent = t('helpTouch');
          }
          // the markers: k slides from the middle (pos 1) to its ring (pos 0), C.ahead beats; a pressed one is gone, a
          // missed one slides on past the ring and fades
          const fast = P.beatOf(st) < P.C.beat - 0.01;
          const seen = new Set();
          for (let k = Math.max(1, st.next - 2); k <= st.next + P.C.ahead + 1; k++) {
            const m = P.marker(k);
            const pos = (m.due - st.beat) / P.C.ahead;
            const res = r.res[k];
            if (pos > 1.0001 || res === 'hit' || pos < -0.3) continue;
            seen.add(k);
            let e = marks.get(k);
            if (!e) {
              e = el('i', 'mk');
              stride.append(e);
              marks.set(k, e);
            }
            const x = 50 + (m.foot === 'L' ? -1 : 1) * (1 - pos) * 44;
            e.style.left = `${x.toFixed(2)}%`;
            // past the ring it can still be pressed (late) for half a beat; a Miss turns red; both fade out
            const gone = res === 'miss';
            e.className = `mk${gone ? ' gone' : fast ? ' fast' : ''}`;
            e.style.opacity = pos < 0 ? Math.max(0, 1 + pos / 0.3) * 0.85 : !r.started ? 0.55 : Math.min(1, (1 - pos) / 0.12 + 0.15);
          }
          for (const [k, e] of marks) if (!seen.has(k)) (e.remove(), marks.delete(k));
          const due = P.marker(st.next);
          for (const f of ['L', 'R']) {
            const x = fx[f];
            if (x && (x.t -= dt) <= 0) {
              fx[f] = null;
              ring[f].querySelector('em').textContent = '';
            }
            const near = r.started && due.foot === f && Math.abs(due.due - st.beat) < 0.2;
            ring[f].className = `ring r${f}${fx[f] ? ` ${fx[f].cls}` : near ? ' due' : ''}`;
          }
          q('.lanei').textContent = t(st.lane);
        },
        remove: () => root.remove(),
      };
    }

    // ---------- pause ----------
    function togglePause() {
      if (!R) return;
      if (R.paused) {
        R.paused.remove();
        R.paused = null;
        return;
      }
      const box = el('div', 'vgp-skt-card weather');
      box.style.pointerEvents = 'auto';
      box.innerHTML = `<b>${t('paused')}</b>`;
      const go = el('button', 'mb-btn', t('go'), { type: 'button' });
      go.onclick = () => togglePause();
      const quit = el('button', 'mb-btn ghost', t('quit'), { type: 'button' });
      quit.onclick = () => end({ quit: true });
      box.append(go, quit);
      document.body.append(box);
      R.paused = box;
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
        st, D, sp, me, oppFig: opp, queue: [], res: {}, touch: false, started: false, oppS: 0, oppLane: st.lane === 'inner' ? 'outer' : 'inner', oppDelay: 0, acc: 0, clock: 0,
        opp: o.opp, oppT: o.opp.time * (D === 10000 ? 1 : 1), resolve, release, hud: hud(o), cam: null, oppFoot: 'L', oppStrokeT: 0, after: 0,
      };
      R.hud.msg(t('ready'), 3);
      crowdOn(true);
      // the starter: "ready", then the pistol after a held moment
      const hold = 2.2 + Math.random() * 1.2;
      R.startIn = hold + 1.2;
      setTimeout(() => R && R.st === st && R.hud.msg(t('set'), 2), 1200);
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
      r.oppFig.pose({ crouch: r.oppS >= r.D ? 0.3 : r.started ? 0.85 : 0.6, stroke: r.oppStrokeT / P.C.beat, foot: r.oppFoot, arms: oFinal || P.where(r.D, r.oppS).turn ? 'swing' : 'back', t: r.clock });
      // the player
      const w = P.where(r.D, st.s);
      const d = SW.offset(w.phase, st.lane, st.off);
      SW.put(r.me, w.phase, d, st.lean);
      const beat = P.beatOf(st);
      const swing = st.s < 40 || st.sprint || r.D - st.s < 400 || w.turn;
      r.me.pose({ crouch: st.done ? 0.35 : r.started ? 0.85 : 0.6, stroke: Math.min(1, st.sinceStroke / beat), foot: st.lastFoot, arms: swing ? 'swing' : 'back', t: r.clock });
      // the camera: low, behind and outside, looking down the track
      const back = P.where(r.D, Math.max(0, st.s - 9)).phase;
      const ahead = (w.phase + 14) % 400;
      const [cx, cz] = SW.at(st.s < 9 ? (r.sp - 9 + 400) % 400 : back, d + 3.2);
      const [lx, lz] = SW.at(ahead, d * 0.5);
      const want = { from: [cx, 3 + Math.min(1.5, st.v * 0.08), cz], look: [lx, 0.9, lz] };
      if (!r.cam) r.cam = want;
      const k = Math.min(1, dt * 4);
      r.cam = { from: r.cam.from.map((v, i) => v + (want.from[i] - v) * k), look: r.cam.look.map((v, i) => v + (want.look[i] - v) * k), fov: 58 + Math.min(10, st.v) };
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
          r.hud.rate(e.foot, e.rating);
        } else if (e.type === 'miss') {
          // pressed off the beat or on the wrong side: gone; passed unpressed: it slides on and fades
          r.res[e.k] = e.press ? 'hit' : 'miss';
          r.hud.rate(e.foot, 'miss');
          noise(0.3, 900, 0.8, e.press ? 0.3 : 0.15);
          if (P.where(st.D, st.s).turn && st.off + st.push > 0.5) r.hud.msg(t('wide'), 1.2);
        } else if (e.type === 'bank') r.hud.msg(t('bank'), 1.4);
        else if (e.type === 'bell') {
          bell();
          SW.ringBell();
          r.hud.msg(t('bell'), 2.2);
        } else if (e.type === 'lap') {
          // the lap-board man holds up the last lap and + or − against the gold schedule
          SW.lapBoard(e.time, e.t - P.goldAt(r.D, e.s));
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
