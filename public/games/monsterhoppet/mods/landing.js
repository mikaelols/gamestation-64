// The landing: a long jump can be stood, if the landing is set at the right moment.
//
// The game's landing bar shows the time left to the snow, with a green zone from 0.9 to 0.35 seconds before touchdown.
// On its own the game lets a hard touchdown fall whatever the player did: past the hill size the slope flattens, the
// jumper comes down hard, and no timing saves him. Here the timing decides instead:
//
//   - a landing set inside the green zone is stood (on two feet) however hard the touchdown, unless the jumper is
//     tumbling, lying over on his side or outside the hill;
//   - from half-way between the K-point and the hill size the green zone gets narrower the further the jump goes, down
//     to 30 % of its width at 12 % past the hill size, so the long ones need the press at the right moment;
//   - a landing set outside the zone follows the game's own rules, as before.
//
// Needs two one-line hooks in the bundle: `__vgpLandBar` (the landing bar's numbers, the object named `ah` in this
// build) and `__vgpLanding(touchdown, limits)` at the top of the function that names the landing (`Lp`): what it returns
// ('twoFoot') is the landing, nothing leaves it to the game. Without them this file does nothing.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  const BASE = { from: 0.35, to: 0.9 }; // the game's own zone, seconds before touchdown
  const MIN_WIDTH = 0.3; // of the zone's width, at its narrowest
  const PAST_HS = 0.12; // narrowest this far past the hill size (a share of it)
  const PREP_SECONDS = 0.35; // the game's landingPrepSeconds
  const ROLL_LIMIT = (30 * Math.PI) / 180;

  let pressed = null; // { inZone } once the landing has been set in this flight
  globalThis.__vgpLanding = (td, limits) => {
    if (!pressed?.inZone || td.tumbling || td.outside || td.absRoll > ROLL_LIMIT || td.prep < limits.prepFull) return null;
    // softer touchdowns keep the game's own judgement (telemark or two feet)
    return td.vn > limits.telemarkSoftMaxImpact ? 'twoFoot' : null;
  };

  vgp.ready((game) => {
    const bar = globalThis.__vgpLandBar;
    const j = game.jumper;
    const hill = game.hill;
    if (!bar || !j || !hill?.slopeAt) return;

    const pct = (s) => Math.max(0, Math.min(100, ((bar.farS - s) / (bar.farS + bar.pastS)) * 100));
    let sweet = null, late = null, shown = '';
    function draw() {
      if (!sweet?.isConnected) {
        late = document.querySelector('.mb-ui .timing .z.late');
        sweet = late?.parentNode.querySelector('.z.sweet') || null;
      }
      if (!sweet) return;
      const key = `${bar.sweetToS.toFixed(3)}/${bar.sweetFromS.toFixed(3)}/${pressed ? (pressed.inZone ? 'hit' : 'miss') : ''}`;
      if (key === shown) return;
      shown = key;
      sweet.style.left = `${pct(bar.sweetToS)}%`;
      sweet.style.width = `${pct(bar.sweetFromS) - pct(bar.sweetToS)}%`;
      late.style.left = `${pct(bar.sweetFromS)}%`;
      late.style.width = `${pct(-bar.pastS) - pct(bar.sweetFromS)}%`;
      // the bar's second label says where to press: it stands over the green zone (it sat at the far end, over the
      // red "too late" part, and read as that part's name)
      const head = sweet.parentNode.previousElementSibling, label = head?.lastElementChild;
      if (label && label !== head.firstElementChild) {
        head.style.position = 'relative';
        label.style.cssText = `position:absolute;top:0;left:${(pct(bar.sweetToS) + pct(bar.sweetFromS)) / 2}%;transform:translateX(-50%);white-space:nowrap;color:#5fe3a1`;
      }
      sweet.parentNode.classList.toggle('vgp-land-hit', !!pressed?.inZone);
      sweet.parentNode.classList.toggle('vgp-land-miss', !!pressed && !pressed.inZone);
    }
    function reset() {
      pressed = null;
      bar.sweetFromS = BASE.from;
      bar.sweetToS = BASE.to;
      draw();
    }

    vgp.beforeRender(() => {
      const phase = vgp.ui()?.dataset.phase;
      if (phase !== 'flight') {
        if (phase !== 'outrun' && (pressed || bar.sweetToS !== BASE.to)) reset();
        return;
      }
      if (j.onGround) return;
      // the time left to the snow, as the game's own bar reckons it
      const slope = hill.slopeAt(j.pos.x);
      const sink = -(j.vel.y + j.vel.x * Math.tan(slope));
      const left = sink > 0.5 ? Math.max(0, j.heightAboveGround) / sink : Infinity;

      if (!pressed) {
        // the zone for where the jumper is now: it keeps narrowing as he flies on
        const { K, HS } = hill.marks || game.config.hill;
        const d0 = (K + HS) / 2;
        const d1 = HS * (1 + PAST_HS);
        const k = Math.max(0, Math.min(1, (j.hillDistance - d0) / Math.max(1, d1 - d0)));
        const half = ((BASE.to - BASE.from) / 2) * (1 - (1 - MIN_WIDTH) * k);
        const mid = (BASE.to + BASE.from) / 2;
        bar.sweetFromS = mid - half;
        bar.sweetToS = mid + half;
        if (j.landingPrep > 0) {
          // set since the last picture: that long ago
          const at = left + j.landingPrep * PREP_SECONDS;
          pressed = { inZone: at >= bar.sweetFromS - 0.02 && at <= bar.sweetToS + 0.02 };
        }
      }
      draw();
    });
  });
})();
