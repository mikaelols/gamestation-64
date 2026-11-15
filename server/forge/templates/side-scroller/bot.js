// The test bot of this game. The forge's headless runner loads it to prove the game can be started,
// played, lost and restarted, and that every control does something. Keep it in step with the game.
//
// play(state, memo) and lose(state, memo) are called about ten times a game second while the screen
// is "play". `state` is what qa.expose() reports; `memo` is the bot's own notebook, kept between
// calls. Return what to do until the next call:
//   { move: { x, y }, press: ['jump'], hold: ['jump'] }      (all optional)
// A jump is as high as the button is held, so the bot holds it: `press` would only give a hop.
const RIGHT = { x: 1, y: 0 };
const PIT_AHEAD = 12; // pixels from the hero's middle: jump when a pit begins this close
const WALL_AHEAD = 16; // the same for a step up
const SPIKES_AHEAD = 14; // and for spikes
const WALKER_SECONDS = 0.2; // jump when a walker on the same floor would be reached in this time
const WALKER_REACH = 14; // how close the middles of the hero and a walker may come

/** Where the ground begins under a point of the level (null over a pit). */
function groundAt(floor, x) {
  const col = Math.floor((x - floor.x) / floor.tile);
  return floor.tops[Math.max(0, Math.min(floor.tops.length - 1, col))];
}

/** Is something right ahead that takes a jump: a pit, a step up, spikes, a walker? */
function jumpNeeded(state) {
  const me = state.player;
  if (groundAt(state.floor, me.x + PIT_AHEAD) == null) return true;
  const step = groundAt(state.floor, me.x + WALL_AHEAD);
  if (step != null && step < me.y - 4) return true;
  for (const h of state.hazards) {
    if (Math.abs(h.y - me.y) > 14) continue; // on another floor
    if (h.kind === 'spikes') {
      if (me.x + SPIKES_AHEAD > h.x - h.w / 2 && me.x < h.x + h.w / 2) return true;
    } else {
      const gap = h.x - me.x;
      const closing = me.vx - h.vx; // pixels a second
      if (gap > 0 && closing > 0 && (gap - WALKER_REACH) / closing < WALKER_SECONDS) return true;
    }
  }
  return false;
}

/** On the ground, holding right, and no further than at the last call: something is in the way. */
function stuck(state, memo) {
  const me = state.player;
  const last = memo.at;
  memo.at = { x: me.x, frame: state.frame };
  return !!last && state.frame > last.frame && state.frame - last.frame < 12 && Math.abs(me.x - last.x) < 0.5;
}

/** Run right. `wantsJump` is asked while the hero stands; in the air the button stays down for the whole rise. */
function run(state, memo, wantsJump) {
  const me = state.player;
  let jump;
  if (!me.onGround) jump = me.vy < 0;
  else jump = !memo.held && wantsJump(); // a new jump needs a new press: the button must have been let go
  memo.held = jump;
  return jump ? { move: RIGHT, hold: ['jump'] } : { move: RIGHT };
}

export default {
  // game seconds the runner allows: to leave the title, to score a first point, to reach game over
  budget: { start: 3, score: 12, lose: 45 },

  // every action of the game and the qa.event() it must cause (the directions are tested by the runner)
  actions: { jump: { event: 'jump' } },

  // tries to do well: run to the flag, jump over pits, steps, spikes and walkers; the stars on the way come by themselves
  play(state, memo) {
    return run(state, memo, () => jumpNeeded(state) || stuck(state, memo));
  },

  // tries to lose quickly: run right into the first pit, spikes or walker; hop only when a wall stops the way
  lose(state, memo) {
    return run(state, memo, () => stuck(state, memo));
  },
};
