// The test bot of this game. The forge's headless runner loads it to prove the game can be started,
// played, lost and restarted, and that every control does something. Keep it in step with the game.
//
// play(state, memo) and lose(state, memo) are called about ten times a game second while the screen
// is "play". `state` is what qa.expose() reports: every position is a point on the map, where the
// feet are. Return what to do until the next call:
//   { move: { x, y }, press: ['action'], hold: ['action'] }   (all optional)
//
// Nobody gets through a maze by walking straight at things. state.grid holds the map of the level
// (rows of characters, '#' is a wall), so the bot searches it for the shortest way and walks it
// from tile to tile.
const KEEP_AWAY = 2; // tiles between a warden and the way the bot plans
const DETOUR = 8; // tiles a way round a warden may cost; if it costs more, the bot waits
const PATIENCE = 180; // frames it waits for the wardens to walk on before it goes anyway
const SLACK = 3; // pixels: this close to the line through the next tile, it walks straight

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

/** The tile somebody stands in. `lift` goes from the feet up to the middle of the footprint. */
const tileOf = (grid, p) => ({ col: Math.floor(p.x / grid.tile), row: Math.floor((p.y - grid.lift) / grid.tile) });
const id = (col, row) => row * 1000 + col;
const tileIds = (grid, list) => new Set((list || []).map((p) => tileOf(grid, p)).map((t) => id(t.col, t.row)));
const isWall = (grid, col, row) => {
  const c = grid.rows[row] && grid.rows[row][col];
  return !c || c === '#';
};

/**
 * Breadth-first search over the map: the shortest way from the tile `from` to the nearest tile that
 * is in `goals`, over free tiles that `open(col, row)` allows. Returns { first, steps, goal }: the
 * first tile of the way (`from` itself when it is a goal), how many tiles long the way is and the id
 * of the tile it leads to. Null when there is no way.
 */
function shortestWay(grid, from, goals, open) {
  const seen = new Set([id(from.col, from.row)]);
  const queue = [{ col: from.col, row: from.row, first: null, steps: 0 }];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    if (goals.has(id(at.col, at.row))) return { first: at.first || at, steps: at.steps, goal: id(at.col, at.row) };
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const col = at.col + dc;
      const row = at.row + dr;
      if (seen.has(id(col, row)) || isWall(grid, col, row) || !open(col, row)) continue;
      seen.add(id(col, row));
      queue.push({ col, row, first: at.first || { col, row }, steps: at.steps + 1 });
    }
  }
  return null;
}

/**
 * The direction from the feet at `me` to the middle of a tile: straight when the hero is lined up
 * with it, diagonal when not. The hero slides along walls, so a diagonal also gets him through a gap.
 */
function steer(grid, me, tile) {
  const dx = (tile.col + 0.5) * grid.tile - me.x;
  const dy = (tile.row + 0.5) * grid.tile + grid.lift - me.y;
  return { x: Math.abs(dx) > SLACK ? Math.sign(dx) : 0, y: Math.abs(dy) > SLACK ? Math.sign(dy) : 0 };
}

export default {
  // game seconds the runner allows: to leave the title, to score a first point, to reach game over
  budget: { start: 3, score: 20, lose: 120 },

  // this game has no action buttons: the directions are tested by the runner
  actions: {},

  // tries to do well: walk to the nearest parcel, round the wardens or wait until they have gone by
  play(state, memo) {
    const grid = state.grid;
    const me = state.player;
    const danger = nearest(state.hazards, me);
    if (danger && danger.d < 22) return { move: towards(danger, me) }; // about to be touched: step away
    const here = tileOf(grid, me);
    const direct = shortestWay(grid, here, tileIds(grid, state.pickups), () => true);
    if (!direct) return { move: { x: 0, y: 0 } };
    // to the same parcel by a way that keeps clear of the wardens, unless that is a long way round
    const wardens = (state.hazards || []).map((h) => tileOf(grid, h));
    const clear = (col, row) => !wardens.some((w) => Math.abs(w.col - col) + Math.abs(w.row - row) <= KEEP_AWAY);
    let way = shortestWay(grid, here, new Set([direct.goal]), clear);
    if (way && way.steps > direct.steps + DETOUR) way = null;
    if (way) memo.blocked = null;
    else {
      // no such way just now: wait for the wardens to walk on, but not for ever
      if (memo.blocked == null || memo.blocked > state.frame) memo.blocked = state.frame;
      if (state.frame - memo.blocked > PATIENCE) way = direct;
    }
    return { move: way ? steer(grid, me, way.first) : { x: 0, y: 0 } };
  },

  // tries to lose quickly: walk to the nearest warden and into it
  lose(state) {
    const grid = state.grid;
    const me = state.player;
    const danger = nearest(state.hazards, me);
    if (danger && danger.d < grid.tile) return { move: towards(me, danger) };
    const way = shortestWay(grid, tileOf(grid, me), tileIds(grid, state.hazards), () => true);
    return { move: way ? steer(grid, me, way.first) : { x: 0, y: 0 } };
  },
};
