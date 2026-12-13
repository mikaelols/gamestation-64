// Chamonix 1924: the sounds of the event, all made in the browser with Web Audio (no sound files). See
// vikersund-gp/CHAMONIX.md, section 7.3. No loudspeaker, no buzzer, no synth sting.
//
//   vgp.sound24.enter() / leave()   the ambience for the event (thin alpine wind; wooden skis on hand-packed snow,
//                                   rising with speed; cloth and wind in the air), driven every frame by the jump
//   horn()        two notes on a brass horn: the track is clear (the signal to start)
//   tick(delay)   a soft wooden tick: a beat of the windmill
//   landing(kind) a thump and a long scrape; a gasp from the crowd at a fall
//   crowd(level)  a crowd without loudspeakers: muffled clapping in mittens and a few shouts; level 0 to 1
//   flourish()    a brass flourish (the Olympic record, the gold)
//   band(code)    the band: brass and a drum, the opening phrase of that nation's anthem (or a ceremonial fanfare);
//                 returns its length in seconds
//   chord()       the band's last chord
//   fireworks(s)  distant thumps and crackle, with the echo of a valley, for s seconds
//
// The anthems are short settings of their opening phrases, written as note lists from memory (section 8.2: which
// of them are uncertain is said in CHAMONIX.md's History). All of them are old enough to be free to use.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  // MIDI notes and lengths in beats: [note, beats] (0: a rest)
  const N = (s) => {
    const m = /^([A-G])([#b]?)(\d)$/.exec(s);
    if (!m) return 0;
    return 12 * (+m[3] + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  };
  const tune = (bpm, root, notes) => ({ bpm, root: N(root), notes: notes.map(([n, b]) => [n ? N(n) : 0, b]) });
  const GOD_SAVE = [['G4', 1], ['G4', 1], ['A4', 1], ['F#4', 1.5], ['G4', 0.5], ['A4', 1], ['B4', 1], ['B4', 1], ['C5', 1], ['B4', 1.5], ['A4', 0.5], ['G4', 1], ['A4', 1], ['G4', 1], ['F#4', 1], ['G4', 3]];
  const ANTHEM = {
    // La Marseillaise
    FRA: tune(104, 'G3', [['D4', 0.5], ['D4', 0.75], ['D4', 0.25], ['G4', 1], ['G4', 1], ['A4', 1], ['A4', 1], ['D5', 1.5], ['B4', 0.5], ['G4', 0.75], ['G4', 0.25], ['B4', 0.75], ['G4', 0.25], ['E4', 1], ['C5', 2], ['A4', 0.75], ['F#4', 0.25], ['G4', 2]]),
    // The Star-Spangled Banner (played as the anthem by the services; made official in 1931)
    USA: tune(88, 'C3', [['G4', 0.75], ['E4', 0.25], ['C4', 1], ['E4', 1], ['G4', 1], ['C5', 2], ['E5', 0.75], ['D5', 0.25], ['C5', 1], ['E4', 1], ['F#4', 1], ['G4', 2], ['G4', 0.5], ['G4', 0.5], ['E5', 1.5], ['D5', 0.5], ['C5', 1], ['B4', 2]]),
    // Switzerland, 1924: "Rufst du, mein Vaterland", sung to the tune of "God Save the King"
    SUI: tune(84, 'G3', GOD_SAVE),
    // Norway: "Ja, vi elsker dette landet"
    NOR: tune(92, 'F3', [['C4', 1], ['F4', 1], ['F4', 1], ['G4', 1], ['A4', 1], ['Bb4', 1], ['A4', 1], ['G4', 1], ['F4', 1], ['A4', 1], ['C5', 1], ['D5', 1], ['C5', 2], ['Bb4', 1], ['A4', 1], ['G4', 2], ['F4', 2]]),
    // Sweden: "Du gamla, du fria"
    SWE: tune(80, 'F3', [['C4', 1], ['F4', 1.5], ['F4', 0.5], ['F4', 1], ['A4', 1.5], ['G4', 0.5], ['F4', 1], ['E4', 1], ['D4', 1], ['C4', 2], ['A4', 1], ['C5', 1.5], ['C5', 0.5], ['Bb4', 1], ['A4', 1], ['G4', 1], ['F4', 2]]),
    // Finland: "Maamme" / "Vårt land"
    FIN: tune(84, 'F3', [['C4', 1], ['F4', 1.5], ['G4', 0.5], ['A4', 1], ['F4', 1], ['Bb4', 1.5], ['A4', 0.5], ['G4', 2], ['A4', 1], ['C5', 1.5], ['Bb4', 0.5], ['A4', 1], ['G4', 1], ['F4', 3]]),
    // the Kingdom of Italy: the Marcia Reale
    ITA: tune(112, 'Bb2', [['F4', 0.5], ['F4', 0.5], ['Bb4', 1], ['D5', 1], ['F5', 1.5], ['D5', 0.5], ['Bb4', 1], ['F4', 1], ['G4', 0.5], ['A4', 0.5], ['Bb4', 1], ['C5', 1], ['D5', 2], ['C5', 1], ['Bb4', 1], ['A4', 1], ['Bb4', 2]]),
    // Czechoslovakia: "Kde domov můj"
    CZE: tune(72, 'C3', [['C4', 1], ['D4', 0.5], ['E4', 0.5], ['G4', 1.5], ['E4', 0.5], ['D4', 1], ['C4', 1], ['G4', 1], ['A4', 0.5], ['G4', 0.5], ['F4', 1], ['E4', 1], ['D4', 2], ['C4', 2]]),
    // Poland: "Mazurek Dąbrowskiego" (three beats)
    POL: tune(108, 'G3', [['D4', 0.75], ['G4', 0.25], ['G4', 1], ['A4', 1], ['B4', 1], ['B4', 1], ['A4', 1], ['G4', 1], ['A4', 1], ['F#4', 1], ['G4', 2], ['D4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1], ['G4', 3]]),
  };
  ANTHEM.SVK = ANTHEM.CZE; // Czechoslovakia
  // for any other winner: a ceremonial fanfare
  const FANFARE = tune(96, 'C3', [['G4', 0.5], ['C5', 0.5], ['E5', 0.5], ['G5', 1.5], ['E5', 0.5], ['G5', 2], ['F5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 1.5], ['D5', 0.5], ['E5', 1], ['C5', 3]]);

  vgp.ready((game) => {
    let ctx = null;
    let out = null;
    let noiseBuf = null;
    let amb = null; // { wind, skis, cloth } gains
    let on = false;
    const st = () => game.settings || {};
    const level = () => (st().muted ? 0 : 0.55 * (st().volume ?? 0.7));

    function ensure() {
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return ctx;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch {
        return null;
      }
      out = ctx.createGain();
      out.gain.value = level();
      out.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return ctx;
    }
    vgp.on('settings', () => out && out.gain.setTargetAtTime(level(), ctx.currentTime, 0.1));
    game.events?.on?.('settings', () => out && out.gain.setTargetAtTime(level(), ctx.currentTime, 0.1));

    function noise(loop = true) {
      const s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = loop;
      return s;
    }
    const filt = (type, f, q = 1) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      return b;
    };
    const gain = (v = 0) => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    };
    const hz = (m) => 440 * 2 ** ((m - 69) / 12);

    // ---------- the ambience ----------
    function startAmb() {
      if (amb || !ensure()) return;
      const wind = gain();
      const wn = noise();
      const wf = filt('bandpass', 1900, 0.7);
      const wl = ctx.createOscillator(); // the wind's breath
      wl.frequency.value = 0.13;
      const wlg = gain(500);
      wl.connect(wlg).connect(wf.frequency);
      wn.connect(wf).connect(wind).connect(out);
      const skis = gain();
      const sn = noise();
      const sf = filt('bandpass', 700, 1.4);
      const chatter = gain(0);
      const ch = ctx.createOscillator(); // a dry chatter: the noise chopped
      ch.type = 'square';
      ch.frequency.value = 22;
      const chg = gain(0.5);
      ch.connect(chg).connect(chatter.gain);
      sn.connect(sf).connect(chatter).connect(skis).connect(out);
      const cloth = gain();
      const cn = noise();
      const cf = filt('lowpass', 420, 0.6);
      const fl = ctx.createOscillator();
      fl.frequency.value = 9;
      const flg = gain(0.5);
      fl.connect(flg).connect(cloth.gain);
      cn.connect(cf).connect(cloth).connect(out);
      for (const s of [wn, sn, cn, wl, ch, fl]) s.start();
      amb = { wind, skis, cloth, sf, ch, stop: [wn, sn, cn, wl, ch, fl] };
    }
    function stopAmb() {
      if (!amb) return;
      for (const s of amb.stop) {
        try {
          s.stop();
        } catch {
          /* already */
        }
      }
      for (const g of [amb.wind, amb.skis, amb.cloth]) g.disconnect();
      amb = null;
    }
    vgp.beforeRender(() => {
      if (!on || !amb) return;
      const j = game.jumper;
      const ph = game.game.phase;
      const now = ctx.currentTime;
      const kmh = (j.speed || 0) * 3.6 / (game.hill.scale || 3);
      const top = ph === 'gate' || ph === 'inrun';
      const air = ph === 'flight' && !j.onGround;
      const paused = game.game.paused;
      amb.wind.gain.setTargetAtTime(paused ? 0.01 : (air ? 0.16 : top ? 0.11 : 0.06) + Math.min(0.1, kmh / 900), now, 0.3);
      const onSnow = !air && (ph === 'inrun' || ph === 'outrun') && kmh > 3;
      amb.skis.gain.setTargetAtTime(paused || !onSnow ? 0 : Math.min(0.5, 0.06 + kmh / 160), now, 0.08);
      amb.ch.frequency.setTargetAtTime(14 + kmh * 0.5, now, 0.2);
      amb.sf.frequency.setTargetAtTime(500 + kmh * 9, now, 0.2);
      amb.cloth.gain.setTargetAtTime(paused || !air ? 0 : 0.05 + Math.min(0.12, kmh / 700), now, 0.15);
    });

    // ---------- single sounds ----------
    function brass(m, t0, len, vol = 0.22, bright = 2200) {
      const f = filt('lowpass', bright, 0.8);
      const g = gain(0);
      f.connect(g).connect(out);
      for (const [type, det, k] of [['sawtooth', 0, 1], ['square', 4, 0.35]]) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = hz(m);
        o.detune.value = det;
        const og = gain(k);
        o.connect(og).connect(f);
        o.start(t0);
        o.stop(t0 + len + 0.1);
      }
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.04);
      g.gain.setValueAtTime(vol * 0.85, t0 + len * 0.75);
      g.gain.linearRampToValueAtTime(0, t0 + len);
    }
    function drum(t0, big = false) {
      const n = noise(false);
      const f = filt(big ? 'lowpass' : 'bandpass', big ? 300 : 1800, 0.8);
      const g = gain(0);
      n.connect(f).connect(g).connect(out);
      g.gain.setValueAtTime(big ? 0.5 : 0.22, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + (big ? 0.35 : 0.16));
      n.start(t0, Math.random());
      n.stop(t0 + 0.4);
      if (big) {
        const o = ctx.createOscillator();
        const og = gain(0);
        o.frequency.setValueAtTime(90, t0);
        o.frequency.exponentialRampToValueAtTime(45, t0 + 0.3);
        og.gain.setValueAtTime(0.6, t0);
        og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.4);
        o.connect(og).connect(out);
        o.start(t0);
        o.stop(t0 + 0.45);
      }
    }
    function burst(t0, len, f0, vol, type = 'bandpass', q = 1) {
      const n = noise(false);
      const f = filt(type, f0, q);
      const g = gain(0);
      n.connect(f).connect(g).connect(out);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + len);
      n.start(t0, Math.random());
      n.stop(t0 + len + 0.05);
      return { f, g };
    }

    const api = {
      enter() {
        on = true;
        if (ensure()) startAmb();
      },
      leave() {
        on = false;
        stopAmb();
      },
      horn() {
        if (!ensure()) return;
        const t = ctx.currentTime + 0.05;
        brass(N('G4'), t, 0.55, 0.2, 1500);
        brass(N('C5'), t + 0.6, 0.9, 0.22, 1500);
      },
      tick(delay = 0) {
        if (!ensure()) return;
        const t = ctx.currentTime + Math.max(0, delay);
        const o = ctx.createOscillator();
        const g = gain(0);
        o.type = 'sine';
        o.frequency.setValueAtTime(1250, t);
        o.frequency.exponentialRampToValueAtTime(900, t + 0.05);
        g.gain.setValueAtTime(0.18, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 0.1);
        burst(t, 0.03, 2600, 0.08);
      },
      landing(kind) {
        if (!ensure()) return;
        const t = ctx.currentTime + 0.01;
        const o = ctx.createOscillator();
        const g = gain(0);
        o.frequency.setValueAtTime(85, t);
        o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
        g.gain.setValueAtTime(kind === 'fall' ? 0.7 : 0.5, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 0.35);
        const s = burst(t + 0.03, kind === 'fall' ? 2.2 : 1.5, 900, 0.22);
        s.f.frequency.setValueAtTime(1200, t);
        s.f.frequency.exponentialRampToValueAtTime(400, t + 1.5);
        if (kind === 'fall') api.gasp();
      },
      crowd(k = 0.5) {
        if (!ensure()) return;
        const t0 = ctx.currentTime + 0.05;
        const len = 2 + 2.5 * k;
        // clapping in mittens: many soft, low claps
        const n = Math.round(40 + 120 * k);
        for (let i = 0; i < n; i++) {
          const at = t0 + Math.random() * len * (0.3 + 0.7 * Math.random());
          burst(at, 0.05, 700 + Math.random() * 500, 0.05 + 0.05 * k, 'bandpass', 1.2);
        }
        // a few shouts: a voice-like sound gliding up
        for (let i = 0; i < Math.round(1 + 4 * k); i++) {
          const at = t0 + Math.random() * 1.2;
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          const f0 = 160 + Math.random() * 140;
          o.frequency.setValueAtTime(f0, at);
          o.frequency.linearRampToValueAtTime(f0 * 1.35, at + 0.3);
          o.frequency.linearRampToValueAtTime(f0 * 1.15, at + 0.7);
          const f = filt('bandpass', 750 + Math.random() * 400, 3);
          const g = gain(0);
          g.gain.setValueAtTime(0, at);
          g.gain.linearRampToValueAtTime(0.05 + 0.04 * k, at + 0.08);
          g.gain.linearRampToValueAtTime(0, at + 0.75);
          o.connect(f).connect(g).connect(out);
          o.start(at);
          o.stop(at + 0.8);
        }
      },
      gasp() {
        if (!ensure()) return;
        const t = ctx.currentTime + 0.1;
        const s = burst(t, 1.1, 1500, 0.12, 'bandpass', 0.8);
        s.g.gain.setValueAtTime(0.001, t);
        s.g.gain.linearRampToValueAtTime(0.14, t + 0.25);
        s.g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
      },
      flourish() {
        if (!ensure()) return;
        const t = ctx.currentTime + 0.05;
        [['C4', 0, 0.18], ['E4', 0.18, 0.18], ['G4', 0.36, 0.18], ['C5', 0.54, 0.4], ['G4', 0.98, 0.18], ['C5', 1.16, 1.1]].forEach(([n, at, len]) => {
          brass(N(n), t + at, len, 0.2);
          brass(N(n) - 12, t + at, len, 0.1, 1200);
        });
        drum(t + 1.16, true);
      },
      /** The band: the opening phrase of the anthem of `code`, or the fanfare. Returns its length in seconds. */
      band(code) {
        const a = ANTHEM[code] || FANFARE;
        if (!ensure()) return a.notes.reduce((s, [, b]) => s + b, 0) * (60 / a.bpm);
        const beat = 60 / a.bpm;
        let t = ctx.currentTime + 0.1;
        const start = t;
        let beatNo = 0;
        for (const [m, b] of a.notes) {
          if (m) {
            brass(m, t, b * beat * 0.95, 0.16); // the cornets
            brass(m - 12, t, b * beat * 0.95, 0.07, 1400); // the horns, an octave under
          }
          t += b * beat;
        }
        const len = t - start;
        // the tuba on the root and fifth, the drum on every beat
        for (let k = 0; k * beat < len - 0.01; k++) {
          const at = start + k * beat;
          brass(a.root + (k % 2 ? 7 : 0), at, beat * 0.8, 0.09, 700);
          drum(at, k % 4 === 0);
          beatNo++;
        }
        return len + 0.3;
      },
      chord() {
        if (!ensure()) return;
        const t = ctx.currentTime + 0.05;
        for (const n of ['C3', 'G3', 'C4', 'E4', 'G4', 'C5']) brass(N(n), t, 2.6, 0.08, 1600);
        drum(t, true);
      },
      fireworks(seconds = 10) {
        if (!ensure()) return;
        // the valley's echo
        const echo = ctx.createDelay(1.5);
        echo.delayTime.value = 0.62;
        const fb = gain(0.38);
        const wet = gain(0.6);
        echo.connect(fb).connect(echo);
        echo.connect(wet).connect(out);
        const t0 = ctx.currentTime + 0.1;
        for (let at = 0; at < seconds; at += 0.5 + Math.random() * 0.9) {
          const t = t0 + at;
          const o = ctx.createOscillator();
          const g = gain(0);
          o.frequency.setValueAtTime(60, t);
          o.frequency.exponentialRampToValueAtTime(30, t + 0.4);
          g.gain.setValueAtTime(0.35, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
          o.connect(g);
          g.connect(out);
          g.connect(echo);
          o.start(t);
          o.stop(t + 0.65);
          for (let i = 0; i < 14; i++) {
            const c = burst(t + 0.25 + Math.random() * 0.9, 0.03, 3000 + Math.random() * 2500, 0.03);
            c.g.connect(echo);
          }
        }
        setTimeout(() => {
          echo.disconnect();
          wet.disconnect();
        }, (seconds + 4) * 1000);
      },
    };
    vgp.sound24 = api;
  });
})();
