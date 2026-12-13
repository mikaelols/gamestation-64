// Chamonix 1924 on film: the picture in black and white with grain, scratches, dust, flicker, dark corners and a
// weave of the gate, and the silent film's intertitle cards. See vikersund-gp/CHAMONIX.md, sections 7.1 and 7.2.
//
//   vgp.film.enter()       the look for the event: the opening, the jump, the replay, the ceremony and the finale
//   vgp.film.leave()       the picture in colour again
//   vgp.film.on            whether the look is showing (off with the switch in the pause menu, kept in the browser)
//   vgp.film.card(o)       an intertitle card: o = { lines: [first, ...rest], hold?: s, corner?: true }; resolves with
//                          'next' (Space, Enter or a tap; or when the reading time is up, if `hold` is given) or 'skip'
//                          (Esc). Up to four lines; the first is in the display face, and may be French
//   vgp.film.ornament()    a small Art Deco ornament for a corner of the picture (the establishing shot)
//
// One layer over the game's canvas and under the HUD and the boards (which are not filtered): grain that jumps every
// frame, two or three thin scratches that wander and come and go, dust, dark corners and the rounded corners of a
// projected film; the canvas itself gets the filter (grey, contrast, a flicker of about 4 % at some 18 a second) and
// a weave of a pixel or two. With reduced motion the flicker, the weave and the moving scratches are off: the grain
// stands still and the picture stays black and white. The 1952 sepia look of alpine.js is a different thing and
// is left as it is.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const { el } = vgp;
  const KEY = 'cham24.v1';

  const TEXT = {
    on: { en: 'Old film look: on', nb: 'Gammel film: på' },
    off: { en: 'Old film look: off', nb: 'Gammel film: av' },
    next: { en: 'Continue', nb: 'Fortsett' },
    skip: { en: 'Skip', nb: 'Hopp over' },
  };

  vgp.ready((game) => {
    const canvas = game.renderer?.domElement;
    const reduced = matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let active = false;
    let node = null;
    let t = 0;
    const wanted = () => vgp.store.get(KEY, {}).film !== false;

    function grainTile() {
      const g = document.createElement('canvas');
      g.width = g.height = 160;
      const c = g.getContext('2d');
      const img = c.createImageData(160, 160);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() < 0.5 ? 0 : 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = Math.random() * 70;
      }
      c.putImageData(img, 0, 0);
      return g.toDataURL();
    }
    const scratches = [];
    const specks = [];
    function make() {
      if (node || !canvas?.parentNode) return;
      const grain = el('i', 'grain');
      grain.style.backgroundImage = `url(${grainTile()})`;
      const kids = [grain, el('i', 'vig')];
      for (let i = 0; i < 3; i++) {
        const s = el('i', 'scr');
        scratches.push({ el: s, x: Math.random(), v: 0, life: 0 });
        kids.push(s);
      }
      for (let i = 0; i < 5; i++) {
        const d = el('i', 'dust');
        specks.push({ el: d, life: 0 });
        kids.push(d);
      }
      kids.push(el('i', 'frame'));
      node = el('div', 'vgp-film24', kids, { 'aria-hidden': 'true' });
      canvas.parentNode.insertBefore(node, canvas.nextSibling);
    }

    function apply() {
      const show = active && wanted();
      document.documentElement.classList.toggle('vgp-film24-on', show);
      if (!show) {
        if (node) node.style.display = 'none';
        if (canvas) {
          canvas.style.filter = '';
          canvas.style.transform = '';
        }
        return;
      }
      make();
      if (node) node.style.display = '';
    }

    vgp.beforeRender((dt) => {
      if (!active || !wanted() || !node) return;
      t += dt;
      // the flicker: about 18 a second, ±4 %
      const flick = reduced ? 0 : (Math.floor(t * 18) % 2 ? 1 : -1) * 0.02 + (Math.random() - 0.5) * 0.04;
      if (canvas) {
        canvas.style.filter = `grayscale(1) contrast(1.25) brightness(${(1.04 + flick).toFixed(3)})`;
        // the gate weave: a pixel or two, now and then
        if (!reduced) canvas.style.transform = Math.random() < 0.06 ? `translate(${(Math.random() - 0.5) * 3}px, ${(Math.random() - 0.5) * 3}px)` : canvas.style.transform;
      }
      node.firstChild.style.backgroundPosition = reduced ? '0 0' : `${(Math.random() * 160) | 0}px ${(Math.random() * 160) | 0}px`;
      // the scratches wander, come and go
      for (const s of scratches) {
        if (s.life <= 0) {
          if (Math.random() < (reduced ? 0 : dt * 0.6)) {
            s.life = 0.4 + Math.random() * 2.2;
            s.x = Math.random();
            s.v = (Math.random() - 0.5) * 0.04;
            s.el.style.opacity = String(0.25 + Math.random() * 0.4);
            s.el.style.height = `${55 + Math.random() * 45}%`;
            s.el.style.top = `${Math.random() * 20 - 5}%`;
          } else {
            s.el.style.opacity = reduced && s === scratches[0] ? '0.25' : '0';
            if (reduced) s.el.style.left = '23%';
            continue;
          }
        }
        s.life -= dt;
        s.x = Math.min(0.98, Math.max(0.02, s.x + s.v * dt + (Math.random() - 0.5) * 0.002));
        s.el.style.left = `${(s.x * 100).toFixed(2)}%`;
        if (s.life <= 0) s.el.style.opacity = '0';
      }
      // dust: a speck for a frame or three
      for (const d of specks) {
        if (d.life > 0) {
          d.life -= dt;
          if (d.life <= 0) d.el.style.opacity = '0';
        } else if (!reduced && Math.random() < dt * 1.5) {
          d.life = 0.04 + Math.random() * 0.06;
          const r = 2 + Math.random() * 5;
          Object.assign(d.el.style, { left: `${Math.random() * 100}%`, top: `${Math.random() * 100}%`, width: `${r}px`, height: `${r * (0.5 + Math.random())}px`, opacity: String(0.4 + Math.random() * 0.5), background: Math.random() < 0.7 ? '#000' : '#fff' });
        }
      }
    });

    // ---------- the switch in the pause menu ----------
    vgp.beforeRender(() => {
      if (!active) return;
      const sheet = document.querySelector('.mb-pause .mb-sheet');
      if (!sheet || sheet.querySelector('.vgp-film24-btn')) return;
      const btn = el('button', 'mb-btn wide sec vgp-film24-btn', el('span', ''), { type: 'button' });
      const label = () => (btn.firstChild.textContent = vgp.t(wanted() ? TEXT.on : TEXT.off));
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const all = vgp.store.get(KEY, {});
        all.film = all.film === false;
        vgp.store.set(KEY, all);
        label();
        apply();
      });
      label();
      const menuBtn = sheet.querySelector('[data-k="toMenu"]')?.closest('button');
      if (menuBtn) sheet.insertBefore(btn, menuBtn);
      else sheet.append(btn);
    });

    // ---------- intertitle cards ----------
    let cardNow = null;
    function card({ lines = [], hold = 0, className = '' }) {
      cardNow?.done('next');
      const ui = vgp.ui();
      if (!ui) return Promise.resolve('next');
      const body = el('div', 'body', lines.filter((x) => x != null && x !== '').slice(0, 4).map((line, i) => (typeof line === 'string' ? el(i ? 'p' : 'h2', '', line) : line)));
      const foot = el('div', 'foot', [el('span', 'go', [el('kbd', 'kb-only', 'SPACE'), el('span', '', vgp.t(TEXT.next))]), el('button', 'skip', [el('span', '', vgp.t(TEXT.skip)), el('kbd', 'kb-only', 'Esc')], { type: 'button' })]);
      const box = el('div', `vgp-card24 ${className}`, [el('i', 'fan top'), el('i', 'fan bottom'), el('i', 'grain'), body, foot], { role: 'dialog', 'aria-live': 'polite' });
      const layer = el('div', 'vgp-card24-layer', box);
      ui.append(layer);
      const release = vgp.lockInput();
      return new Promise((resolve) => {
        let timer = 0;
        const self = {
          done(how) {
            if (cardNow !== self) return;
            cardNow = null;
            clearTimeout(timer);
            offKey();
            release();
            layer.classList.add('out');
            setTimeout(() => layer.remove(), 220);
            resolve(how);
          },
        };
        cardNow = self;
        const offKey = vgp.onKey((ev) => {
          if (ev.type === 'keydown' && !ev.repeat) {
            if (ev.code === 'Escape') self.done('skip');
            else if (['Space', 'Enter', 'NumpadEnter'].includes(ev.code)) self.done('next');
          }
          return true;
        });
        foot.querySelector('.skip').addEventListener('click', (ev) => {
          ev.stopPropagation();
          self.done('skip');
        });
        layer.addEventListener('click', () => self.done('next'));
        if (hold) timer = setTimeout(() => self.done('next'), hold * 1000);
      });
    }
    /** The reading time of a card's lines, in seconds. */
    const readTime = (lines) => Math.min(9, 2.2 + lines.join(' ').length * 0.045);

    function ornament() {
      return el('div', 'vgp-orn24', [el('i', 'fan'), el('b', '', 'CHAMONIX'), el('small', '', 'MCMXXIV')]);
    }

    vgp.film = {
      enter() {
        active = true;
        apply();
      },
      leave() {
        active = false;
        apply();
      },
      get on() {
        return active && wanted();
      },
      card,
      readTime,
      ornament,
    };
  });
})();
