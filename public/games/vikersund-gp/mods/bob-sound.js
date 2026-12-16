// Vikersund GP mods: the sound of the bobsleigh of Chamonix 1924, made in Web Audio, no files. See
// vikersund-gp/BOBSLEIGH.md, section 7.3.
//
//   vgp.bobSound.run(on)        the run's beds on or off: the runners' hiss and roar, the frame's clatter, the wind
//   vgp.bobSound.update(o)      every frame: { v (m/s), load (g), scrub (0..1), sheen (0..1 on the groove's ice),
//                               rattle (0..1), brake (0..1), crowd (0..1, people near) }
//   vgp.bobSound.hop(rating)    the pilot's "Hop!" and the crew's answer
//   vgp.bobSound.bell()         a hand bell, passing
//   vgp.bobSound.horn()         the horn, two notes: the track is clear
//   vgp.bobSound.scrape(k)      a runner or the frame on the wall; the crowd gasps
//   vgp.bobSound.crash()        a thump and splintering wood, then the wind; a cry from the crowd
//   vgp.bobSound.shout()        the crowd's shout as the sled passes
//   vgp.bobSound.crack(k)       off the track: the sled coming down, the wood cracking
//   vgp.bobSound.thud(k)        a man thrown off landing in the snow
//   vgp.bobSound.stride(q)      a hobnailed boot in the snow at the push
//   vgp.bobSound.flourish()     the brass flourish of olympic-sound24.js
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  vgp.ready((game) => {
    let ac = null, out = null, noiseBuf = null, beds = null;
    const level = () => (game.settings?.muted ? 0 : 0.7 * (game.settings?.volume ?? 0.7));
    function audio() {
      if (ac) {
        if (ac.state === 'suspended') ac.resume?.();
        out.gain.value = level();
        return ac;
      }
      if (!level()) return null;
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
    const gainNode = (v) => {
      const g = ac.createGain();
      g.gain.value = v;
      return g;
    };
    /** a looping noise through a filter: { src, f, g } */
    function bed(type, freq, q) {
      const s = ac.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = true;
      const f = ac.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = gainNode(0);
      s.connect(f).connect(g).connect(out);
      s.start(0, Math.random() * 1.5);
      return { s, f, g };
    }
    function burst(dur, freq, q, gain, type = 'bandpass', delay = 0) {
      if (!audio()) return;
      const s = ac.createBufferSource();
      s.buffer = noiseBuf;
      const f = ac.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ac.createGain();
      const now = ac.currentTime + delay;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(gain, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      s.connect(f).connect(g).connect(out);
      s.start(now, Math.random());
      s.stop(now + dur + 0.05);
    }
    function tone(freq, dur, gain, type = 'sine', delay = 0, glide = 0) {
      if (!audio()) return;
      const o = ac.createOscillator();
      o.type = type;
      const now = ac.currentTime + delay;
      o.frequency.setValueAtTime(freq, now);
      if (glide) o.frequency.exponentialRampToValueAtTime(freq * glide, now + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(gain, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g).connect(out);
      o.start(now);
      o.stop(now + dur + 0.05);
    }
    /** a man's voice, roughly: a buzz through two formants */
    function voice(f0, dur, gain, delay = 0, formants = [700, 1150]) {
      if (!audio()) return;
      const now = ac.currentTime + delay;
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0 * 1.15, now);
      o.frequency.exponentialRampToValueAtTime(f0, now + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(gain, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      for (const fr of formants) {
        const f = ac.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = fr;
        f.Q.value = 6;
        o.connect(f).connect(g);
      }
      g.connect(out);
      o.start(now);
      o.stop(now + dur + 0.05);
    }

    const api = {
      run(on) {
        if (on) {
          if (!audio() || beds) return;
          beds = {
            hiss: bed('highpass', 2500, 0.6), // iron on packed snow
            roar: bed('lowpass', 300, 0.8), // the roar as it gathers speed, lower and fuller on a bank
            clatter: bed('bandpass', 900, 3), // the frame's wooden clatter
            wind: bed('bandpass', 500, 0.4), // the wind in the ears
            rake: bed('bandpass', 1500, 1.2), // the rake tearing the snow
            crowd: bed('bandpass', 650, 0.6),
          };
        } else if (beds) {
          const b = beds;
          beds = null;
          const now = ac.currentTime;
          for (const k of Object.keys(b)) {
            b[k].g.gain.setTargetAtTime(0, now, 0.15);
            setTimeout(() => b[k].s.stop(), 800);
          }
        }
      },
      update(o) {
        if (!beds || !ac) return;
        const now = ac.currentTime;
        const v = Math.max(0, o.v || 0), k = Math.min(1, v / 25);
        const tc = 0.06;
        const set = (b, g, f) => {
          b.g.gain.setTargetAtTime(g, now, tc);
          if (f != null) b.f.frequency.setTargetAtTime(f, now, tc);
        };
        const load = Math.max(0, (o.load || 1) - 1);
        set(beds.hiss, 0.05 * k + 0.12 * (o.scrub || 0), 2200 + 1600 * k + 900 * (o.sheen || 0));
        set(beds.roar, 0.32 * k * k * (1 + 0.6 * load), 160 + 260 * k - 70 * Math.min(1, load));
        set(beds.clatter, 0.08 * (o.rattle || 0) * Math.min(1, v / 8), 700 + 500 * Math.random());
        set(beds.wind, 0.12 * k * k, 380 + 500 * k);
        set(beds.rake, 0.3 * (o.brake || 0) * Math.min(1, v / 5), 1200 + 600 * Math.random());
        set(beds.crowd, 0.06 * (o.crowd || 0));
      },
      hop(rating) {
        voice(150, 0.22, 0.25);
        if (rating !== 'miss') for (let i = 0; i < 4; i++) voice(120 + i * 9, 0.18, 0.08, 0.12 + i * 0.015, [600, 1000]);
        burst(0.12, 300, 1, 0.2, 'lowpass', 0.05); // the bodies thrown forward on the frame
      },
      bell() {
        for (let r = 0; r < 4; r++) for (const [f, a] of [[1320, 0.08], [3300, 0.03]]) tone(f, 0.5, a, 'sine', r * 0.16);
      },
      horn() {
        tone(220, 0.6, 0.18, 'sawtooth');
        tone(294, 0.9, 0.18, 'sawtooth', 0.7);
      },
      scrape(k = 0.5) {
        burst(0.35 + k * 0.3, 1800, 1.5, 0.25 + k * 0.35);
        burst(0.2, 200, 1, 0.3 * k, 'lowpass');
        api.gasp();
      },
      gasp() {
        burst(0.8, 900, 0.8, 0.12);
      },
      shout() {
        for (let i = 0; i < 5; i++) voice(160 + Math.random() * 80, 0.5, 0.04, Math.random() * 0.3, [800, 1300]);
        burst(1.0, 700, 0.6, 0.1);
      },
      crash() {
        burst(0.6, 120, 0.8, 0.9, 'lowpass');
        for (let i = 0; i < 6; i++) burst(0.12, 1800 + Math.random() * 2500, 2, 0.4, 'bandpass', 0.05 + Math.random() * 0.4);
        api.run(false);
        burst(1.6, 900, 0.8, 0.18, 'bandpass', 0.3);
        // the wind afterwards
        setTimeout(() => {
          if (!audio()) return;
          burst(3, 450, 0.5, 0.08);
        }, 900);
      },
      /** the sled coming down hard: a thump in the snow and the frame's wood cracking (k 0..1) */
      crack(k = 1) {
        burst(0.35, 90, 0.8, 0.5 + 0.4 * k, 'lowpass');
        for (let i = 0; i < 2 + Math.round(3 * k); i++) burst(0.06 + 0.04 * Math.random(), 2200 + Math.random() * 2600, 3, 0.25 + 0.3 * k, 'bandpass', 0.02 + Math.random() * 0.12);
      },
      /** a man landing in deep snow */
      thud(k = 0.5) {
        burst(0.25, 140, 0.7, 0.15 + 0.25 * k, 'lowpass');
      },
      stride(q = 1) {
        burst(0.09, 500 + 400 * q, 1.2, 0.25);
      },
      flourish() {
        vgp.sound24?.flourish?.();
      },
      get ctx() {
        return ac;
      },
    };
    vgp.bobSound = api;
  });
})();
