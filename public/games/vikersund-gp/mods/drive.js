// Vikersund GP mods: the drive to Bislett on screen. See vikersund-gp/DRIVE.md, section 7.
//
// The run's states (at the steps, driving, in the bay past the line, done), the keys, touch and a gamepad, the
// fixed-step clock, the camera, the HUD, sound and the pause. The car is drive-physics.js, the town and its clock
// drive-town.js, what is drawn drive-world.js, the traffic and the people drive-traffic.js when it is there.
//
//   vgp.drive.run({ difficulty, title, auto, shortcut, seed }) -> Promise<result>
//     result = { status: 'ok' | 'late' | 'left', time (s on the clock's own count), left (s left on the clock),
//     penalty, hits, people, nearMiss, slide (s), top (km/h), parked (bool), resets }
//     The street stays up after the run (for the arrival scene): call leave().
//   vgp.drive.leave()        out of the town at once, the jumping world back
//   vgp.drive.active         true while the town is up
//   vgp.drive.reference()    the scripted driver's time on normal (cached)
//   vgp.drive.town()         the town chosen: 'old' (the Oslo fronts) or 'new' (the second town's buildings,
//                            DRIVE.md 10.6); ?buildings=new|old over the card's choice (drive.v1.town)
//   vgp.drive.setTown(t)     choose it (remembered)
//   vgp.drive.vehicles()     the traffic chosen: 'old' (the drive's own models) or 'new' (the second kit,
//                            drive-cars-b.vgm, DRIVE.md 10.7); ?vehicles=new|old over the card's choice
//   vgp.drive.setVehicles(v) choose it (remembered)
//
// For testing: ?drive=1 goes straight into a run alone; &auto=1 lets the scripted driver drive it (&shortcut=ring or
// yard to take one); &difficulty=easy|normal|hard. `vgp.drive.current` is the run on screen;
// `vgp.drive.testNoHiddenPause = true` keeps a hidden tab from pausing.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const Phys = globalThis.DrivePhysics;
  const Town = globalThis.DriveTown;
  if (!Phys || !Town) return;
  const RAD = Math.PI / 180;
  const params = new URLSearchParams(location.search);
  const { DT, clamp } = Phys;

  const TXT = {
    title: { en: 'The drive to Bislett', nb: 'Kjøreturen til Bislett' },
    sub: { en: 'Princess Ragnhild to the opening', nb: 'Prinsesse Ragnhild til åpningen' },
    keys: { en: 'W or ↑ throttle · S or ↓ brake · A D or ← → steer · Space handbrake · H horn · C camera · R back on the road', nb: 'W eller ↑ gass · S eller ↓ brems · A D eller ← → styr · Mellomrom håndbrekk · H horn · C kamera · R tilbake på veien' },
    touchHelp: { en: 'Left thumb: steer · right: throttle and brake', nb: 'Venstre tommel: styr · høyre: gass og brems' },
    ready: { en: 'Throttle to go', nb: 'Gi gass for å kjøre' },
    readyTouch: { en: 'Hold the throttle to go', nb: 'Hold gassen for å kjøre' },
    throttle: { en: 'Gas', nb: 'Gass' },
    brake: { en: 'Brake', nb: 'Brems' },
    hand: { en: 'Hand', nb: 'Hånd' },
    horn: { en: 'Horn', nb: 'Horn' },
    pause: { en: 'Pause', nb: 'Pause' },
    paused: { en: 'Paused', nb: 'Pause' },
    keepOn: { en: 'Keep driving', nb: 'Kjør videre' },
    leave: { en: 'Leave the drive', nb: 'Avbryt kjøreturen' },
    again: { en: 'Again', nb: 'Igjen' },
    // the opening's three shots (7.2)
    opDate: { en: 'Friday 15 February 1952', nb: 'Fredag 15. februar 1952' },
    opPlace: { en: 'The Royal Palace, Oslo. The Games open at Bislett at noon.', nb: 'Slottet, Oslo. Lekene åpnes på Bislett klokka tolv.' },
    opPlan: { en: 'The Palace to Bislett stadion', nb: 'Slottet til Bislett stadion' },
    opAllowed: { en: 'the time allowed', nb: 'tiden du har' },
    opSkip: { en: 'Any key or a tap to skip', nb: 'Trykk en tast eller trykk på skjermen for å hoppe over' },
    opPalace: { en: 'The Palace', nb: 'Slottet' },
    opBislett: { en: 'Bislett stadion', nb: 'Bislett stadion' },
    menu: { en: 'To the menu', nb: 'Til menyen' },
    reset: { en: 'R: back on the road (+3 s)', nb: 'R: tilbake på veien (+3 s)' },
    resetTouch: { en: 'Back on the road (+3 s)', nb: 'Tilbake på veien (+3 s)' },
    onTime: { en: 'At Bislett in time', nb: 'Fram til Bislett i tide' },
    late: { en: 'Late for the opening', nb: 'For sent til åpningen' },
    left: { en: 'left on the clock', nb: 'igjen på klokka' },
    over: { en: 'over the time', nb: 'over tiden' },
    parked: { en: 'Parked like a chauffeur', nb: 'Parkert som en sjåfør' },
    bank: { en: 'Into the bank', nb: 'I brøytekanten' },
    ice: { en: 'Ice!', nb: 'Is!' },
    nearMiss: { en: 'Near miss', nb: 'Nære på' },
    personHit: { en: 'Pedestrian hit', nb: 'Påkjørt fotgjenger' },
    best: { en: 'Best', nb: 'Beste' },
    view: { en: 'Camera', nb: 'Kamera' },
    filmOn: { en: 'Old film look: on', nb: 'Gammel film: på' },
    filmOff: { en: 'Old film look: off', nb: 'Gammel film: av' },
    slides: { en: 'Sliding', nb: 'Sladd' },
    hits: { en: 'Knocks', nb: 'Smeller' },
    top: { en: 'Top speed', nb: 'Toppfart' },
    pen: { en: 'Penalties', nb: 'Straff' },
    lines: {
      start: { en: 'To Bislett, and quickly, please.', nb: 'Til Bislett, og fort, takk.' },
      bank: { en: 'Was that a snowbank, Olsen?', nb: 'Var det en brøytekant, Olsen?' },
      ice: { en: 'Careful, it is like glass here.', nb: 'Forsiktig, det er speilglatt her.' },
      t30: { en: 'Thirty seconds, Olsen.', nb: 'Tretti sekunder, Olsen.' },
      t10: { en: 'We shall be late!', nb: 'Vi kommer for sent!' },
      finish: { en: 'Splendid. Just in time.', nb: 'Utmerket. Akkurat i tide.' },
      lateL: { en: 'Father will be waiting…', nb: 'Far venter nok…' },
      slide: { en: 'Goodness!', nb: 'Du store!' },
      car: { en: 'Olsen! That was a motor car.', nb: 'Olsen! Det var en bil.' },
      tram: { en: 'Not the tram, Olsen!', nb: 'Ikke trikken, Olsen!' },
      person: { en: 'Oh! Do mind the people!', nb: 'Å! Pass på folk, Olsen!' },
      near: { en: 'That was close.', nb: 'Det var nære på.' },
      constable: { en: 'Thank you, constable!', nb: 'Takk, konstabel!' },
    },
  };
  const t = (k) => vgp.t(TXT[k]);
  const line = (k) => vgp.t(TXT.lines[k]);

  /** the clock as the HUD shows it: 1:23.4 (Norwegian 1.23,4) */
  function fmt(sec, tenths = true) {
    if (sec == null || !isFinite(sec)) return '';
    const nb = vgp.lang() === 'nb';
    const neg = sec < 0;
    sec = Math.abs(sec);
    const k = tenths ? 10 : 100;
    const whole = Math.floor(sec * k + 1e-6);
    const frac = String(whole % k).padStart(tenths ? 1 : 2, '0');
    const s = Math.floor(whole / k);
    const m = Math.floor(s / 60);
    const ss = m ? String(s % 60).padStart(2, '0') : String(s);
    return `${neg ? '−' : ''}${m ? m + (nb ? '.' : ':') : ''}${ss}${nb ? ',' : '.'}${frac}`;
  }

  let refCache = null;
  const V = (vgp.drive = {
    active: false,
    fmt,
    TXT,
    /** the scripted driver's time on normal, without traffic */
    reference() {
      if (refCache != null) return refCache;
      const run = new Town.Run(Town.town(), { driver: {} });
      while (run.state === 'run' && run.t < 240) run.step({});
      refCache = run.t;
      return refCache;
    },
  });

  vgp.ready((game) => {
    const W = vgp.alpineWorld;
    const DW = vgp.driveWorld;
    if (!W?.T || !DW?.build) return;
    const { camera } = game;
    const { Vector3 } = W.T;
    const el = vgp.el;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let R = null; // the run on screen
    const R0 = { street: null, release: null, town: 'old', vehicles: 'old' };
    // the two towns (DRIVE.md 10.6): the address's ?buildings= first, then the card's choice, remembered
    V.town = () => {
      const q = params.get('buildings');
      if (q === 'new' || q === 'old') return q;
      return vgp.store.get('drive.v1', {}).town === 'new' ? 'new' : 'old';
    };
    V.setTown = (t) => {
      const all = vgp.store.get('drive.v1', {});
      all.town = t === 'new' ? 'new' : 'old';
      vgp.store.set('drive.v1', all);
    };
    // the two kits of traffic (DRIVE.md 10.7): the address's ?vehicles= first, then the card's choice, remembered
    V.vehicles = () => {
      const q = params.get('vehicles');
      if (q === 'new' || q === 'old') return q;
      return vgp.store.get('drive.v1', {}).vehicles === 'new' ? 'new' : 'old';
    };
    V.setVehicles = (v) => {
      const all = vgp.store.get('drive.v1', {});
      all.vehicles = v === 'new' ? 'new' : 'old';
      vgp.store.set('drive.v1', all);
    };

    // ---------- keys ----------
    const held = { left: false, right: false, up: false, down: false, hand: false, horn: false };
    const tapped = {};
    const KEYMAP = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', Space: 'hand', KeyH: 'horn' };
    vgp.onKey((ev) => {
      if (!V.active) return false;
      if (R?.phase === 'opening') {
        if (ev.type === 'keydown' && !ev.repeat) endOpening(R);
        return true;
      }
      if (ev.type === 'keydown' && ev.code === 'Escape') {
        if (R && !R.panel) togglePause();
        return true;
      }
      if (ev.code === 'KeyC') {
        if (ev.type === 'keydown' && !ev.repeat && R && !R.paused) nextView();
        return true;
      }
      if (ev.code === 'KeyR') {
        if (ev.type === 'keydown' && !ev.repeat && R && !R.paused && R.phase === 'drive') doReset();
        return true;
      }
      const k = KEYMAP[ev.code];
      if (k) {
        held[k] = ev.type === 'keydown';
        if (ev.type === 'keydown' && !ev.repeat) tapped[k] = true;
        return true;
      }
      return !(ev.target instanceof HTMLElement && ev.target.closest('button, input, select, textarea'));
    });
    const clearKeys = () => {
      for (const k of Object.keys(held)) held[k] = false;
    };
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && R && !R.paused && !R.panel && !V.testNoHiddenPause) togglePause();
    });

    // ---------- touch: a steering zone on the left, throttle and brake on the right (7.1) ----------
    const touch = { id: null, x0: 0, steer: 0, on: false };
    if (window.matchMedia?.('(pointer: coarse)').matches) vgp.ui()?.classList.add('vgp-alp-touchy');
    window.addEventListener(
      'pointerdown',
      (ev) => {
        if (ev.pointerType === 'touch') vgp.ui()?.classList.add('vgp-alp-touchy');
      },
      true,
    );

    // ---------- a gamepad, read as it is ----------
    const pad = { steer: 0, thr: 0, brk: 0, hand: false, horn: false, on: false, prev: [] };
    function readPad() {
      pad.on = false;
      const list = navigator.getGamepads?.() || [];
      const g = Array.from(list).find((x) => x && x.connected);
      if (!g) return;
      const b = (i) => g.buttons[i] || { pressed: false, value: 0 };
      const ax = g.axes[0] || 0;
      pad.steer = Math.abs(ax) < 0.08 ? 0 : ax;
      pad.thr = b(7).value || (b(7).pressed ? 1 : 0);
      pad.brk = b(6).value || (b(6).pressed ? 1 : 0);
      pad.hand = b(0).pressed;
      pad.horn = b(2).pressed;
      pad.on = pad.steer !== 0 || pad.thr > 0.02 || pad.brk > 0.02 || pad.hand || pad.horn;
      const edge = (i) => b(i).pressed && !pad.prev[i];
      if (R && !R.panel) {
        if (edge(9)) togglePause();
        if (!R.paused) {
          if (edge(3)) nextView();
          if (edge(1) && R.phase === 'drive') doReset();
        }
      }
      pad.prev = g.buttons.map((x) => x.pressed);
    }

    // ---------- the film look of 1952 (as alpine.js has it): grain and dark corners over the picture ----------
    const film = (() => {
      let node = null, k = 0, want = 0, tt = 0;
      const canvas = game.renderer?.domElement;
      const on = () => !reduced && vgp.store.get('drive.v1', {}).film !== false;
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
        node = el('div', 'vgp-alp-film vgp-drv-film', [el('i', 'grain'), el('i', 'vig')]);
        node.firstChild.style.backgroundImage = `url(${g.toDataURL()})`;
        canvas.parentNode.insertBefore(node, canvas.nextSibling);
      }
      return {
        set(v) {
          want = on() ? v : 0;
        },
        tick(dt, speed = 0) {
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
          tt += dt;
          const flick = (Math.sin(tt * 37) * 0.5 + Math.sin(tt * 91) * 0.3 + (Math.random() - 0.5) * 0.6) * 0.035 * k;
          // the film's edges blur above 80 km/h (7.2)
          const blur = clamp((speed * 3.6 - 80) / 40, 0, 1) * 0.6;
          if (canvas) canvas.style.filter = `sepia(${(0.42 * k).toFixed(3)}) saturate(${(1 - 0.3 * k).toFixed(3)}) contrast(${(1 - 0.16 * k).toFixed(3)}) brightness(${(1 + 0.05 * k + flick).toFixed(3)})${blur > 0.02 ? ` blur(${blur.toFixed(2)}px)` : ''}`;
          node.style.setProperty('--film', k.toFixed(3));
          node.firstChild.style.backgroundPosition = `${(Math.random() * 128) | 0}px ${(Math.random() * 128) | 0}px`;
        },
        off() {
          want = k = 0;
          if (node) node.style.display = 'none';
          if (canvas) canvas.style.filter = '';
        },
      };
    })();

    // ---------- sound: the straight-eight, the snow under the tyres, the horn, a thump (7.2) ----------
    const snd = (() => {
      let ctx = null, out = null, eng = null, noise = null;
      const st = () => game.settings || {};
      const level = () => (st().muted ? 0 : 0.5 * (st().volume ?? 0.7));
      function ensure() {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!ctx) {
          ctx = new AC();
          out = ctx.createGain();
          out.gain.value = level();
          out.connect(ctx.destination);
          const len = ctx.sampleRate * 2;
          noise = ctx.createBuffer(1, len, ctx.sampleRate);
          const d = noise.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        }
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return ctx;
      }
      function start() {
        if (!ensure() || eng) return;
        // the engine: two detuned saws at the firing rate, through a low pass that opens with the load
        const a = ctx.createOscillator(), b = ctx.createOscillator(), sub = ctx.createOscillator();
        a.type = b.type = 'sawtooth';
        sub.type = 'sine';
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = 2;
        const g = ctx.createGain();
        g.gain.value = 0;
        a.connect(lp);
        b.connect(lp);
        sub.connect(g);
        lp.connect(g);
        g.connect(out);
        // the snow: noise through a band pass, crunch to hiss
        const n = ctx.createBufferSource();
        n.buffer = noise;
        n.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 0.8;
        const ng = ctx.createGain();
        ng.gain.value = 0;
        n.connect(bp);
        bp.connect(ng);
        ng.connect(out);
        for (const o of [a, b, sub, n]) o.start();
        eng = { a, b, sub, lp, g, n, bp, ng, hornG: null };
      }
      function tick(c, hornOn) {
        if (!eng || !ctx) return;
        const now = ctx.currentTime;
        out.gain.setTargetAtTime(level(), now, 0.05);
        const fire = (c.rpm / 60) * 4; // a straight-eight fires four times a turn
        eng.a.frequency.setTargetAtTime(fire, now, 0.03);
        eng.b.frequency.setTargetAtTime(fire * 1.007 * 0.5, now, 0.03);
        eng.sub.frequency.setTargetAtTime(fire * 0.5, now, 0.03);
        eng.lp.frequency.setTargetAtTime(220 + c.thr * 900 + c.rpm * 0.12, now, 0.05);
        eng.g.gain.setTargetAtTime(0.1 + c.thr * 0.16, now, 0.05);
        // the tyres: louder with speed, a hiss in a slide, silent on ice
        const iceN = c.surf.filter((x) => x.id === 'ice').length / 4;
        const slide = clamp(Math.abs(c.beta) / (25 * RAD), 0, 1);
        eng.bp.frequency.setTargetAtTime(500 + slide * 2200 + c.speed * 20, now, 0.05);
        eng.ng.gain.setTargetAtTime(clamp(c.speed / 25, 0, 1) * (0.05 + slide * 0.12) * (1 - iceN * 0.9), now, 0.05);
        // the horn: one deep note while held
        if (hornOn && !eng.hornG) {
          const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), hg = ctx.createGain();
          o1.type = o2.type = 'square';
          o1.frequency.value = 196;
          o2.frequency.value = 247;
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 1100;
          hg.gain.value = 0;
          hg.gain.setTargetAtTime(0.12, now, 0.01);
          o1.connect(lp);
          o2.connect(lp);
          lp.connect(hg);
          hg.connect(out);
          o1.start();
          o2.start();
          eng.hornG = { hg, o1, o2 };
        } else if (!hornOn && eng.hornG) {
          const h = eng.hornG;
          h.hg.gain.setTargetAtTime(0, now, 0.02);
          h.o1.stop(now + 0.15);
          h.o2.stop(now + 0.15);
          eng.hornG = null;
        }
      }
      function thump(strength = 1) {
        if (!ensure()) return;
        const now = ctx.currentTime;
        const n = ctx.createBufferSource();
        n.buffer = noise;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 380;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.5 * strength, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        n.connect(lp);
        lp.connect(g);
        g.connect(out);
        n.start(now);
        n.stop(now + 0.4);
      }
      function brass() {
        if (!ensure()) return;
        const now = ctx.currentTime;
        [[392, 0], [523, 0.18], [659, 0.36], [784, 0.54]].forEach(([f, at]) => {
          const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
          o.type = 'sawtooth';
          o.frequency.value = f;
          lp.type = 'lowpass';
          lp.frequency.value = 1600;
          g.gain.setValueAtTime(0, now + at);
          g.gain.linearRampToValueAtTime(0.12, now + at + 0.04);
          g.gain.setTargetAtTime(0, now + at + (at > 0.5 ? 0.9 : 0.16), 0.08);
          o.connect(lp);
          lp.connect(g);
          g.connect(out);
          o.start(now + at);
          o.stop(now + at + 1.6);
        });
      }
      /** a short burst of filtered noise: the base of the bells, the cheers and the snow */
      function burst(at, len, f, q, gain, type = 'bandpass') {
        const n = ctx.createBufferSource();
        n.buffer = noise;
        n.playbackRate.value = 0.7 + Math.random() * 0.6;
        const bp = ctx.createBiquadFilter();
        bp.type = type;
        bp.frequency.value = f;
        bp.Q.value = q;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(gain, at + Math.min(0.02, len * 0.2));
        g.gain.exponentialRampToValueAtTime(0.001, at + len);
        n.connect(bp);
        bp.connect(g);
        g.connect(out);
        n.start(at, Math.random() * 1.5);
        n.stop(at + len + 0.05);
      }
      function tone(at, f, len, gain, type = 'sine') {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type;
        o.frequency.value = f;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(gain, at + 0.005);
        g.gain.exponentialRampToValueAtTime(0.001, at + len);
        o.connect(g);
        g.connect(out);
        o.start(at);
        o.stop(at + len + 0.05);
      }
      /** the tram's bell: two dings (near 0 to 1) */
      function bell(near) {
        if (!ensure()) return;
        const now = ctx.currentTime, k = 0.1 * near;
        for (const at of [0, 0.22]) {
          tone(now + at, 1180, 0.9, k);
          tone(now + at, 2950, 0.5, k * 0.4);
        }
      }
      /** sleigh bells: a shake of small bells */
      function sleigh(near) {
        if (!ensure()) return;
        const now = ctx.currentTime;
        for (let i = 0; i < 5; i++) {
          const at = now + i * 0.07 + Math.random() * 0.03;
          tone(at, 3100 + Math.random() * 900, 0.18, 0.025 * near, 'triangle');
          burst(at, 0.08, 7000, 6, 0.03 * near);
        }
      }
      /** another car's horn, higher and shorter than the limousine's */
      function honk(near) {
        if (!ensure()) return;
        const now = ctx.currentTime;
        tone(now, 410, 0.35, 0.05 * near, 'square');
        tone(now, 520, 0.35, 0.04 * near, 'square');
      }
      /** a cheer from the pavements as the car passes */
      function cheer(strength) {
        if (!ensure()) return;
        const now = ctx.currentTime;
        burst(now, 1.8, 900, 0.8, 0.12 * strength);
        burst(now + 0.1, 1.5, 1800, 1.2, 0.06 * strength);
        for (let i = 0; i < 4; i++) burst(now + 0.15 + Math.random() * 0.8, 0.35, 1200 + Math.random() * 900, 4, 0.05 * strength);
      }
      function quiet() {
        if (!eng || !ctx) return;
        const now = ctx.currentTime;
        eng.g.gain.setTargetAtTime(0, now, 0.05);
        eng.ng.gain.setTargetAtTime(0, now, 0.05);
        if (eng.hornG) tick({ rpm: 0, thr: 0, surf: [], beta: 0, speed: 0 }, false);
      }
      function stop() {
        if (!eng) return;
        quiet();
        const e = eng;
        eng = null;
        setTimeout(() => {
          for (const o of [e.a, e.b, e.sub, e.n]) {
            try {
              o.stop();
            } catch {
              /* already stopped */
            }
          }
        }, 200);
      }
      function pause(on) {
        if (!ctx) return;
        if (on) ctx.suspend().catch(() => {});
        else ctx.resume().catch(() => {});
      }
      return { start, tick, thump, brass, bell, sleigh, honk, cheer, quiet, stop, pause };
    })();

    // ---------- the HUD (7.2) ----------
    function makeHud(r) {
      const time = el('div', 'vgp-alp-time vgp-drv-time', fmt(r.run.clock));
      const speed = el('div', 'vgp-alp-speed', '0');
      const gear = el('span', 'vgp-drv-gear', '1');
      const pen = el('div', 'vgp-alp-split vgp-drv-pen', '');
      const msg = el('div', 'vgp-alp-msg', '');
      const say = el('div', 'vgp-drv-say', '');
      const turnArrow = el('b', 'vgp-drv-arrow', '');
      const turnName = el('span', '', '');
      const turn = el('div', 'vgp-drv-turn', [turnArrow, turnName]);
      const cells = [];
      for (let i = 0; i < Town.SECTIONS.length; i++) cells.push(el('i', ''));
      const strip = el('div', 'vgp-drv-strip', cells);
      const resetB = el('button', 'mb-btn ghost vgp-drv-reset', [el('span', 'kb-only', t('reset')), el('span', 'touch-only', t('resetTouch'))], { type: 'button', onclick: () => doReset() });
      const help = el('div', 'vgp-alp-help', [el('b', 'kb-only', t('ready')), el('b', 'touch-only', t('readyTouch')), el('span', 'kb-only', t('keys')), el('span', 'touch-only', t('touchHelp'))]);
      const title = el('div', 'vgp-alp-title', [el('span', '', r.o.title || t('title'))]);
      // touch: the left of the screen steers; throttle, brake, handbrake and horn on the right
      const zone = el('div', 'vgp-alp-zone');
      const thumb = el('div', 'vgp-alp-thumb');
      zone.append(thumb);
      const bThr = el('button', 'vgp-alp-tb up', t('throttle'), { type: 'button' });
      const bBrk = el('button', 'vgp-alp-tb', t('brake'), { type: 'button' });
      const bHand = el('button', 'vgp-alp-tb vgp-drv-small', t('hand'), { type: 'button' });
      const bHorn = el('button', 'vgp-alp-tb vgp-drv-small', t('horn'), { type: 'button' });
      const bPause = el('button', 'vgp-alp-tp', '❚❚', { type: 'button', 'aria-label': t('pause'), onclick: () => !r.panel && togglePause() });
      const bView = el('button', 'vgp-alp-tp view', '◎', { type: 'button', 'aria-label': t('view'), title: `${t('view')} (C)`, onclick: () => !r.panel && !r.paused && nextView() });
      const capture = (node, ev) => {
        try {
          node.setPointerCapture(ev.pointerId);
        } catch {
          /* the pointer is gone: the events still come */
        }
      };
      const hold = (btn, key) => {
        btn.addEventListener('pointerdown', (ev) => {
          ev.preventDefault();
          capture(btn, ev);
          held[key] = true;
          tapped[key] = true;
          btn.classList.add('on');
        });
        for (const e of ['pointerup', 'pointercancel', 'lostpointercapture'])
          btn.addEventListener(e, () => {
            held[key] = false;
            btn.classList.remove('on');
          });
      };
      hold(bThr, 'up');
      hold(bBrk, 'down');
      hold(bHand, 'hand');
      hold(bHorn, 'horn');
      zone.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        capture(zone, ev);
        touch.id = ev.pointerId;
        touch.x0 = ev.clientX;
        touch.steer = 0;
        touch.on = true;
        const b = zone.getBoundingClientRect();
        thumb.style.left = `${ev.clientX - b.left}px`;
        thumb.style.top = `${ev.clientY - b.top}px`;
        thumb.classList.add('on');
      });
      zone.addEventListener('pointermove', (ev) => {
        if (ev.pointerId !== touch.id) return;
        touch.steer = clamp((ev.clientX - touch.x0) / 70, -1, 1);
        thumb.style.setProperty('--dx', `${touch.steer * 70}px`);
      });
      const lift = (ev) => {
        if (ev.pointerId !== touch.id) return;
        touch.id = null;
        touch.on = false;
        touch.steer = 0;
        thumb.classList.remove('on');
        thumb.style.setProperty('--dx', '0px');
      };
      for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(e, lift);
      const padNode = el('div', 'vgp-alp-touch', [zone, el('div', 'vgp-alp-tbs vgp-drv-tbs', [el('div', 'vgp-drv-row', [bHorn, bHand]), bThr, bBrk]), bPause, bView]);
      const dial = el('div', 'vgp-drv-dial', [speed, el('span', 'u', 'km/h'), gear]);
      const node = el('div', 'vgp-alp-hud vgp-drv-hud', [padNode, el('div', 'vgp-alp-top', [el('div', 'vgp-alp-clock', [time]), pen]), dial, title, turn, strip, msg, say, resetB, help]);
      vgp.ui()?.append(node);
      return { node, time, speed, gear, pen, msg, say, turn, turnArrow, turnName, cells, strip, resetB, help };
    }

    function flash(node, text, cls = '', ms = 1400) {
      if (!node) return;
      node.textContent = text;
      node.className = node.className.replace(/ (ok|bad|count|go|show)/g, '') + ` show ${cls}`;
      clearTimeout(node._t);
      node._t = setTimeout(() => node.classList.remove('show'), ms);
    }
    /** the Princess, lower left: never two lines within 4 s */
    function princess(r, k) {
      if (!r.hud || r.t - (r.lastSay ?? -9) < 4) return;
      r.lastSay = r.t;
      flash(r.hud.say, `“${line(k)}”`, '', 3200);
    }

    // ---------- the camera (7.2): low behind, along the velocity, swinging out in a slide ----------
    const VIEWS = ['chase', 'close', 'bonnet', 'inside'];
    function nextView() {
      if (!R) return;
      R.view = VIEWS[(VIEWS.indexOf(R.view) + 1) % VIEWS.length];
      const all = vgp.store.get('drive.v1', {});
      all.view = R.view;
      vgp.store.set('drive.v1', all);
    }
    const camPos = new Vector3(), camLook = new Vector3();
    // ---------- the opening: three shots (7.2) ----------
    // (a) the Palace from the foot of Slottsbakken, the statue before it, the car at the porch, the date; (b) the
    // Princess from the door through the arch to the car, the chauffeur holding the rear door, which shuts on her;
    // (c) the route on a town plan of the time, with the streets' names and the time allowed. Any key or a tap skips.
    const SHOT_A = 5.5, SHOT_C = 5.5;
    function startOpening(r) {
      r.phase = 'opening';
      const intro = r.street.intro?.(0);
      r.op = { t: 0, b: r.street.hasPrincess && intro ? intro.inT + 1.4 : 3.5 }; // intro(0): the car waits, empty
      r.hud.node.classList.add('gone');
      const cap = el('div', 'vgp-drv-opcap', [el('b', '', t('opDate')), el('span', '', t('opPlace'))]);
      const plan = el('canvas', 'vgp-drv-plan');
      const skip = el('div', 'vgp-drv-opskip', t('opSkip'));
      const node = el('div', 'vgp-drv-open', [plan, cap, skip]);
      node.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        if (R === r) endOpening(r);
      });
      vgp.ui()?.append(node);
      r.op.node = node;
      r.op.cap = cap;
      r.op.plan = plan;
    }
    function endOpening(r) {
      if (r.phase !== 'opening') return;
      r.op.node.remove();
      r.street.intro?.(-1); // she is in her seat, the door shut, the chauffeur at the wheel
      r.phase = 'ready';
      r.readyHold = 0.4; // the key that skipped does not start the car
      r.hud.node.classList.remove('gone');
      clearKeys();
      r.camP = null;
      cameraFor(r, 0, true);
    }
    function openingFrame(r, dt) {
      const op = r.op;
      op.t += dt;
      const T = r.town, at = r.street.palaceAt;
      const tb = op.t - SHOT_A, tc = tb - op.b;
      r.street.update(dt, r.run);
      if (!at) return endOpening(r);
      if (op.t < SHOT_A) {
        // (a) from the foot of the hill, pushing in a little
        const k = op.t / SHOT_A;
        r.street.intro?.(0);
        const p = T.pointAt(T.secStart[1] - 4);
        const [lx, ly, lz] = at(0, 10, 0);
        camPos.set(p.x + (lx - p.x) * 0.08 * k, p.h + 2.4, p.z + (lz - p.z) * 0.08 * k);
        camLook.set(lx, ly, lz);
        camera.fov = 38;
      } else if (tb < op.b) {
        // (b) from the apron before the porch, on the middle arch's line and over the car's roof: the door through the
        // arch (no pier on that line), her walk out under it to the car, the chauffeur holding the rear door
        r.street.intro?.(tb);
        const k = clamp((tb - 0.8) / Math.max(1, op.b - 2.2), 0, 1);
        const e = k * k * (3 - 2 * k);
        const [px, py, pz] = at(0.5 + e * 2.0, 4.1 - e * 0.4, 17.5 - e * 1.5);
        const a = at(0, 1.7, 0.4), b = at(1.0, 1.2, 8.6);
        camPos.set(px, py, pz);
        camLook.set(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e);
        camera.fov = 44;
      } else if (tc < SHOT_C) {
        r.street.intro?.(-1);
        drawPlan(r, op.plan, clamp(tc / (SHOT_C * 0.6), 0, 1));
      } else return endOpening(r);
      op.cap.classList.toggle('show', op.t > 0.6 && op.t < SHOT_A - 0.4);
      op.plan.classList.toggle('show', tc >= 0);
      if (tc < 0) {
        camera.position.copy(camPos);
        camera.lookAt(camLook);
        camera.updateProjectionMatrix();
      }
    }
    /** the route drawn on a town plan of the time, `k` of it drawn so far */
    function drawPlan(r, cv, k) {
      const T = r.town;
      const W2 = Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1)), H2 = Math.round(cv.clientHeight * Math.min(2, devicePixelRatio || 1));
      if (!W2 || !H2) return;
      if (cv.width !== W2 || cv.height !== H2) {
        cv.width = W2;
        cv.height = H2;
      }
      const g = cv.getContext('2d');
      const u = Math.min(W2, H2) / 100;
      // the paper, a margin and a faint grid of the plan's squares
      g.fillStyle = '#ece1c6';
      g.fillRect(0, 0, W2, H2);
      g.strokeStyle = 'rgba(90, 70, 40, 0.12)';
      g.lineWidth = u * 0.15;
      for (let x = 0; x < W2; x += u * 8) g.strokeRect(x, -1, u * 8, H2 + 2);
      for (let y = 0; y < H2; y += u * 8) g.strokeRect(-1, y, W2 + 2, u * 8);
      // the corridors' extent, fitted
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const C of T.corridors) for (let i = 0; i < C.n; i += 4) {
        x0 = Math.min(x0, C.x[i]);
        x1 = Math.max(x1, C.x[i]);
        z0 = Math.min(z0, C.z[i]);
        z1 = Math.max(z1, C.z[i]);
      }
      const St = r.street.stadium;
      if (St) {
        x0 = Math.min(x0, St.x - 60);
        x1 = Math.max(x1, St.x + 60);
        z0 = Math.min(z0, St.z - 60);
        z1 = Math.max(z1, St.z + 60);
      }
      const sc = Math.min((W2 - u * 30) / (x1 - x0), (H2 - u * 26) / (z1 - z0));
      const ox = W2 / 2 - ((x0 + x1) / 2) * sc, oz = H2 / 2 + u * 3 - ((z0 + z1) / 2) * sc;
      const X = (x) => ox + x * sc, Z = (z) => oz + z * sc;
      // the streets: every corridor as a pale band with a dark edge, and the crossing streets across
      const band = (C, w0) => {
        g.beginPath();
        for (let i = 0; i < C.n; i += 2) (i ? g.lineTo : g.moveTo).call(g, X(C.x[i]), Z(C.z[i]));
        g.lineWidth = w0;
        g.stroke();
      };
      g.lineCap = g.lineJoin = 'round';
      g.strokeStyle = '#5b4a33';
      for (const C of T.corridors) band(C, Math.max(2, 13 * sc + u * 0.35));
      g.strokeStyle = '#f7f0dc';
      for (const C of T.corridors) band(C, Math.max(1, 13 * sc));
      g.strokeStyle = '#5b4a33';
      g.lineWidth = u * 0.3;
      for (const x of T.crossings || []) {
        const p = T.pointAt(x.s);
        const nx = -Math.sin(p.psi), nz = Math.cos(p.psi);
        g.beginPath();
        g.moveTo(X(p.x - nx * 90), Z(p.z - nz * 90));
        g.lineTo(X(p.x + nx * 90), Z(p.z + nz * 90));
        g.stroke();
      }
      // the Palace and the stadium, as blocks
      g.fillStyle = '#8b7a5c';
      const block = (cx, cz, psi, a, b) => {
        g.save();
        g.translate(X(cx), Z(cz));
        g.rotate(psi);
        g.fillRect(-a * sc, -b * sc, 2 * a * sc, 2 * b * sc);
        g.restore();
      };
      const pal = r.street.palaceAt?.(0, 0, -9);
      if (pal) block(pal[0], pal[2], T.start.psi, 50, 9);
      if (St) {
        g.beginPath();
        g.ellipse(X(St.x), Z(St.z), 111 * sc, 61 * sc, -St.rotY, 0, Math.PI * 2); // its long axis along the last stretch
        g.fill();
      }
      // the route, drawn on in red up to k
      const M = T.main;
      const n = Math.max(2, Math.floor(M.n * k));
      g.strokeStyle = '#b3171d';
      g.lineWidth = u * 0.9;
      g.beginPath();
      for (let i = 0; i < n; i += 2) (i ? g.lineTo : g.moveTo).call(g, X(M.x[i]), Z(M.z[i]));
      g.stroke();
      // the names: the sections' streets, the Palace and the stadium
      g.fillStyle = '#3b2c1a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const boxes = []; // the labels drawn so far, so that none lies over another
      const label = (txt, x, z, size, italic = true, tries = [[0, 0]]) => {
        g.font = `${italic ? 'italic ' : ''}${Math.round(u * size)}px 'Playfair Display', Georgia, serif`;
        const w = g.measureText(txt).width / 2 + u, h = u * size * 0.7;
        let at = null;
        for (const [dx, dy] of tries) {
          const bx = X(x) + dx, by = Z(z) + dy;
          if (!boxes.some((b) => Math.abs(b[0] - bx) < b[2] + w && Math.abs(b[1] - by) < b[3] + h)) {
            at = [bx, by];
            break;
          }
        }
        if (!at) at = [X(x) + tries[0][0], Z(z) + tries[0][1]];
        boxes.push([at[0], at[1], w, h]);
        g.lineWidth = u * 0.6;
        g.strokeStyle = 'rgba(236, 225, 198, 0.9)';
        g.strokeText(txt, at[0], at[1]);
        g.fillText(txt, at[0], at[1]);
      };
      const seen = new Set();
      Town.SECTIONS.forEach((S, i) => {
        const nm = vgp.t(S.name);
        if (seen.has(nm)) return;
        seen.add(nm);
        const s0 = T.secStart[i], s1 = T.secStart[i + 1] ?? T.finish;
        const p = T.pointAt((s0 + s1) / 2);
        // beside the street, either side and further out until it is clear of the others
        const nx = -Math.sin(p.psi), nz = Math.cos(p.psi);
        const tries = [];
        for (const k of [9, 14, 20, 27]) for (const sd of i % 2 ? [1, -1] : [-1, 1]) tries.push([nx * u * k * sd, nz * u * k * sd]);
        label(nm, p.x, p.z, 2.3, true, tries);
      });
      if (St) label(t('opBislett'), St.x, St.z, 2.8, false);
      if (pal) label(t('opPalace'), pal[0], pal[2], 2.8, false, [[-u * 12, -u * 3], [-u * 12, u * 4], [u * 12, -u * 4]]);
      // the title, and the clock with the time allowed
      g.textAlign = 'left';
      g.font = `${Math.round(u * 4)}px 'Playfair Display', Georgia, serif`;
      g.fillStyle = '#3b2c1a';
      g.fillText(t('opPlan'), u * 5, u * 7);
      const cx = W2 - u * 12, cy = H2 - u * 17, rad = u * 7.5;
      g.fillStyle = '#f7f0dc';
      g.strokeStyle = '#3b2c1a';
      g.lineWidth = u * 0.5;
      g.beginPath();
      g.arc(cx, cy, rad, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      const allowed = r.run.diff.clock;
      for (let m = 0; m < 60; m += 5) {
        const a = (m / 60) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx + Math.sin(a) * rad * 0.82, cy - Math.cos(a) * rad * 0.82);
        g.lineTo(cx + Math.sin(a) * rad * 0.94, cy - Math.cos(a) * rad * 0.94);
        g.stroke();
      }
      // the hand sweeps the time allowed, a red sector for it
      const sweep = ((allowed / 60) % 1 || 1) * Math.PI * 2 * k;
      g.fillStyle = 'rgba(179, 23, 29, 0.25)';
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, rad * 0.8, -Math.PI / 2, -Math.PI / 2 + sweep);
      g.fill();
      g.strokeStyle = '#b3171d';
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.sin(sweep) * rad * 0.78, cy - Math.cos(sweep) * rad * 0.78);
      g.stroke();
      g.textAlign = 'center';
      g.fillStyle = '#3b2c1a';
      g.font = `${Math.round(u * 3)}px 'Playfair Display', Georgia, serif`;
      g.fillText(fmt(allowed), cx, cy + rad + u * 3.4);
      g.font = `italic ${Math.round(u * 2)}px 'Playfair Display', Georgia, serif`;
      g.fillText(t('opAllowed'), cx, cy + rad + u * 5.6);
    }

    function cameraFor(r, dt, snap = false) {
      const c = r.run.car;
      const T = r.town;
      const h = T.world.h(c.x, c.z);
      const spd = c.speed;
      // the heading the camera follows: between the nose and the way the car is going
      const vx = Math.cos(c.psi) * c.u - Math.sin(c.psi) * c.v, vz = Math.sin(c.psi) * c.u + Math.cos(c.psi) * c.v;
      const go = spd > 2 && c.u > -0.5 ? Math.atan2(vz, vx) : c.psi;
      const k = clamp(spd / 8, 0, 1);
      let want = c.psi + Math.atan2(Math.sin(go - c.psi), Math.cos(go - c.psi)) * 0.7 * k;
      if (c.u < -0.5) want = c.psi;
      if (snap || r.camYaw == null) r.camYaw = want;
      const dy = Math.atan2(Math.sin(want - r.camYaw), Math.cos(want - r.camYaw));
      r.camYaw += dy * Math.min(1, dt * 3.6); // it swings after the car, so a slide shows the car's side
      const yaw = r.camYaw;
      const fx = Math.cos(yaw), fz = Math.sin(yaw);
      // the car as seen from outside, but in the driver's own view from inside it
      r.street.car.view?.(r.phase === 'arrive' || r.phase === 'held' ? 'chase' : r.view);
      if (r.phase === 'arrive' || r.phase === 'held') {
        // the arrival (8.2): from the pavement ahead of the rear door and out from it, so the door, her stepping out and
        // the chauffeur's salute are seen side on, with nobody between the lens and them
        const cs = Math.cos(c.psi), sn = Math.sin(c.psi);
        const ax = c.x - cs * 0.9, az = c.z - sn * 0.9; // the rear door
        const rx = -sn, rz = cs; // to the right: the pavement's side
        const k2 = clamp((r.arriveT || 0) / 3, 0, 1);
        const fwd = 5.6 - k2 * 1.2, out = 4.8 - k2 * 0.8;
        camPos.set(ax + cs * fwd + rx * out, h + 1.75, az + sn * fwd + rz * out);
        camLook.set(ax + rx * 1.2 - cs * 0.4, h + 1.2, az + rz * 1.2 - sn * 0.4);
        // then after her, from behind and the street's side (the pavement has the crowd and the houses), high enough to
        // see over the people: her walk along the runner and the door under the rings ahead of her
        const her = r.street.princessAt?.();
        if (her && r.arriveT > 3.3) {
          // the way she goes: to the stadium's door, or on along the street without one
          const door = r.street.stadium?.door;
          let ux = cs, uz = sn;
          if (door) {
            const dx = door[0] - her.x, dz = door[1] - her.z, dl = Math.hypot(dx, dz);
            if (dl > 2) (ux = dx / dl), (uz = dz / dl);
          }
          const aim = door ? new camLook.constructor(door[0], h + 4.5, door[1]) : her.clone().setY(h + 3.6).add(new camLook.constructor(ux * 14, 0, uz * 14));
          // her and the door both in the frame: the look between them, nearer her
          aim.lerp(her.clone().setY(h + 1.6), 0.45);
          r.herLook = (r.herLook || camLook.clone()).lerp(aim, Math.min(1, dt * 5));
          // behind her on her way and to the street's side of it (the left of her way: the pavement's crowd is right)
          camPos.set(her.x - ux * 7 + uz * 2.8, h + 2.7, her.z - uz * 7 - ux * 2.8);
        }
        if (r.herLook) camLook.copy(r.herLook);
        if (!r.camP) r.camP = camPos.clone();
        r.camP.lerp(camPos, Math.min(1, dt * (r.herLook ? 5 : 2.5)));
        r.fov += (52 - r.fov) * Math.min(1, dt * 2);
        camera.position.copy(r.camP);
        camera.lookAt(camLook);
        camera.fov = r.fov;
        camera.updateProjectionMatrix();
        return;
      }
      const v = r.view;
      const kmh = spd * 3.6;
      // on the bonnet and inside: fixed to the car's body, as a camera bolted to it, no lag, no swing, no shake
      const carD = r.street.car;
      if ((v === 'bonnet' || v === 'inside') && carD.tilt && carD.eyes?.[v]) {
        const e = carD.eyes[v];
        carD.group.updateMatrixWorld(true);
        camera.position.set(e.at[0], e.at[1], e.at[2]);
        carD.tilt.localToWorld(camera.position);
        // the camera looks down its −z: turned to look along the body's +x, tipped a little down
        carD.tilt.getWorldQuaternion(camera.quaternion);
        camera.rotateY(-Math.PI / 2);
        camera.rotateX(-e.down);
        const fovT = (v === 'inside' ? 68 : 66) + clamp(kmh / 150, 0, 1) * (v === 'inside' ? 8 : 12);
        if (snap || !r.camP) r.fov = fovT;
        r.camP = camera.position.clone();
        r.fov += (fovT - r.fov) * Math.min(1, dt * 3);
        camera.fov = r.fov;
        camera.near = v === 'inside' ? 0.05 : 0.15;
        camera.far = 1400;
        camera.updateProjectionMatrix();
        return;
      }
      let back, up, ahead, fov;
      if (v === 'bonnet') {
        back = -0.6;
        up = 1.55;
        ahead = 30;
        fov = 64 + clamp(kmh / 150, 0, 1) * 18;
      } else {
        const close = v === 'close';
        // close behind and low, as an open-road racer's camera sits; the street opens up with the speed
        back = (close ? 5.4 : 7.2) + clamp(kmh / 150, 0, 1) * 2.0;
        up = (close ? 1.85 : 2.5) - clamp(kmh / 150, 0, 1) * 0.3;
        ahead = 9 + clamp(kmh / 150, 0, 1) * 10;
        fov = 58 + clamp(kmh / 150, 0, 1) * 24;
        // an upright phone: further back and higher, so the car sits above the thumbs and the street shows ahead
        if (camera.aspect < 1) {
          back += 3.5;
          up += 1.6;
          fov += 8;
        }
      }
      // a jolt forward under the brakes, a shake on the rails and the cobbles
      // (the car pulls away from the camera as it gathers speed and comes back at it under the brakes)
      const jolt = clamp(-c.ax / 7, -0.9, 1.0);
      const shake = reduced ? 0 : (c.bump || 0) * clamp(spd / 20, 0, 1) * 0.06 + clamp((kmh - 100) / 60, 0, 1) * 0.014;
      const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
      // the swing out to the side of the slide
      const side = v === 'bonnet' ? 0 : clamp(c.beta, -0.5, 0.5) * 1.6;
      const px = c.x - fx * (back - jolt) - Math.sin(yaw) * side, pz = c.z - fz * (back - jolt) + Math.cos(yaw) * side;
      const ph = v === 'bonnet' ? h : T.world.h(px, pz);
      const tx = v === 'bonnet' ? c.x + Math.cos(c.psi) * 0.4 : px, tz = v === 'bonnet' ? c.z + Math.sin(c.psi) * 0.4 : pz;
      const lookYaw = v === 'bonnet' ? c.psi : yaw;
      camPos.set(tx + sx, Math.max(ph, h) + up + sy + (v === 'bonnet' ? c.pitch * -0.5 : 0), tz);
      camLook.set(c.x + Math.cos(lookYaw) * ahead, h + (v === 'bonnet' ? 1.1 : 1.0), c.z + Math.sin(lookYaw) * ahead);
      // the game sets the camera every frame: the run keeps its own and puts it on the camera
      if (snap || !r.camP) {
        r.camP = camPos.clone();
        r.fov = fov;
      } else r.camP.lerp(camPos, Math.min(1, dt * (v === 'bonnet' ? 30 : 10)));
      camera.position.copy(r.camP);
      camera.lookAt(camLook);
      if (v === 'bonnet') camera.rotateZ(c.roll * 0.6);
      r.fov += (fov - r.fov) * Math.min(1, dt * 3);
      camera.fov = r.fov;
      camera.near = 0.3; // the models' layers lie 5 cm apart: a nearer plane makes them fight in the distance
      camera.far = 1400;
      camera.updateProjectionMatrix();
    }

    // ---------- a run ----------
    V.run = async (o = {}) => {
      let town = o.town || V.town();
      let vehicles = o.vehicles || V.vehicles();
      await Promise.all([W.models?.(), DW.models?.(), town === 'new' ? DW.townB?.() : null, vehicles === 'new' ? DW.carsB?.() : null]);
      if (town === 'new' && !DW.metaB) town = 'old'; // its file missing: the first town
      if (vehicles === 'new' && !DW.metaCarsB) vehicles = 'old'; // and the second kit's: the first kit's traffic
      if (R) finishRun();
      const T = Town.town();
      if (R0.street && (R0.town !== town || R0.vehicles !== vehicles)) {
        // the other town or traffic chosen while the street is up: the new one in its place
        const old = R0.street;
        R0.street = DW.build(T, { era: 1952, town, vehicles });
        R0.town = town;
        R0.vehicles = vehicles;
        W.swap(R0.street);
        old.dispose();
      }
      if (!R0.street) {
        R0.street = DW.build(T, { era: 1952, town, vehicles });
        R0.town = town;
        R0.vehicles = vehicles;
        R0.release = vgp.lockInput();
        W.enter(R0.street);
        vgp.ui()?.classList.add('vgp-drv');
      }
      V.active = true;
      const difficulty = o.difficulty || vgp.game?.settings?.difficulty || 'normal';
      // the traffic's chance: one of the twenty seeds the check drives (5.2), so no two attempts are quite the same
      const seed = o.seed != null ? o.seed : 1 + Math.floor(Math.random() * 20);
      const run = new Town.Run(T, { difficulty, driver: o.auto ? { shortcut: o.shortcut } : null, seed, vehicles });
      clearKeys();
      return new Promise((resolve) => {
        R = {
          o,
          town: T,
          run,
          street: R0.street,
          resolve,
          acc: 0,
          t: 0,
          phase: 'ready', // 'ready' at the steps, 'drive', 'bay' past the line, 'done'
          thr: 0,
          brk: 0,
          paused: false,
          panel: null,
          view: vgp.store.get('drive.v1', {}).view || 'chase',
          resets: 0,
          nearMiss: 0,
          people: 0,
          said: {},
          iceT: 0,
        };
        V.current = R;
        R.hud = makeHud(R);
        R.street.update(0, run);
        cameraFor(R, 0, true);
        snd.start();
        film.set(0.25);
        if (o.auto) {
          R.phase = 'drive';
          R.hud.help.classList.add('gone');
        } else if (o.opening !== false) startOpening(R);
      });
    };

    function finishRun() {
      if (!R) return;
      snd.quiet();
      R.hud?.node.remove();
      R.panel?.remove();
      R.pauseNode?.remove();
      if (R.paused) snd.pause(false);
      R = null;
    }
    const clearPause = () => document.querySelectorAll('.vgp-drv-pause').forEach((n) => n.remove());

    V.leave = () => {
      if (R) {
        const r = R;
        finishRun();
        r.resolve(result(r, 'left'));
      }
      clearPause();
      if (!V.active) return;
      V.active = false;
      snd.stop();
      film.off();
      W.leave();
      vgp.ui()?.classList.remove('vgp-drv');
      R0.street = null;
      R0.release?.();
      R0.release = null;
      clearKeys();
    };

    function result(r, status) {
      const run = r.run;
      const c = run.car;
      const time = run.finishT != null ? run.finishT + run.penalty : null;
      return {
        status,
        time,
        left: run.finishT != null ? run.diff.clock - time : null,
        penalty: run.penalty,
        hits: run.hits,
        people: r.people,
        nearMiss: r.nearMiss,
        slide: run.slideT,
        top: run.topV * 3.6,
        parked: !!r.parked,
        resets: r.resets,
        speedAtStop: c.speed,
      };
    }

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
      clearKeys();
      const keep = el('button', 'mb-btn primary', [el('span', '', t('keepOn')), el('kbd', 'kb-only', 'Esc')], { type: 'button', onclick: () => togglePause() });
      const quit = el('button', 'mb-btn ghost', t('leave'), { type: 'button', onclick: () => leaveRun() });
      const btns = [keep, quit];
      if (!reduced) {
        const filmBtn = el('button', 'mb-btn ghost', '', { type: 'button' });
        const label = () => (filmBtn.textContent = t(vgp.store.get('drive.v1', {}).film === false ? 'filmOff' : 'filmOn'));
        filmBtn.onclick = () => {
          const all = vgp.store.get('drive.v1', {});
          all.film = all.film === false;
          vgp.store.set('drive.v1', all);
          label();
          film.set(0.25);
        };
        label();
        btns.push(filmBtn);
      }
      R.pauseNode = el('div', 'vgp-alp-pause vgp-drv-pause', [el('div', 'vgp-alp-card', [el('h2', '', t('paused')), el('div', 'vgp-alp-btns', btns)])]);
      vgp.ui()?.append(R.pauseNode);
      keep.focus({ preventScroll: true });
    }
    function leaveRun() {
      if (!R) return clearPause();
      const r = R;
      r.pauseNode?.remove();
      finishRun();
      r.resolve(result(r, 'left'));
      if (r.o.test) V.leave();
    }
    function doReset() {
      const r = R;
      if (!r || r.phase !== 'drive') return;
      r.run.reset();
      r.resets++;
      r.camYaw = null;
      r.camP = null;
      flash(r.hud.pen, '+3 s', 'bad', 1800);
    }

    // ---------- every frame ----------
    // by hand, for vikersund-gp/drive/stills.mjs and check.mjs: step the drive without waiting for frames (the frame
    // hook then leaves it alone), and read where it stands
    let byHand = false, kept = null;
    V.debug = {
      byHand: (on = true) => (byHand = !!on),
      step: (dt) => {
        frame(dt);
        kept = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov, near: camera.near, far: camera.far };
      },
      get R() {
        return R;
      },
      /** the camera at p = [x, y, z] looking at t, kept there until the next step (for looking at the town) */
      look: (p, t, fov = camera.fov) => {
        camera.position.set(p[0], p[1], p[2]);
        camera.lookAt(t[0], t[1], t[2]);
        kept = { p: camera.position.clone(), q: camera.quaternion.clone(), fov, near: camera.near, far: camera.far };
      },
    };
    vgp.beforeRender((dt) => {
      if (!V.active) return;
      if (byHand) {
        // the game has moved its camera since: the drive's own, as the last step left it
        if (kept) {
          camera.position.copy(kept.p);
          camera.quaternion.copy(kept.q);
          Object.assign(camera, { fov: kept.fov, near: kept.near, far: kept.far });
          camera.updateProjectionMatrix();
        }
        return;
      }
      if (vgp.director?.busy) return film.tick(dt);
      frame(Math.min(dt, 0.1));
    });

    function frame(dt) {
      readPad();
      const r = R;
      if (!r) {
        film.tick(dt);
        return;
      }
      const run = r.run;
      const c = run.car;
      film.tick(dt, c.speed);
      if (r.paused) return;
      if (r.phase === 'opening') return openingFrame(r, dt);
      if (r.readyHold > 0) r.readyHold -= dt;
      // the hands: keys ramp (7.1), the thumb and the stick are read as they are
      const kThr = held.up || tapped.up ? 1 : 0, kBrk = held.down || tapped.down ? 1 : 0;
      r.thr += clamp(kThr - r.thr, -dt / 0.08, dt / 0.12);
      r.brk += clamp(kBrk - r.brk, -dt / 0.08, dt / 0.08);
      // a key is on or off, and asks for all of the lock: the car's own steering makes that the lock for the speed
      // and never more than the front tyres can use (drive-physics.js, the limiter), so a key at speed is a firm
      // turn and not a spin; the thumb and the stick are proportional
      let steer = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      if (touch.on) steer = touch.steer;
      let thr = r.thr, brk = r.brk;
      if (pad.on) {
        if (Math.abs(pad.steer) > Math.abs(steer)) steer = pad.steer;
        thr = Math.max(thr, pad.thr);
        brk = Math.max(brk, pad.brk);
      }
      const hand = held.hand || pad.hand;
      const horn = held.horn || pad.horn;
      for (const k of Object.keys(tapped)) tapped[k] = false;
      if (r.phase === 'ready' && !(r.readyHold > 0) && (thr > 0.05 || steer !== 0)) {
        r.phase = 'drive';
        r.hud.help.classList.add('gone');
        princess(r, 'start');
      }
      const inp = { steer, throttle: thr, brake: brk, handbrake: hand, horn, hands: steer !== 0 || touch.on || pad.steer !== 0 };
      if (r.phase === 'drive' || r.phase === 'bay') {
        r.acc = Math.min(r.acc + dt, DT * 8);
        while (r.acc >= DT) {
          r.acc -= DT;
          // in the bay the clock has stopped and the driver lets go: the player parks
          // in the bay the scripted driver stops the car at the runner
          if (r.phase === 'bay' && run.driver) run.driver = null;
          run.step(r.phase === 'bay' && r.o.auto ? { brake: 1, steer: 0 } : inp);
          for (const ev of run.events) onEvent(r, ev);
          r.t += DT;
        }
      }
      if (r.phase === 'arrive' || r.phase === 'held') {
        // the car stands; the door opens after a moment
        r.acc = Math.min(r.acc + dt, DT * 8);
        while (r.acc >= DT) {
          r.acc -= DT;
          run.driver = null;
          run.step({ brake: 1, steer: 0 });
        }
        r.arriveT += dt;
        r.street.car.door?.(clamp((r.arriveT - 0.7) / 1.1, 0, 1));
        // the chauffeur at the door, the constable's salute, the Princess along the runner and in at the door (8.2)
        const inside = r.street.arrive?.(r.arriveT);
        if (r.phase === 'arrive' && r.arriveT > 3.4 && (inside !== false || r.arriveT > 14)) {
          r.phase = 'held';
          snd.quiet();
          r.resolve(r.arriveRes);
        }
      }
      if (r.phase === 'bay') {
        r.bayT = (r.bayT || 0) + dt;
        if ((c.speed < 0.3 && r.bayT > 0.6) || r.bayT > 9) endRun(r);
      }
      r.street.update(dt, run);
      cameraFor(r, dt);
      snd.tick(c, (run.hornOn || horn) && r.phase !== 'done');
      if (r.phase === 'drive' || r.phase === 'bay') streetSounds(r, dt);
      hud(r);
    }

    /** the street's own sounds: trams ring, sledges jingle, the pavements cheer (7.2) */
    function streetSounds(r, dt) {
      const run = r.run, c = run.car, tr = run.traffic;
      r.sndT = r.sndT || {};
      const due = (k, every) => {
        if ((r.sndT[k] ?? -1e9) + every > r.t) return false;
        r.sndT[k] = r.t;
        return true;
      };
      if (tr) {
        for (const it of tr.items) {
          if (it.state === 'gone' || it.state === 'free') continue;
          const dist = Math.hypot(it.x - c.x, it.z - c.z);
          const near = clamp(1 - dist / 70, 0, 1);
          if (it.kind === 'tram' && dist < 55 && it.mode !== 'still' && due('tram' + it.id, 6)) snd.bell(near);
          else if (it.kind === 'sledge' && dist < 40 && due('sl' + it.id, 0.5)) snd.sleigh(near);
        }
      }
      // the crowds: Karl Johans gate at the University, and the last stretch to Bislett
      const T = r.town;
      for (const s of [T.secStart[1] + 60, T.secStart[1] + 180, T.secStart[2] + 40, T.finish - 160, T.finish - 60]) {
        if (run.best > s - 25 && run.best < s && due('cheer' + s, 1e9)) snd.cheer(clamp(c.speed / 20, 0.5, 1));
      }
    }

    function onEvent(r, ev) {
      if (ev.type === 'honk') snd.honk(0.8);
      const run = r.run;
      if (ev.type === 'bank') {
        snd.thump(clamp(ev.speed / 10, 0.2, 1));
        if (ev.speed > 3) princess(r, ev.kind === 'tram' ? 'tram' : ev.kind ? 'car' : 'bank');
      } else if (ev.type === 'finish') {
        r.phase = 'bay';
        snd.brass();
        const late = run.diff.clock - (run.finishT + run.penalty) < 0;
        flash(r.hud.msg, t(late ? 'late' : 'onTime'), late ? 'bad' : 'ok', 3000);
        princess(r, late ? 'lateL' : 'finish');
        r.hitsAtLine = run.hits;
      } else if (ev.type === 'penalty') {
        flash(r.hud.pen, `+${ev.s} s`, 'bad', 1800);
        if (ev.person) {
          r.people++;
          snd.thump(0.5);
          flash(r.hud.msg, t('personHit'), 'bad', 1500);
          princess(r, 'person');
        }
      } else if (ev.type === 'near') {
        r.nearMiss++;
        flash(r.hud.msg, t('nearMiss'), '', 900);
        if (r.nearMiss === 1) princess(r, 'near');
      } else if (ev.type === 'constable') princess(r, 'constable');
    }

    function endRun(r) {
      if (r.phase === 'done') return;
      r.phase = 'done';
      const run = r.run;
      // parked like a chauffeur: stopped with the rear door within 2.5 m of the runner, nothing touched in the bay (4.4)
      const c = run.car;
      const door = { x: c.x - Math.cos(c.psi) * 0.9, z: c.z - Math.sin(c.psi) * 0.9 };
      const bay = r.town.pointAt(r.town.finish + Town.BAY - 2);
      const rx = bay.x - Math.sin(bay.psi) * (bay.w / 2 - 1.2), rz = bay.z + Math.cos(bay.psi) * (bay.w / 2 - 1.2);
      r.parked = c.speed < 0.5 && Math.hypot(door.x - rx, door.z - rz) < 2.5 + 1.2 && run.hits === (r.hitsAtLine ?? run.hits);
      const res = result(r, run.diff.clock - (run.finishT + run.penalty) >= 0 ? 'ok' : 'late');
      if (!r.o.auto) saveBest(res); // the scripted driver's runs are not the player's
      snd.quiet();
      if (r.o.test) showTestPanel(r, res);
      else {
        // the arrival (8.2): the film goes to full, the chauffeur opens the door, the crowd roars; then the Games
        r.phase = 'arrive';
        r.arriveT = 0;
        r.arriveRes = res;
        r.hud?.node.classList.add('gone');
        film.set(1);
        snd.cheer(1);
      }
    }

    function saveBest(res) {
      if (res.time == null) return;
      const all = vgp.store.get('drive.v1', {});
      const d = vgp.game?.settings?.difficulty || 'normal';
      all.best = all.best || {};
      if (!all.best[d] || res.time < all.best[d]) all.best[d] = Math.round(res.time * 10) / 10;
      vgp.store.set('drive.v1', all);
    }

    function showTestPanel(r, res) {
      const again = el('button', 'mb-btn primary', t('again'), { type: 'button', onclick: () => V.run({ ...r.o, opening: false }) });
      const menu = el('button', 'mb-btn ghost', t('menu'), { type: 'button', onclick: () => V.leave() });
      const head = res.status === 'ok' ? `${t('onTime')} · ${fmt(res.left)} ${t('left')}` : `${t('late')} · ${fmt(-res.left)} ${t('over')}`;
      const rows = [
        [t('pen'), `${res.penalty.toFixed(0)} s`],
        [t('hits'), String(res.hits)],
        [t('slides'), `${res.slide.toFixed(1)} s`],
        [t('top'), `${res.top.toFixed(0)} km/h`],
      ];
      r.panel = el('div', 'vgp-alp-pause vgp-drv-pause', [
        el('div', 'vgp-alp-card', [
          el('h2', '', head),
          res.parked ? el('div', 'vgp-drv-parked', t('parked')) : null,
          el('div', 'vgp-drv-rows', rows.map(([a, b]) => el('div', '', [el('span', '', a), el('b', '', b)]))),
          el('div', 'vgp-alp-btns', [again, menu]),
        ]),
      ]);
      vgp.ui()?.append(r.panel);
      again.focus({ preventScroll: true });
    }

    // ---------- the HUD every frame ----------
    function hud(r) {
      const h = r.hud, run = r.run, c = run.car;
      const left = run.finishT != null ? run.diff.clock - run.finishT - run.penalty : run.clock;
      h.time.textContent = fmt(left);
      h.time.classList.toggle('amber', left < 20 && left >= 10);
      h.time.classList.toggle('red', left < 10);
      if (r.phase === 'drive') {
        if (left < 30 && !r.said.t30) {
          r.said.t30 = true;
          princess(r, 't30');
        }
        if (left < 10 && !r.said.t10) {
          r.said.t10 = true;
          princess(r, 't10');
        }
      }
      h.speed.textContent = String(Math.round(c.speed * 3.6));
      h.gear.textContent = c.gear < 0 ? 'R' : String(c.gear);
      // the way: 80 m before each turn, its arrow and its street
      const s = run.best;
      const next = r.town.turns.find((tn) => tn.s > s - 10 && tn.s - s < 80);
      if (next) {
        h.turn.classList.add('show');
        h.turnArrow.textContent = next.hairpin ? (next.a > 0 ? '⮌' : '⮎') : next.a > 0 ? '←' : '→';
        h.turnName.textContent = next.street;
      } else h.turn.classList.remove('show');
      // the strip of sections
      const sec = run.sec;
      h.cells.forEach((cell, i) => {
        cell.className = i + 1 < sec ? 'done' : i + 1 === sec ? 'here' : '';
      });
      // ice under the front wheels: a word on easy, a line from the Princess now and then
      const onIce = c.surf[0].id === 'ice' || c.surf[1].id === 'ice';
      if (onIce && r.phase === 'drive') {
        r.iceT += DT;
        if (run.diff === Town.DIFF.easy && r.iceT < DT * 2) flash(h.msg, t('ice'), 'bad', 700);
        if (c.speed > 12 && !r.said.ice) {
          r.said.ice = true;
          princess(r, 'ice');
        }
      } else r.iceT = 0;
      if (Math.abs(c.beta) > 35 * RAD && c.speed > 8 && !r.said.slide) {
        r.said.slide = true;
        princess(r, 'slide');
      }
      // back on the road: offered when stuck, backwards or still for 4 s
      const stuckish = r.phase === 'drive' && (c.stuck > 0 || run.still > 4 || (c.u < -1 && !c.brk) || Math.abs(Math.atan2(Math.sin(c.psi - (r.town.locate(c.x, c.z)?.psi ?? c.psi)), Math.cos(c.psi - (r.town.locate(c.x, c.z)?.psi ?? c.psi)))) > 2);
      h.resetB.classList.toggle('show', stuckish);
    }

    // ---------- straight in, for testing ----------
    if (params.get('drive')) {
      const go = () => {
        if (!vgp.driveWorld?.build) return;
        V.run({ test: true, auto: params.get('auto') === '1', shortcut: params.get('shortcut') || undefined, difficulty: params.get('difficulty') || undefined, seed: params.get('seed') ? Number(params.get('seed')) : undefined }).catch((err) => console.error('[vgp] drive failed', err));
      };
      setTimeout(go, 600);
    }
  });
})();
