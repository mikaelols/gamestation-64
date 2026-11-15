// Glimmer Grove: the isometric template. A 2:1 map on one screen, a hero with 8 facings, things that
// hide and are hidden by depth, and creatures that roam. Numbers: tuning.json. Pictures: assets/manifest.json.
import { boot } from './kit/boot.js';
import { TitleScene } from './scenes/title.js';
import { PlayScene } from './scenes/play.js';
import { GameOverScene } from './scenes/gameover.js';

boot({
  title: 'Glimmer Grove',
  width: 640,
  height: 360,
  art: 'pixel',
  background: '#101a2c',
  input: { moves: 8, actions: {} },
  scenes: [TitleScene, PlayScene, GameOverScene],
});
