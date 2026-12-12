// "Presented by": the sponsors named on screen (the list is in sponsors.js, those with `presents: true`).
//
//   the scorecard   a strip with their logos under the buttons
//   the replay      one of them on each replay, in turn (record-replay.js asks for the card)
//
// (The banners along the fences, the tower's panels and its window stickers are drawn by the built game itself, from
// the whole list. The bib and the patches on the suit are jumper-kit.js.)
(() => {
  'use strict';
  const vgp = window.__vgp;
  const PRESENTERS = (globalThis.__vgpSponsors || []).filter((s) => s.presents);
  if (!vgp || !PRESENTERS.length) return;
  const { el } = vgp;

  const TEXT = {
    presented: { en: 'Presented by', nb: 'Presentert av' },
  };

  /** A labelled row of logo cards. */
  function strip(list) {
    return el('div', 'vgp-sponsors', [
      el('span', 'lbl', vgp.t(TEXT.presented)),
      el(
        'div',
        'logos',
        list.map((s) => {
          const card = el('span', 'card', el('img', '', [], { src: s.src, alt: s.name, loading: 'lazy' }));
          card.style.background = s.bg;
          return card;
        }),
      ),
    ]);
  }

  let turn = 0;
  /** One presenter after another, for places that show a single logo (the replay). */
  vgp.sponsorCard = () => strip([PRESENTERS[turn++ % PRESENTERS.length]]);

  vgp.ready((game) => {
    // the scorecard: a strip under the buttons
    game.events?.on?.('result', () => {
      requestAnimationFrame(() => {
        const card = document.querySelector('.mb-result .res-card');
        if (!card) return;
        card.querySelectorAll('.vgp-sponsors').forEach((n) => n.remove());
        const s = strip(PRESENTERS);
        s.classList.add('on-card');
        card.append(s);
      });
    });
  });
})();
