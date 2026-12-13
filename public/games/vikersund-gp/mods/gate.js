// The starting gate.
//
// While the jumper sits on the bar, the player can move the gate down the in-run (and back up). A lower gate means a
// shorter run and a little less speed at the take-off, so it pays a Gate Compensation Bonus, as in real ski jumping:
// a fixed number of points for every metre the gate comes down, bigger on a bigger hill.
//
// How it reaches the game: the hill object has `gateS`, the place on the in-run where a jump starts, and the game
// reads it afresh for every jump. We only move that number (and slide the start bar and its lights along with it),
// then add the bonus to the jump's result before the game stores or shows it.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  const STEP_M = 1; // one gate = one metre of in-run
  const MAX_DOWN = 6; // gates below the top one
  const TOP_GATE = 20; // the number on the top gate
  /**
   * Points for each metre the gate is lowered, scaled to the hill size: HS 240 m gives 5.8.
   * Measured on this hill, one gate costs about 0.4 km/h at the take-off and 4.5 to 5 m of flight (5.5 to 6 points),
   * so the bonus roughly pays back what the lower gate costs, as the real gate factor is meant to.
   */
  const factorFor = (hillSize) => Math.round(hillSize * 0.024 * 10) / 10;
  const round1 = (v) => Math.round(v * 10) / 10;

  const TEXT = {
    gate: { en: 'GATE', nb: 'BOM' },
    lower: { en: 'Lower the gate', nb: 'Senk bommen' },
    raise: { en: 'Raise the gate', nb: 'Hev bommen' },
    top: { en: 'top gate · no bonus', nb: 'øverste bom · ingen bonus' },
    line: { en: 'Gate compensation', nb: 'Bomkompensasjon' },
    sub: { en: (n, m) => `gate ${n} · ${m} m lower`, nb: (n, m) => `bom ${n} · ${m} m lavere` },
  };

  let steps = 0; // how many gates below the top one; kept for the next jump too, as a jury would
  let phase = 'menu';

  vgp.ready((game) => {
    const { hill } = game;
    const { el } = vgp;
    if (typeof hill?.gateS !== 'number' || typeof hill.inrunPoint !== 'function') return;

    const worldStep = STEP_M * (hill.scale || 1);
    let topS = hill.gateS;
    let factor = factorFor(hill.marks?.HS || 240);
    const points = () => round1(steps * STEP_M * factor);

    // the start bar and its two lamps are built at the top gate: they slide down with it
    let movers = [];
    let home = [];
    function measure() {
      const inrun = game.scene.getObjectByName('inrun');
      movers = (inrun?.children || []).filter((c) => c.name === 'startBar' || (c.isMesh && c.geometry?.type === 'SphereGeometry'));
      home = movers.map((m) => m.position.clone());
    }
    measure();
    // the Olympic mode builds another hill under the game (olympic-hills.js): start again from its top gate
    vgp.on('hill', () => {
      topS = hill.gateS;
      factor = factorFor(hill.marks?.HS || 240);
      steps = 0;
      measure();
      paint();
    });
    const a = game.jumper.pos.clone();
    const b = game.jumper.pos.clone();

    // ---------- the panel ----------
    const number = el('div', 'num mb-num');
    const effect = el('div', 'fx');
    const down = el('button', 'vgp-step', '▼', { type: 'button' });
    const up = el('button', 'vgp-step', '▲', { type: 'button' });
    const label = el('div', 'mb-lbl');
    const keys = el('div', 'keys kb-only', [el('kbd', '', 'W'), el('kbd', '', 'S')]);
    const panel = el('div', 'vgp-gate mb-plate mb-hidden', [label, el('div', 'row', [down, number, up]), effect, keys]);
    document.querySelector('.mb-frame')?.append(panel);

    function paint() {
      label.textContent = vgp.t(TEXT.gate);
      number.textContent = String(TOP_GATE - steps);
      effect.textContent = steps ? `−${steps * STEP_M} m · +${points().toFixed(1)} p` : vgp.t(TEXT.top);
      effect.classList.toggle('on', steps > 0);
      down.disabled = steps >= MAX_DOWN;
      up.disabled = steps <= 0;
      down.setAttribute('aria-label', vgp.t(TEXT.lower));
      up.setAttribute('aria-label', vgp.t(TEXT.raise));
    }

    function apply() {
      hill.gateS = topS - steps * worldStep;
      hill.inrunPoint(topS, a);
      hill.inrunPoint(hill.gateS, b);
      movers.forEach((m, i) => m.position.set(home[i].x + b.x - a.x, home[i].y + b.y - a.y, home[i].z + b.z - a.z));
      // the jumper is already sitting at the old gate: seat him at the new one
      if (game.game?.phase === 'gate') game.physics?.resetJump?.();
      paint();
    }

    // Chamonix 1924 had no gates to choose (CHAMONIX.md 6.2): the panel and its keys stand aside there
    const aside = () => vgp.olympics?.state?.ev?.rules === 1924;

    function change(by) {
      if (phase !== 'gate' || vgp.inputLocked || aside()) return;
      const next = Math.min(MAX_DOWN, Math.max(0, steps + by));
      if (next === steps) return;
      steps = next;
      apply();
    }

    down.addEventListener('click', () => change(1));
    up.addEventListener('click', () => change(-1));
    // these two must not start the jump (a tap anywhere else at the gate does)
    for (const b of [down, up]) for (const type of ['pointerdown', 'mousedown', 'touchstart']) b.addEventListener(type, (ev) => ev.stopPropagation());

    vgp.onKey((ev) => {
      if (phase !== 'gate' || vgp.inputLocked || aside()) return false;
      const lower = ev.code === 'ArrowDown' || ev.code === 'KeyS';
      const raise = ev.code === 'ArrowUp' || ev.code === 'KeyW';
      if (!lower && !raise) return false;
      if (ev.type === 'keydown' && !ev.repeat) change(lower ? 1 : -1);
      return true;
    });

    vgp.on('phase', (p) => {
      phase = p.phase;
      if (phase === 'gate' && aside() && steps) {
        steps = 0;
        apply();
      }
      panel.classList.toggle('mb-hidden', phase !== 'gate' || aside());
      if (phase === 'gate') paint();
    });
    vgp.on('lang', paint);

    // ---------- the bonus ----------
    vgp.on('result', (r) => {
      if (!steps) return;
      r.gate = { number: TOP_GATE - steps, lowered: steps * STEP_M, points: points() };
      r.total = round1(r.total + r.gate.points);
    });

    // ...and its line on the scorecard, under the wind compensation
    game.events?.on?.('result', (r) => {
      requestAnimationFrame(() => {
        const lines = document.querySelectorAll('.mb-result .res-body .res-line');
        document.querySelectorAll('.mb-result .vgp-gate-line').forEach((n) => n.remove());
        if (!r?.gate || lines.length < 3) return;
        const after = lines[2]; // length, style, wind: then this
        const line = el('div', 'res-line rv vgp-gate-line', [
          el('div', '', [el('span', 'k', vgp.t(TEXT.line)), el('span', 's', vgp.t(TEXT.sub)(r.gate.number, r.gate.lowered))]),
          el('div', 'v pos', `+${r.gate.points.toFixed(1)}`),
        ]);
        line.style.animationDelay = '0.45s';
        after.after(line);
      });
    });

    paint();
    vgp.gate = { get steps() { return steps; }, set(n) { steps = Math.min(MAX_DOWN, Math.max(0, n | 0)); apply(); }, get factor() { return factor; } };
  });
})();
