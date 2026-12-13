// The Olympic hills: Le Mont at Chamonix in 1924, Holmenkollbakken as it was in 1952 and the two Lysgårdsbakken hills
// of 1994, as real shapes.
//
// The game builds its hill from a list of numbers (in-run length and angle, take-off table, the knoll, the K-point,
// the angles of the landing slope, the outrun). Here are such lists for three smaller hills, and a way to swap the
// hill under the running game: the numbers are put into the game's own hill settings, the hill is made again by the
// game's own function, and the world (snow, in-run, fences, boards, forest) is torn down and built on the new shape.
// The jumper then really starts lower, leaves the table at 70 to 90 km/h and lands 60 to 130 m down the hill.
//
//   vgp.hills.profiles          { mont, k72, k90, k120 }: the numbers, in real metres and degrees
//   vgp.hills.set(id)           build that hill; emits vgp 'hill'
//   vgp.hills.reset()           back to the game's own flying hill
//   vgp.hills.make(id)          just the shape (groundY, inrunPoint ...), for drawing a second hill beside the first
//   vgp.hills.current           the id in use, or null
//
// Needs two one-line hooks in the bundle: `__vgpMakeHill(numbers)` (the function that makes the hill, named Eu in
// this build) and `__vgpResetSim()` (forgets the copy of the hill the game keeps for its own trial jumps). Without
// them this file does nothing and the Olympic mode falls back to the game's hill.
//
// The profiles are close to the real hills but not surveyed: the angles and lengths are typical for hills of that
// size and year, and the in-run lengths are tuned so that a good jump in this game lands near the K-point.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  // (the outruns are long and rise at the end: the jumper has stopped well before the stands behind them)
  const profiles = {
    // Le Tremplin Olympique du Mont, Chamonix 1924 (vikersund-gp/CHAMONIX.md, section 3): only K and the in-run's
    // length are from the sources; the rest is typical of a hill of that size and year. On the natural hillside, no
    // tower. The jumps are short because of the snow (olympic-windmill.js raises `mu` for this hill) and the upright body
    // in the air, not because the hill is small: they land on the upper and middle slope, well above the K-point
    mont: {
      inrunLength: 79.4, platformLength: 86, inrunAngleDeg: 30, tableLength: 5, tableAngleDeg: 6, tableHeight: 1.6,
      transitionRadius: 70, knollStartDeg: 11, knollEndDeg: 36, knollExponent: 2, P: 48, K: 71.5, HS: 78, U: 100,
      angleKDeg: 36, angleHSDeg: 33, flatEnd: 140, easeEnd: 152, counterSlopeDeg: -5, end: 240, record: 0,
      halfWidthFoot: 10, halfWidthK: 18, halfWidthU: 26,
    },
    // Holmenkollbakken, 1952: a short, flat table and a tower on top of the hill; the outrun is the drained lake
    k72: {
      inrunLength: 68, platformLength: 76, inrunAngleDeg: 34, tableLength: 5.5, tableAngleDeg: 8, tableHeight: 2,
      transitionRadius: 75, knollStartDeg: 7, knollEndDeg: 35, knollExponent: 2, P: 56, K: 72, HS: 80, U: 105,
      angleKDeg: 34, angleHSDeg: 31, flatEnd: 150, easeEnd: 164, counterSlopeDeg: -6, end: 275, record: 71.5,
      halfWidthFoot: 14, halfWidthK: 28, halfWidthU: 40,
      // the in-run stands on a tower: behind the take-off the ground only rises a little, then falls away
      tower: { slope: 0.16, rise: 16, crest: 120, fall: 0.2 },
    },
    // Lysgårdsbakken normal hill, 1994
    k90: {
      inrunLength: 76, platformLength: 84, inrunAngleDeg: 35, tableLength: 6, tableAngleDeg: 11, tableHeight: 2.3,
      transitionRadius: 90, knollStartDeg: 9, knollEndDeg: 36, knollExponent: 2, P: 70, K: 90, HS: 100, U: 132,
      angleKDeg: 34.5, angleHSDeg: 32, flatEnd: 185, easeEnd: 200, counterSlopeDeg: -6, end: 310, record: 104,
      halfWidthFoot: 16, halfWidthK: 32, halfWidthU: 44,
    },
    // Lysgårdsbakken large hill, 1994
    k120: {
      inrunLength: 93, platformLength: 101, inrunAngleDeg: 35, tableLength: 6.5, tableAngleDeg: 11, tableHeight: 3,
      transitionRadius: 100, knollStartDeg: 9, knollEndDeg: 37, knollExponent: 2, P: 95, K: 120, HS: 134, U: 175,
      angleKDeg: 35, angleHSDeg: 32.5, flatEnd: 235, easeEnd: 252, counterSlopeDeg: -6, end: 345, record: 135,
      halfWidthFoot: 18, halfWidthK: 36, halfWidthU: 48,
    },
  };

  vgp.ready((game) => {
    const make = globalThis.__vgpMakeHill;
    const cfg = game.config?.hill;
    if (typeof make !== 'function' || !cfg || !game.world?.dispose || !game.world?.init) return;

    const own = { ...cfg }; // the game's flying hill
    let current = null;
    // The game works out once what a flight can look like on its hill (for the rings and gulls of the flight course):
    // have it do that now, on its own hill, so a smaller hill never gets into that.
    try {
      game.physics?.getEnvelope?.();
    } catch {
      /* it will do it later */
    }

    function build(numbers, id) {
      // the player's own hill record belongs to the flying hill: keep it out of the smaller hills
      const record = globalThis.__vgpHillRecord;
      if (id) globalThis.__vgpHillRecord = 0;
      try {
        Object.assign(cfg, numbers);
        Object.assign(game.hill, make(cfg)); // the same object: everything that holds the hill sees the new one
        const tower = numbers.tower;
        delete cfg.tower;
        if (tower) {
          // the snow is laid on hill.groundY: let it leave the in-run, which then stands in the air on its own
          const along = game.hill.groundY;
          const y0 = along(0);
          game.hill.towerGround = (x) => y0 + Math.min(tower.rise, -x * tower.slope) - Math.max(0, -x - tower.crest) * tower.fall;
          game.hill.groundY = (x) => (x >= -4 ? along(x) : Math.min(along(x), game.hill.towerGround(x)));
        } else delete game.hill.towerGround;
        globalThis.__vgpResetSim?.();
        // the game's own teardown frees the old world's shapes but leaves them in its group, and the new world is
        // built into that same group: empty it, or the old hill stays in the picture on top of the new one
        const old = game.scene.getObjectByName('world');
        game.world.dispose();
        old?.clear();
        game.world.init();
        game.physics?.resetJump?.();
      } finally {
        globalThis.__vgpHillRecord = record;
      }
      current = id;
      try {
        game.world.setLighting?.(game.settings?.lighting || 'day');
      } catch {
        /* the light stays */
      }
      vgp.emit('hill', id);
    }

    vgp.hills = {
      profiles,
      get current() {
        return current;
      },
      set(id) {
        if (!profiles[id] || current === id) return !!profiles[id];
        build({ ...own, ...profiles[id] }, id);
        return true;
      },
      reset() {
        if (current) build(own, null);
      },
      make: (id) => (profiles[id] ? make({ ...own, ...profiles[id] }) : null),
    };
  });
})();
