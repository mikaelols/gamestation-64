// The test bot of this game. The forge's headless runner loads it to prove the game can be started,
// played, lost and restarted, and that every control does something. Keep it in step with the game.
//
// play(state, memo) and lose(state, memo) are called about ten times a game second while the screen
// is "play". `state` is what qa.expose() reports. Return what to do until the next call:
//   { move: { x, y }, press: ['dash'], hold: ['fire'] }      (all optional)
const nearest = (list, p) => {
  let best = null;
  let bestD = Infinity;
  for (const o of list || []) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return best ? { ...best, d: bestD } : null;
};
const towards = (from, to) => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
};

export default {
  // game seconds the runner allows: to leave the title, to score a first point, to reach game over
  budget: { start: 3, score: 20, lose: 80 },

  // every action of the game and the qa.event() it must cause (the directions are tested by the runner)
  actions: { dash: { event: 'dash', needsMove: true } },

  // tries to do well: go for the nearest spark, step away from a drone that is close
  play(state) {
    const me = { x: state.player.x, y: state.player.y - 6 };
    const danger = nearest(state.hazards, me);
    if (danger && danger.d < 26) {
      const away = towards(danger, me);
      return { move: away, press: state.dashReady && danger.d < 16 ? ['dash'] : [] };
    }
    const target = nearest(state.pickups, me);
    return target ? { move: towards(me, target) } : { move: { x: 0, y: 0 } };
  },

  // tries to lose quickly: walk into the nearest drone
  lose(state) {
    const me = { x: state.player.x, y: state.player.y - 6 };
    const danger = nearest(state.hazards, me);
    return danger ? { move: towards(me, danger) } : { move: { x: 0, y: 0 } };
  },
};
