// The test bot of this game. The forge's headless runner loads it to prove the game can be started,
// played, won, lost and restarted, and that every control does something. Keep it in step with the game.
//
// play(state, memo) and lose(state, memo) are called about ten times a game second while the screen
// is "play". `state` is what qa.expose() reports. Return what to do until the next call:
//   { press: ['left'] }      one press is one move; nothing can be pressed while state.busy is true
//
// Nobody solves a sliding puzzle by heading for the nearest gem. state.board holds the level (rows of
// characters: '#' stops the hero, '.' lets it slide on), the cell the hero is in and the gems that
// are left, so the bot tries every way of sliding and takes the shortest one that picks up every gem.
// That search is also the proof that the levels can be solved: play() stops the test with a clear
// message when a level has no solution, or when its par in tuning.json is lower than the best there is.
//
// The five levels as the search solves them (R3 is three cells to the right):
//   1 First slide   R3 U2 L6 D4                       par 4
//   2 The rock      L3 D2 R6 D2 L6                    par 5
//   3 Four winds    D1 R4 U2 L6 U2 R6                 par 6
//   4 Two rooms     R1 U4 L2 D2 R6 D2 L2 U4           par 8
//   5 The vault     R3 U1 L2 U2 L1 D1 L3 D1 R2 D2     par 10
const MOVES = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const NAMES = Object.keys(MOVES);

/** Slide from a cell until something stops the hero. `mask` has a bit for every gem picked up so far. */
function slide(board, col, row, [dx, dy], mask) {
  let cells = 0;
  while ((board.walls[row + dy] || '')[col + dx] === '.') {
    col += dx;
    row += dy;
    cells += 1;
    for (let i = 0; i < board.gems.length; i++) if (board.gems[i].col === col && board.gems[i].row === row) mask |= 1 << i;
  }
  return { col, row, cells, mask };
}

/**
 * Breadth-first search over (the cell the hero is in, the gems picked up): the shortest list of moves
 * that clears the board from where the hero stands now. Null when no list of moves does.
 */
function solve(board) {
  const all = (1 << board.gems.length) - 1;
  const id = (s) => (s.row * board.cols + s.col) * (all + 1) + s.mask;
  const first = { col: board.player.col, row: board.player.row, mask: 0, way: [] };
  const seen = new Set([id(first)]);
  const queue = [first];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    if (at.mask === all) return at.way;
    for (const name of NAMES) {
      const to = slide(board, at.col, at.row, MOVES[name], at.mask);
      if (!to.cells || seen.has(id(to))) continue;
      seen.add(id(to));
      queue.push({ ...to, way: [...at.way, name] });
    }
  }
  return null;
}

export default {
  // one press per move: the runner then tests each direction with a single press, and waits this
  // many frames for the slide to end before it looks (the longest slide takes 30)
  moveStyle: 'step',
  stepFrames: 48,

  // game seconds the runner allows: to leave the title, to score a first point, to reach game over, to win
  budget: { start: 3, score: 20, lose: 40, win: 60 },

  // the game can be won: the play bot must reach the win screen inside budget.win
  win: true,

  // every action of the game and the qa.event() it must cause (the directions are tested by the runner).
  // Undo needs a move to take back: the runner first slides to the right, which level 1 allows from the
  // start, and waits 40 frames for that slide to end
  actions: {
    undo: { event: 'undo', needsMove: 'right', after: 40 },
    reset: { event: 'reset' },
  },

  // tries to do well: the next move of the shortest solution
  play(state) {
    if (state.busy) return {};
    const way = solve(state.board);
    if (state.moves === 0) {
      // a level as it is laid out: check it before playing it
      if (!way) throw new Error(`Level ${state.level} cannot be solved: no way of sliding picks up every gem.`);
      if (way.length > state.par) throw new Error(`Level ${state.level} takes ${way.length} moves at best, but its par in tuning.json is ${state.par}: nobody could earn three stars.`);
      if (way.length > state.movesLeft) throw new Error(`Level ${state.level} takes ${way.length} moves at best, but only ${state.movesLeft} are allowed.`);
    }
    // a dead end, or too few moves left (only after somebody else has played): start the level again
    return { press: [way && way.length <= state.movesLeft ? way[0] : 'reset'] };
  },

  // tries to lose: wastes moves until the move limit ends the level. Undo and reset give moves back,
  // so it never presses those, and it never picks up the last gem
  lose(state) {
    if (state.busy) return {};
    const { board } = state;
    const all = (1 << board.gems.length) - 1;
    let last = '';
    for (const name of NAMES) {
      const to = slide(board, board.player.col, board.player.row, MOVES[name], 0);
      if (!to.cells) continue;
      if (to.mask !== all) return { press: [name] };
      last = name;
    }
    return last ? { press: [last] } : {};
  },
};
