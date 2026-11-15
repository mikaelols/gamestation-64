// Dusk Dash: the side-scroller template. A level seen from the side that scrolls as the hero runs,
// a hero with a proper jump (hero.js), stars to collect, walkers, spikes and pits to avoid, and a
// flag at the far end. Every number, and the level itself, is in tuning.json; every picture is in
// assets/manifest.json.
import { boot } from './kit/boot.js';
import { TitleScene } from './scenes/title.js';
import { PlayScene } from './scenes/play.js';
import { GameOverScene } from './scenes/gameover.js';

// The engine wants a gravity before tuning.json is read. The play scene sets the real one
// (player.gravity in tuning.json) when it starts, so change the number there, not here.
const GRAVITY = 900;

boot({
  title: 'Dusk Dash',
  width: 320,
  height: 180,
  art: 'pixel',
  background: '#0f1030',
  physics: { gravity: GRAVITY },
  input: {
    moves: 2,
    actions: { jump: { keys: ['Space', 'KeyZ', 'ArrowUp', 'KeyW'], pad: 0, touch: 'A', label: 'Jump' } },
  },
  scenes: [TitleScene, PlayScene, GameOverScene],
});
