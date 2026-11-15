// The test bot of this game. The forge's headless runner loads it to prove the game can be started,
// played, lost and restarted, and that every control does something. Keep it in step with the game.
//
// play(state, memo) and lose(state, memo) are called about ten times a game second while the screen
// is "play". `state` is what qa.expose() reports (positions are on screen). Return what to do until
// the next call:  { move: { x, y }, press: ['action'], hold: ['action'] }   (all optional)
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

/** Trees and rocks are in the way: when the hero stops making progress, walk around for a moment. */
function unstick(state, memo, want) {
  const me = state.player;
  const stuck = memo.last && Math.hypot(me.x - memo.last.x, me.y - memo.last.y) < 0.6 && (want.x || want.y);
  memo.last = { x: me.x, y: me.y };
  if (stuck && !(memo.detour > 0)) {
    memo.detour = 5;
    memo.side = -(memo.side || 1); // the other way round than last time
  }
  if (memo.detour > 0) {
    memo.detour -= 1;
    return { x: -want.y * memo.side, y: want.x * memo.side };
  }
  return want;
}

export default {
  // game seconds the runner allows: to leave the title, to score a first point, to reach game over
  budget: { start: 3, score: 25, lose: 100 },

  // this game has no action buttons: the directions are tested by the runner
  actions: {},

  // tries to do well: go for the nearest glimmer, step away from a wisp that is close
  play(state, memo) {
    const me = state.player;
    const danger = nearest(state.hazards, me);
    if (danger && danger.d < 44) return { move: unstick(state, memo, towards(danger, me)) };
    const target = nearest(state.pickups, me);
    return { move: target ? unstick(state, memo, towards(me, target)) : { x: 0, y: 0 } };
  },

  // tries to lose quickly: walk into the nearest wisp
  lose(state, memo) {
    const danger = nearest(state.hazards, state.player);
    return { move: danger ? unstick(state, memo, towards(state.player, danger)) : { x: 0, y: 0 } };
  },
};
