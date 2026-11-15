// Hedge Hustle: the top-down template. A walled garden that is bigger than the screen, a camera that
// follows the hero, hedges that block the way and wardens that patrol. The maps and every number are
// in tuning.json; every picture is in assets/manifest.json.
import { boot } from './kit/boot.js';
import { TitleScene } from './scenes/title.js';
import { PlayScene } from './scenes/play.js';
import { GameOverScene } from './scenes/gameover.js';

boot({
  title: 'Hedge Hustle',
  width: 320,
  height: 180,
  art: 'pixel',
  background: '#0f1a17',
  input: { moves: 8, actions: {} },
  scenes: [TitleScene, PlayScene, GameOverScene],
});
