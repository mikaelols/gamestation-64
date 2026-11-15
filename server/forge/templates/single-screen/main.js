// Spark Sweep: the single-screen template. One arena, a hero that moves in 8 directions, things to
// collect and things to avoid. Every number is in tuning.json; every picture is in assets/manifest.json.
import { boot } from './kit/boot.js';
import { TitleScene } from './scenes/title.js';
import { PlayScene } from './scenes/play.js';
import { GameOverScene } from './scenes/gameover.js';

boot({
  title: 'Spark Sweep',
  width: 320,
  height: 180,
  art: 'pixel',
  background: '#0e1228',
  input: {
    moves: 8,
    actions: { dash: { keys: ['Space', 'KeyZ'], pad: 0, touch: 'A', label: 'Dash' } },
  },
  scenes: [TitleScene, PlayScene, GameOverScene],
});
