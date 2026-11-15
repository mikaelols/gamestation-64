/* global Phaser */
import { input } from '../kit/input.js';
import { assets } from '../kit/assets.js';
import { audio } from '../kit/audio.js';
import { ui } from '../kit/ui.js';
import { qa } from '../kit/qa.js';

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  init(data) {
    this.result = { score: 0, best: 0, level: 1, reason: 'GAME OVER', record: false, ...data };
  }

  create() {
    const r = this.result;
    assets.add(this, 'backdrop', 0, 0).setOrigin(0).setDepth(-10);
    ui.gameOverScreen(this, { title: r.reason, lines: [`SCORE ${r.score}`, `LEVEL ${r.level}`, r.record ? 'NEW BEST!' : `BEST ${r.best}`] });
    this.readyAt = this.time.now + 400; // a short pause, so a held key does not skip the result
    qa.expose(this, () => ({ screen: 'gameover', score: r.score, best: r.best }));
  }

  update(time) {
    if (time >= this.readyAt && input.pressed('start')) {
      audio.sfx('confirm');
      this.scene.start('Play', { level: 1 }); // a new game: without this the last level, score and lives would come back
    }
  }
}
