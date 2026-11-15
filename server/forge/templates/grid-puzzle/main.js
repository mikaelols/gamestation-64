// Frost Glide: the grid-puzzle template. A board of cells and one press per move: the hero slides
// until a wall or a rock stops it and sweeps up the gems on the way. The levels and every number are
// in tuning.json; every picture is in assets/manifest.json.
import { boot } from './kit/boot.js';
import { TitleScene } from './scenes/title.js';
import { PlayScene } from './scenes/play.js';
import { GameOverScene } from './scenes/gameover.js';
import { WinScene } from './scenes/win.js';

boot({
  title: 'Frost Glide',
  width: 320,
  height: 180,
  art: 'pixel',
  background: '#0a1226',
  input: {
    moves: 4,
    actions: {
      undo: { keys: ['KeyZ', 'Backspace'], pad: 1, touch: 'A', label: 'Undo' },
      reset: { keys: ['KeyR'], pad: 3, touch: 'B', label: 'Reset' },
    },
  },
  scenes: [TitleScene, PlayScene, GameOverScene, WinScene],
});
