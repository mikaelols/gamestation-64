/* global Phaser */
import { input } from '../kit/input.js';
import { assets } from '../kit/assets.js';
import { audio } from '../kit/audio.js';
import { ui } from '../kit/ui.js';
import { qa } from '../kit/qa.js';
import { tuning } from '../kit/tuning.js';

// The lose ending: a level ran out of moves. The player tries that level again and keeps the score
// and the stars from the levels before it.
export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  init(data) {
    this.result = { reason: 'OUT OF MOVES', level: 1, score: 0, stars: 0, ...data };
  }

  create() {
    const r = this.result;
    assets.add(this, 'backdrop', 0, 0).setOrigin(0).setDepth(-10);
    ui.gameOverScreen(this, {
      title: r.reason,
      lines: [`LEVEL ${r.level} OF ${tuning.levels.length}`, `SCORE ${r.score}`],
      prompt: 'PRESS START TO TRY AGAIN',
    });
    this.wait = 400; // a short pause, so a press meant for the game does not skip the result
    qa.expose(this, () => ({ screen: 'gameover', score: r.score, level: r.level }));
  }

  update(time, delta) {
    if (this.wait > 0) this.wait -= delta; // counted from delta, not from the clock time: a replay then waits exactly as long
    else if (input.pressed('start')) {
      const r = this.result;
      audio.sfx('confirm');
      this.scene.start('Play', { level: r.level, score: r.score, stars: r.stars });
    }
  }
}
