// The sponsors of Vikersund GP: one list, used everywhere a sponsor is shown.
//
// To add a sponsor: put its logo in assets/ and add a line here. Up to eight fit on the hill's banners.
//   src   the logo, as the page sees it
//   bg    the colour behind the logo on a banner (match the logo's own background)
//   bar   the strip along the bottom of a banner
//   ink   a dark colour of the logo, for its name written on the jumper's suit
//   presents   true for the sponsors named under "Presented by" on the scorecard and the replay
//
// Who shows them:
//   the built game (banners along the fences, the panels on the in-run tower, the stickers on its windows): it reads
//     `__vgpSponsors` when it builds the hill, a one-line hook where its own two-sponsor list used to be;
//   sponsor-boards.js ("Presented by" on the scorecard and the replay: only those with `presents`);
//   jumper-kit.js (the bib and the patches on the suit).
(() => {
  'use strict';
  const SPONSORS = [
    { id: 'adtraction', name: 'Adtraction', src: './assets/sponsor-adtraction.png', bg: '#ffffff', bar: '#0f1f7a', ink: '#0f1f7a' },
    { id: 'iriz', name: 'Iriz', src: './assets/sponsor-iriz.png', bg: '#f2f2f2', bar: '#222222', ink: '#222222' },
    { id: 'polfarer', name: 'Polfarer', src: './assets/sponsor-polfarer.png', bg: '#eee7da', bar: '#14294d', ink: '#14294d', presents: true },
    { id: 'bortekampen', name: 'Bortekampen', src: './assets/sponsor-bortekampen.png', bg: '#0a1227', bar: '#e3172f', ink: '#0a1227', presents: true },
  ];
  globalThis.__vgpSponsors = SPONSORS;
  if (window.__vgp) window.__vgp.sponsors = SPONSORS;
})();
