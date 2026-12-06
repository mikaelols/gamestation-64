// The producer of the Olympic broadcast: where the camera stands, when it cuts, and what is written on the picture.
//
// Two programmes are produced here:
//
//   the opening   when an event begins: four shots of the arena (the whole hill from far off, the in-run from below,
//                 the crowd and the flame, the view from the top of the in-run) with the Games' title, the hill, the
//                 event and the nation the player jumps for. Space or a tap goes to the next shot, Esc skips it all.
//   the ceremony  olympic-venue.js runs the medal ceremony and asks for its shots here: the podium wide, a close-up of
//                 each medallist, the presenter followed as he walks in, the two of them side by side for the speech,
//                 the flags from below and a crane shot to end on.
//
//   vgp.director.cut(shot)      go to a shot at once (through a short dip to black)
//                               shot = { from: [x, y, z], to?, look: [x, y, z] or a function, lookTo?, fov?, fovTo?, seconds?,
//                                        ground?: (x, z) => height there, clear?: metres kept above it (0.6) }
//   vgp.director.release()      give the camera back to the game
//   vgp.director.dress(layer)   add the cinema bars and the dip to black to a layer of captions
//   vgp.director.sting()        a few drum beats and a rising chord
//   vgp.director.intro(o)       the opening; resolves when it is over. o = { city, era, hill, event, nation }
//
// The camera is set just before each picture is drawn (vgp.beforeRender), after everything else has had its say.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const { el } = vgp;

  const TEXT = {
    games: { en: 'Olympic Winter Games', nb: 'Olympiske vinterleker' },
    crowd: {
      1952: { en: 'More than 100,000 spectators', nb: 'Over 100 000 tilskuere' },
      1994: { en: '35,000 spectators', nb: '35 000 tilskuere' },
    },
    flame: { en: 'The Olympic flame is burning', nb: 'Den olympiske ilden brenner' },
    youFor: { en: (n) => `You jump for ${n}`, nb: (n) => `Du hopper for ${n}` },
    skip: { en: 'Skip', nb: 'Hopp over' },
  };

  vgp.ready((game) => {
    const { camera, hill } = game;
    const target = new camera.position.constructor();
    const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

    let shot = null;
    let fovBefore = null;
    let fadeEl = null;

    vgp.beforeRender((dt) => {
      if (!shot) return;
      shot.t += dt;
      // the dip to black after a cut, counted in the same frames as the camera
      if (fadeEl) fadeEl.style.opacity = String(Math.max(0, 1 - shot.t / 0.45));
      const u = Math.min(1, shot.t / shot.seconds);
      const k = 0.5 * u + 0.5 * u * u * (3 - 2 * u); // a move that starts and ends softly, but never quite stands still
      let pos = mix(shot.from, shot.to || shot.from, k);
      if (shot.place) pos = shot.place(pos);
      const look = typeof shot.look === 'function' ? shot.look() : mix(shot.look, shot.lookTo || shot.look, k);
      let fov = (shot.fov || 40) + ((shot.fovTo ?? shot.fov ?? 40) - (shot.fov || 40)) * k;
      const canvas = game.renderer.domElement;
      const aspect = (canvas.clientWidth || 1) / (canvas.clientHeight || 1);
      if (aspect < 1) {
        // a phone held upright sees a narrow slice: step back and open up
        pos = mix(look, pos, 1.35);
        fov += 12;
      }
      // never under the snow: the shots are written against the hill's centre line, and the ground beside it (the
      // hillside, the mound under a tower, a bent piste) can stand higher than that
      const ground = shot.ground ? shot.ground(pos[0], pos[2]) : vgp.alpine?.active ? null : game.world?.heightAt?.(pos[0], pos[2]);
      if (Number.isFinite(ground) && pos[1] < ground + (shot.clear ?? 0.6)) pos = [pos[0], ground + (shot.clear ?? 0.6), pos[2]];
      camera.position.set(pos[0], pos[1], pos[2]);
      camera.up.set(0, 1, 0);
      camera.lookAt(target.set(look[0], look[1], look[2]));
      camera.fov = fov;
      camera.aspect = aspect;
      camera.clearViewOffset?.();
      camera.updateProjectionMatrix();
    });

    function cut(next) {
      if (fovBefore == null) fovBefore = camera.fov;
      shot = { seconds: 6, ...next, t: 0 };
      if (fadeEl) fadeEl.style.opacity = '1';
    }
    function release() {
      shot = null;
      if (fovBefore != null) {
        camera.fov = fovBefore;
        camera.updateProjectionMatrix();
      }
      fovBefore = null;
      fadeEl = null;
    }
    function dress(layer) {
      fadeEl = el('div', 'vgp-cine-fade');
      layer.prepend(el('div', 'vgp-cine-bar top'), el('div', 'vgp-cine-bar bottom'), fadeEl);
      layer.classList.add('vgp-cine');
    }

    // ---------- sound ----------
    function sting() {
      const st = game.settings || {};
      const AC = window.AudioContext || window.webkitAudioContext;
      if (st.muted || !AC) return null;
      let ctx;
      try {
        ctx = new AC();
      } catch {
        return null;
      }
      const out = ctx.createGain();
      out.gain.value = 0.2 * (st.volume ?? 0.7);
      out.connect(ctx.destination);
      const t0 = ctx.currentTime + 0.05;
      // three beats on a big drum ...
      for (const when of [0, 0.5, 1]) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.frequency.setValueAtTime(95, t0 + when);
        osc.frequency.exponentialRampToValueAtTime(42, t0 + when + 0.35);
        env.gain.setValueAtTime(1.4, t0 + when);
        env.gain.exponentialRampToValueAtTime(0.001, t0 + when + 0.5);
        osc.connect(env).connect(out);
        osc.start(t0 + when);
        osc.stop(t0 + when + 0.55);
      }
      // ... and a chord that opens up
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(500, t0 + 1.4);
      filter.frequency.linearRampToValueAtTime(2200, t0 + 3.6);
      filter.connect(out);
      for (const note of [48, 55, 60, 64, 67]) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 440 * 2 ** ((note - 69) / 12);
        env.gain.setValueAtTime(0, t0 + 1.4);
        env.gain.linearRampToValueAtTime(0.32, t0 + 2.6);
        env.gain.setValueAtTime(0.32, t0 + 4.4);
        env.gain.linearRampToValueAtTime(0, t0 + 6.2);
        osc.connect(env).connect(filter);
        osc.start(t0 + 1.4);
        osc.stop(t0 + 6.3);
      }
      setTimeout(() => ctx.close().catch(() => {}), 7500);
      return ctx;
    }

    // ---------- the opening ----------
    async function intro(o) {
      const ui = vgp.ui();
      if (!ui) return;
      const cfg = game.config.hill;
      const X = (d) => hill.xAtHillDistance(d);
      const G = (d) => hill.groundY(X(d));
      const v = game.jumper.pos.clone();
      const inrun = (s) => {
        hill.inrunPoint(s, v);
        return [v.x, v.y, 0];
      };

      // the layer: bars, a title in the middle, a line at the bottom, a way out
      const kicker = el('small');
      const big = el('b');
      const sub = el('span');
      const emblem = document.createElement('canvas');
      emblem.width = 300;
      emblem.height = 140;
      vgp.venue?.paintRings?.(emblem.getContext('2d'), 150, 56, 26);
      const title = el('div', 'vgp-cine-title', [emblem, kicker, big, sub]);
      const lineFlag = el('span', 'fl');
      const lineText = el('span');
      const line = el('div', 'vgp-cine-line mb-plate mb-hidden', [lineFlag, lineText]);
      const button = el('button', 'mb-btn ghost vgp-cer-skip', [el('span', '', vgp.t(TEXT.skip)), el('kbd', 'kb-only', 'Esc')], { type: 'button' });
      const layer = el('div', 'vgp-cer-ui', [title, line, button]);
      dress(layer);
      ui.classList.add('vgp-ceremony');
      ui.append(layer);
      const unlock = vgp.lockInput();

      let over = false;
      let next = null;
      const offKey = vgp.onKey((ev) => {
        if (ev.type === 'keydown' && !ev.repeat) {
          if (ev.code === 'Escape') over = true;
          if (['Space', 'Enter', 'NumpadEnter', 'Escape'].includes(ev.code)) next?.();
        }
        return true;
      });
      button.addEventListener('click', (ev) => {
        ev.stopPropagation();
        over = true;
        next?.();
      });
      layer.addEventListener('pointerdown', (ev) => ev.target === layer && next?.());
      layer.style.pointerEvents = 'auto';
      const wait = (seconds) =>
        over
          ? Promise.resolve()
          : new Promise((resolve) => {
              const timer = setTimeout(done, seconds * 1000);
              function done() {
                clearTimeout(timer);
                next = null;
                resolve();
              }
              next = done;
            });
      const say = (text, flag) => {
        line.classList.toggle('mb-hidden', !text);
        lineText.textContent = text || '';
        lineFlag.replaceChildren(...(flag ? [flag] : []));
      };
      const show = (k, b, s) => {
        title.classList.toggle('mb-hidden', !b);
        kicker.textContent = k || '';
        big.textContent = b || '';
        sub.textContent = s || '';
      };

      const audio = sting();
      const xEnd = X(cfg.end);
      const yEnd = hill.groundY(xEnd);
      const top = inrun(hill.gateS);
      const flame = vgp.venue?.flameTop;
      const site = vgp.venue?.site ?? X(cfg.U);

      // 1. the whole arena, from far off and high up, closing in
      show(vgp.t(TEXT.games), `${o.city} ${o.era}`, o.hill);
      cut({ from: [xEnd + 130, yEnd + 150, 110], to: [xEnd + 30, yEnd + 85, 45], look: [X(cfg.K * 0.6), G(cfg.K * 0.6) + 10, 0], fov: 50, fovTo: 44, seconds: 6.5 });
      await wait(6);

      // 2. the in-run, from the snow below it
      if (!over) {
        show('', '', '');
        say(`${o.hill} · K-${Math.round(hill.marks.K)}`);
        const mid = inrun(hill.gateS * 0.55);
        // from the snow beside the take-off, a few metres up, wherever that snow lies on this hill
        const lip = inrun(0);
        const at = (dx, z, up) => [lip[0] + dx, (game.world?.heightAt?.(lip[0] + dx, z) ?? G(0)) + up, z];
        cut({ from: at(38, 40, 8), to: at(20, 28, 5), look: mid, lookTo: [top[0], top[1] - 6, 0], fov: 52, seconds: 5 });
        await wait(4.4);
      }

      // 3. the crowd and the flame, from the floor of the arena
      if (!over && flame) {
        say(vgp.t(TEXT.crowd[o.era] || TEXT.flame));
        const y = hill.groundY(site);
        const side = flame.z > 0 ? -1 : 1;
        cut({ from: [site - 30, y + 16, side * 6], to: [site + 35, y + 20, 0], look: [site + 90, y + 14, -side * 70], lookTo: [flame.x, flame.y - 8, flame.z], fov: 56, fovTo: 46, seconds: 5.5 });
        await wait(4.8);
      }

      // 4. the top of the in-run: the track falls away, the arena lies below
      if (!over) {
        say(`${o.event} · ${vgp.t(TEXT.youFor)(vgp.nations.name(o.nation, o.era))}`, vgp.nations.flag(o.nation, o.era, 64));
        const edge = inrun(0);
        cut({ from: [top[0] + 3, top[1] + 17, 10], to: [top[0] + 9, top[1] + 6, 2.5], look: [edge[0], edge[1] - 4, 0], lookTo: [X(cfg.K * 0.4), G(cfg.K * 0.4), 0], fov: 58, fovTo: 50, seconds: 5 });
        await wait(4.6);
      }

      offKey();
      unlock();
      layer.remove();
      ui.classList.remove('vgp-ceremony');
      window.setTimeout(() => audio?.close?.().catch(() => {}), 300);
      release();
    }

    vgp.director = { cut, release, dress, sting, intro, get busy() { return !!shot; } };
  });
})();
