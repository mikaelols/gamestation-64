// Chamonix 1924: the jumper in the air as he flew then, upright, arms circling, and the rhythm the player holds.
// See vikersund-gp/CHAMONIX.md, section 4.
//
//   vgp.windmill.enter()   the 1924 body for this event: less lift, more drag, the hand-packed snow of the in-run, the
//                          1920s crouch, the upright flight pose with circling arms; W / S no longer trim
//   vgp.windmill.leave()   the game's own body back
//   vgp.windmill.flight    the jump under way (or the last one): { beats: [{ grade, dt }], low (seconds with stability
//                          under 0.5), mark() (the flight's part of the style, 0 to 4), longest }
//   vgp.windmill.hand      a scripted hand for testing: { takeoff, beats, land } (see `hand` below), or null
//
// The rhythm: one circle of the arms is PERIOD seconds, the first beat falls FIRST seconds after the skis leave the
// table, and no beat is asked for in the last QUIET seconds before the snow. The player presses W or the up arrow (on a
// phone, the round button on the right) as the arms pass the top: within 70 ms is steady, within 150 ms loose, anything
// else, no press or a second press in the same circle is missed. A missed beat throws him (the game's own
// applyDisturbance), and A / D is needed to hold him level. The angle of attack holds itself: the game's own trim input
// is driven every frame towards the game's own target angle, so the judges' "angle" and the W / S keys play no part.
//
// The pose needs one hook in the bundle: `globalThis.__vgpPose = { Z, Yf }` (the pose table's index names and its
// poses) just after the table is made. Without it the jump plays and is marked the same, in the game's own pose.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const { el } = vgp;

  const PERIOD = 0.8; // s, one circle of the arms (start value; 0.7 to 0.9)
  const FIRST = 0.45; // s after the take-off
  const QUIET = 0.35; // s before the snow: no beat asked for
  const WIN = { steady: 0.07, loose: 0.15 };
  const DIFF = { easy: 1.5, normal: 1, hard: 0.8 };
  // (a jump has four or five beats, not the plan's three: a missed one counts -2, so one miss a jump lands in 5.2's
  // window for it, 15.5 to 17)
  const MARK = { steady: 1, loose: 0.6, missed: -2 };
  // the 1924 body (4.2) and snow (3): what is set on game.config.physics for the event
  const BODY = { liftScale: 0.5, dragAreaBase: 0.55, mu: 0.12, softLanding: 7.2, hardTelemark: 6.6 };
  // (softLanding: the upright flight comes down at 5.5 to 6.5 m/s on Le Mont, past the modern 6 where the game stops
  // allowing a telemark (a fall stays at 7.5); hardTelemark: past this the judges call the telemark hard)
  const TUNE = { carry: 0.011, base: 0.35, crisp: 1.65 }; // a steady beat's lift: the share of the speed turned upwards
  const TOPUP = 0.14; // a steady beat's stability
  const MISS = { pitchKick: 0.55, rollKick: 1.1, stabilityHit: 0.2, speedLoss: 0.01 };

  const TEXT = {
    beat: { en: 'Beat', nb: 'Takt' },
    steady: { en: 'Steady', nb: 'Stødig' },
    loose: { en: 'Loose', nb: 'Ujevn' },
    missed: { en: 'Missed', nb: 'Bom' },
    help: { en: 'W / ↑ as the arms pass the top', nb: 'W / ↑ når armene passerer toppen' },
  };

  vgp.ready((game) => {
    const j = game.jumper;
    const input = game.input;
    const P = game.config?.physics;
    if (!j || !input || !P) return;
    const reduced = matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rad = Math.PI / 180;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    let on = false;
    let saved = null;
    let F = null; // the flight
    let phase = 'menu';
    let hand = null;
    let lastFrame = performance.now();

    // ---------- the body ----------
    const POSE = globalThis.__vgpPose;
    const anim = window.__vgpJumper?.anim;
    let tuckWas = null;
    function crouch1920s() {
      // bent at knees and waist, hands at the knees, the back at 45 degrees
      const { Z, Yf } = POSE;
      const t = Float64Array.from(Yf.tuck);
      t[Z.py] = 0.66;
      t[Z.px] = -0.12;
      t[Z.pelv] = 45 * rad;
      t[Z.chest] = 8 * rad;
      t[Z.hpitch] = -38 * rad;
      for (const [k, s] of [[Z.hl, -1], [Z.hr, 1]]) {
        t[k] = 0.3;
        t[k + 1] = -0.42;
        t[k + 2] = s * 0.2;
      }
      t[Z.elb] = 0.35;
      return t;
    }

    function enter() {
      if (on) return;
      on = true;
      saved = { lift: P.liftAreaCoef, drag: P.dragAreaBase, mu: P.mu, soft: P.landing?.telemarkSoftMaxImpact };
      if (P.landing) P.landing.telemarkSoftMaxImpact = BODY.softLanding;
      P.liftAreaCoef = saved.lift * BODY.liftScale;
      P.dragAreaBase = BODY.dragAreaBase;
      P.mu = BODY.mu;
      if (POSE && anim) {
        tuckWas = Float64Array.from(POSE.Yf.tuck);
        POSE.Yf.tuck.set(crouch1920s());
      }
      F = null;
    }
    function leave() {
      if (!on) return;
      on = false;
      if (saved) {
        P.liftAreaCoef = saved.lift;
        P.dragAreaBase = saved.drag;
        P.mu = saved.mu;
        if (P.landing && saved.soft != null) P.landing.telemarkSoftMaxImpact = saved.soft;
      }
      saved = null;
      if (tuckWas && POSE) POSE.Yf.tuck.set(tuckWas);
      tuckWas = null;
      input.autoTrim = 0;
      input.autoSteer = 0;
      input.refresh?.();
      F = null;
      hideDial();
    }

    // the flight pose: wrap the game's own, and lay the upright pose with circling arms over it
    if (POSE && anim && typeof anim.targetFlight === 'function') {
      const { Z, Yf } = POSE;
      const own = anim.targetFlight;
      const up = Float64Array.from(Yf.stand);
      const mix = new Float64Array(Z.N);
      const ease = (u) => {
        const x = clamp(u, 0, 1);
        return x * x * (3 - 2 * x);
      };
      anim.targetFlight = function (dt, t) {
        own.call(this, dt, t);
        if (!on || this.mode === 'tumble') return;
        const r = this.target;
        const g = clamp(j.landingPrep, 0, 1);
        // the upright body: a slight lean from the ankles, knees a little bent, head up
        const p = up;
        p.set(Yf.stand);
        p[Z.py] = 0.84;
        p[Z.px] = 0.05;
        p[Z.pelv] = 14 * rad;
        p[Z.chest] = 3 * rad;
        p[Z.hpitch] = -14 * rad;
        // he tips with the roll, as the game's own pose does
        const roll = clamp(j.roll / (35 * rad), -1, 1);
        p[Z.troll] = roll * 0.42;
        p[Z.hroll] = -roll * 0.22;
        // the skis together and parallel, parting after a missed beat
        const part = F ? F.part : 0;
        p[Z.sl + 2] = -0.09;
        p[Z.sr + 2] = 0.09;
        for (const k of [3, 4, 5]) p[Z.sl + k] = p[Z.sr + k] = 0;
        p[Z.sl + 4] = -part * 15 * rad;
        p[Z.sr + 4] = part * 15 * rad;
        // the arms: straight, circling forward in the body's side plane; the shoulder angle is the dial's hand
        const phi = handAngle();
        const spread = F ? F.spread : 0;
        const flail = F ? F.flail : 0;
        const ang = [phi + spread / 2, phi - spread / 2];
        if (flail > 0) {
          const w = flail * 1.4;
          ang[0] += Math.sin(this.tAnim * 13.7) * w;
          ang[1] += Math.sin(this.tAnim * 11.3 + 2) * w;
        }
        [[Z.hl, -1, ang[0]], [Z.hr, 1, ang[1]]].forEach(([k, s, a]) => {
          const th = Math.PI + a; // from hanging down: 0; at the top: pi
          p[k] = 0.52 * Math.sin(th);
          p[k + 1] = 0.14 - 0.52 * Math.cos(th);
          p[k + 2] = s * (0.3 + 0.08 * (1 - Math.cos(th)));
        });
        p[Z.elb] = 0.12;
        // from the take-off's stretch into it, and out of it into the game's own landing
        const k0 = ease(j.flightTime / 0.38);
        for (let i = 0; i < Z.N; i++) mix[i] = Yf.extend[i] + (p[i] - Yf.extend[i]) * k0;
        const k1 = ease(g);
        for (let i = 0; i < Z.N; i++) r[i] = mix[i] + (r[i] - mix[i]) * k1;
      };
    }

    // ---------- the rhythm ----------
    /** The dial's hand (and the arms): 0 at the top, at each beat; radians, clockwise. */
    function handAngle() {
      return (2 * Math.PI * (j.flightTime - FIRST)) / PERIOD;
    }
    const beatAt = (k) => FIRST + k * PERIOD;
    const widen = () => DIFF[game.settings?.difficulty] || 1;
    /** Seconds until he is in the snow, from his height and how fast he sinks towards the slope. */
    function timeLeft() {
      const slope = game.hill.slopeAt(j.pos.x);
      const sink = -(j.vel.y + j.vel.x * Math.tan(slope));
      return sink > 0.3 ? Math.max(0, j.heightAboveGround) / sink : Infinity;
    }
    /** Flight time now, between two frames (a key press comes between them). */
    function nowFlight() {
      const ts = game.params?.timescale || 1;
      return j.flightTime + (game.game.paused ? 0 : Math.min(0.05, (performance.now() - lastFrame) / 1000) * ts);
    }

    function newFlight() {
      if (hand) hand.landed = false;
      F = { k: 0, beats: [], low: 0, ended: false, open: false, spread: 0, flail: 0, part: 0, ticked: -1, longestLow: 0 };
    }

    function judge(k, grade, dt) {
      if (!F) return;
      const prev = F.beats[k];
      if (prev && prev.grade === 'missed') return;
      F.beats[k] = { grade, dt };
      if (grade === 'steady') {
        j.stability = Math.min(1, j.stability + TOPUP);
        // a little carry: the speed turned a little upwards; a beat struck right on the mark carries most
        // (an ordinary steady beat about +0.4 m over a loose one, five dead-on beats take a jump past 50 m)
        const v = Math.hypot(j.vel.x, j.vel.y);
        const on = Math.max(0, 1 - Math.abs(dt) / (WIN.steady * widen()));
        j.vel.y += v * TUNE.carry * (TUNE.base + TUNE.crisp * on * on);
        F.spread *= 0.2;
      } else if (grade === 'loose') {
        F.spread = clamp(Math.abs(dt) / WIN.loose, 0.3, 1) * 40 * rad * (dt < 0 ? -1 : 1);
      } else {
        const s = Math.random() < 0.5 ? -1 : 1;
        game.physics?.applyDisturbance?.({ ...MISS, pitchKick: MISS.pitchKick * (Math.random() < 0.5 ? -1 : 1), rollKick: MISS.rollKick * s });
        F.flail = 1;
        F.part = 1;
      }
      dial?.flash(grade);
      vgp.emit('beat', { k, grade, dt });
    }

    /** A press on the beat key, at flight time `t`. */
    function press(t = nowFlight()) {
      if (!on || !F || phase !== 'flight' || j.onGround || F.ended) return;
      const w = widen();
      const c = Math.round((t - FIRST) / PERIOD);
      if (c < 0) return;
      if (c < F.k) {
        // a second press in a circle already judged
        if (F.beats[c] && F.beats[c].grade !== 'missed') {
          F.beats[c].grade = 'missed';
          judge(c, 'missed', t - beatAt(c));
          F.beats[c] = { grade: 'missed', dt: t - beatAt(c), twice: true };
        }
        return;
      }
      if (c > F.k) return; // ahead of the beat not yet asked: nothing
      const dt = t - beatAt(c);
      const a = Math.abs(dt);
      judge(c, a <= WIN.steady * w ? 'steady' : a <= WIN.loose * w ? 'loose' : 'missed', dt);
      F.k = c + 1;
      F.open = false;
    }

    function step(dt) {
      if (!F || j.onGround) return;
      const t = j.flightTime;
      const w = widen();
      if (j.stability < 0.5) F.low += dt;
      F.flail = Math.max(0, F.flail - dt / 0.5);
      F.part = Math.max(0, F.part - dt / 0.9);
      if (F.ended) return;
      const T = beatAt(F.k);
      // is this beat asked for at all? not in the last QUIET seconds before the snow
      if (!F.open && t >= T - WIN.loose * w) {
        if (timeLeft() < T - t + QUIET) {
          F.ended = true;
          return;
        }
        F.open = true;
      }
      // the beat's tick, on its instant
      if (F.ticked < F.k && t >= T - 0.06 && F.open) {
        F.ticked = F.k;
        vgp.sound24?.tick(Math.max(0, T - t) / (game.params?.timescale || 1));
      }
      // the window has closed with no press
      if (F.open && t > T + WIN.loose * w) {
        judge(F.k, 'missed', null);
        F.k++;
        F.open = false;
      }
    }

    // ---------- the dial ----------
    let dial = null;
    function makeDial() {
      if (dial) {
        // the language may have changed since
        const word = vgp.t(TEXT.beat);
        const label = vgp.ui()?.classList.contains('touch') ? word : `W / ↑ · ${word}`; // the keys, where there are keys
        if (dial.word !== label) {
          dial.word = label;
          dial.ring.querySelector('.lbl').textContent = label;
          dial.btn.setAttribute('aria-label', word);
        }
        return dial;
      }
      const hand = el('i', 'hand');
      const ring = el('div', 'vgp-dial24', [el('i', 'top'), hand, el('small', 'lbl', vgp.t(TEXT.beat))], { 'aria-hidden': 'true' });
      const btn = el('button', 'vgp-beat24', el('span', '', '↻'), { type: 'button', 'aria-label': vgp.t(TEXT.beat) });
      const down = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        press();
      };
      btn.addEventListener('pointerdown', down);
      for (const type of ['mousedown', 'touchstart', 'click']) btn.addEventListener(type, (ev) => ev.stopPropagation());
      vgp.ui()?.append(ring, btn);
      let timer = 0;
      dial = {
        ring,
        btn,
        hand,
        flash(grade) {
          ring.classList.remove('steady', 'loose', 'missed');
          void ring.offsetWidth;
          ring.classList.add(grade);
          clearTimeout(timer);
          timer = setTimeout(() => ring.classList.remove('steady', 'loose', 'missed'), 420);
        },
      };
      if (reduced) ring.classList.add('still');
      return dial;
    }
    function hideDial() {
      if (!dial) return;
      dial.ring.classList.add('off');
      dial.btn.classList.add('off');
    }
    const v3 = j.pos.clone();
    function drawDial() {
      const d = makeDial();
      const show = on && phase === 'flight' && !j.onGround && F && !F.ended;
      d.ring.classList.toggle('off', !show);
      d.btn.classList.toggle('off', !(on && phase === 'flight' && !j.onGround));
      if (!show) return;
      d.hand.style.transform = `rotate(${((handAngle() * 180) / Math.PI) % 360}deg)`;
      // beside the jumper
      v3.copy(j.pos).project(game.camera);
      const W = innerWidth;
      const H = innerHeight;
      const x = clamp((v3.x * 0.5 + 0.5) * W + Math.min(150, W * 0.16), 60, W - 60);
      const y = clamp((-v3.y * 0.5 + 0.5) * H - 40, 70, H - 120);
      d.ring.style.left = `${x}px`;
      d.ring.style.top = `${y}px`;
    }

    // ---------- the angle holds itself; the keys ----------
    function frame(dt) {
      if (!on) return;
      if (phase === 'flight' && !j.onGround && !j.tumbling) {
        if (!F) newFlight();
        step(dt);
        const err = (j.aoaTarget || 0) - j.aoa;
        input.autoTrim = clamp(err / (5 * rad), -1, 1) - (input.touchTrim || 0) - (input.keyTrim || 0);
        if (hand) runHand();
        input.refresh?.();
      } else if (input.autoTrim) {
        input.autoTrim = 0;
        input.refresh?.();
      }
      if (hand && phase === 'inrun') runHand();
    }
    vgp.beforeRender((dt) => {
      lastFrame = performance.now();
      frame(dt);
      if (on) drawDial();
    });
    /** For measuring without a picture: one step of the rhythm and the hand, in phase `ph`. */
    function sim(dt, ph) {
      phase = ph;
      frame(dt);
    }
    game.events?.on?.('takeoff', () => on && newFlight());

    vgp.onKey((ev) => {
      if (!on || vgp.inputLocked) return false;
      const beat = ev.code === 'KeyW' || ev.code === 'ArrowUp';
      const other = ev.code === 'KeyS' || ev.code === 'ArrowDown';
      if (!beat && !other) return false;
      if (beat && ev.type === 'keydown' && !ev.repeat) press();
      return true;
    });
    vgp.on('phase', (p) => {
      phase = p.phase;
      if (phase === 'gate' || phase === 'menu') F = null;
      if (phase !== 'flight') hideDial();
    });

    // ---------- a scripted hand, for testing ----------
    // hand = { takeoff: the press's distance from the ideal point, in the game's units (0 is perfect, + early, - late), beats: 'steady' | 'loose' | 'miss' |
    //          [per-beat offsets in s, or null for no press], land: 'telemark' (in the bar's middle) | 'late' | 'none' }
    function runHand() {
      const h = hand;
      if (phase === 'inrun') {
        if (!h.pressed && j.inrunS <= 2 + (h.takeoff || 0)) {
          h.pressed = true;
          input.press();
        }
        return;
      }
      if (!F) return;
      h.pressed = false;
      // the beats
      const T = beatAt(F.k);
      const offs = Array.isArray(h.beats) ? h.beats[F.k] : h.beats === 'loose' ? 0.11 : h.beats === 'miss' ? null : 0.01;
      if (F.open && offs != null && j.flightTime >= T + offs) press(T + offs);
      // level and in the middle
      input.autoSteer = clamp(-j.roll / (20 * rad) - j.pos.z * 0.02 - j.vel.z * 0.04, -1, 1);
      // the landing: in the bar's middle (0.62 s before the snow), or late
      if (!h.landed && h.land !== 'none') {
        const left = timeLeft();
        if (left <= (h.land === 'late' ? 0.2 : 0.62)) {
          h.landed = true;
          input.press();
        }
      }
    }

    vgp.windmill = {
      enter,
      leave,
      get active() {
        return on;
      },
      get flight() {
        if (!F) return null;
        // (a steady beat is worth 0.75 to 1 by how close to the mark it fell: only a dead-on flight earns the full 4)
        const marks = F.beats
          .filter(Boolean)
          .map((b) => (b.grade === 'steady' ? MARK.steady * (0.75 + 0.25 * Math.max(0, 1 - Math.abs(b.dt || 0) / (WIN.steady * widen()))) : MARK[b.grade]));
        return {
          beats: F.beats.filter(Boolean),
          low: F.low,
          mark() {
            const mean = marks.length ? marks.reduce((a, b) => a + b, 0) / marks.length : 0.6;
            return clamp(4 * mean - 0.5 * F.low, 0, 4);
          },
        };
      },
      get hand() {
        return hand;
      },
      set hand(h) {
        hand = h ? { ...h } : null;
        if (!hand) {
          input.autoSteer = 0;
          input.refresh?.();
        }
      },
      press,
      sim,
      PERIOD,
      FIRST,
      BODY,
      TUNE,
      TEXT,
    };
  });
})();
