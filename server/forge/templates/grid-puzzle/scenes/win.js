/* global Phaser */
import { input } from '../kit/input.js';
import { assets } from '../kit/assets.js';
import { audio } from '../kit/audio.js';
import { ui } from '../kit/ui.js';
import { qa } from '../kit/qa.js';
import { tuning } from '../kit/tuning.js';

// The win ending: the last level is cleared. Start plays the whole game again from level 1.
export class WinScene extends Phaser.Scene {
  constructor() {
    super('Win');
  }

  init(data) {
    this.result = { score: 0, stars: 0, best: 0, record: false, ...data };
  }

  create() {
    const r = this.result;
    assets.add(this, 'backdrop', 0, 0).setOrigin(0).setDepth(-10);
    const screen = ui.gameOverScreen(this, {
      title: 'ALL CLEAR!',
      accent: '#ffd23f',
      lines: [`SCORE ${r.score}`, r.record ? 'NEW BEST!' : `BEST ${r.best}`, `STARS ${r.stars} OF ${tuning.levels.length * 3}`],
      prompt: 'PRESS START TO PLAY AGAIN',
    });
    // the hero between two stars, in the band between the title and the score
    const top = screen[0].depth + 1; // above the dark panel of the screen
    const y = ui.height * 0.47;
    assets.add(this, 'star', ui.width / 2 - 26, y - 8, { depth: top });
    assets.add(this, 'hero', ui.width / 2, y, { depth: top, play: assets.anim('hero', 'idle', 'S') });
    assets.add(this, 'star', ui.width / 2 + 26, y - 8, { depth: top });
    this.wait = 400; // a short pause, so a press meant for the game does not skip the result
    qa.expose(this, () => ({ screen: 'win', score: r.score, best: r.best, stars: r.stars }));
  }

  update(time, delta) {
    if (this.wait > 0) this.wait -= delta; // counted from delta, not from the clock time: a replay then waits exactly as long
    else if (input.pressed('start')) {
      audio.sfx('confirm');
      this.scene.start('Play', { level: 1 }); // a new game: without this the last level and score would come back
    }
  }
}
