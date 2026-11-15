/* global Phaser */
import { input } from '../kit/input.js';
import { assets } from '../kit/assets.js';
import { audio } from '../kit/audio.js';
import { ui } from '../kit/ui.js';
import { qa } from '../kit/qa.js';
import { tuning, save } from '../kit/tuning.js';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    assets.add(this, 'backdrop', 0, 0).setOrigin(0).setDepth(-10);
    ui.titleScreen(this, {
      title: tuning.title,
      tagline: tuning.tagline,
      how: [...tuning.how, input.describe()],
    });
    const best = save.get('best', 0);
    if (best) ui.text(this, ui.width - ui.margin, ui.margin, `BEST ${best}`, { align: 'right' });
    const y = ui.height * 0.46; // the free band of the title screen
    assets.add(this, 'hero', ui.width / 2 - 26, y, { play: assets.anim('hero', 'walk', 'E') });
    assets.add(this, 'spark', ui.width / 2 + 4, y - 6, { play: 'spin' });
    assets.add(this, 'spark', ui.width / 2 + 26, y - 6, { play: 'spin' });
    qa.expose(this, () => ({ screen: 'title' }));
  }

  update() {
    if (input.pressed('start') || input.pressed('dash')) {
      audio.sfx('confirm');
      this.scene.start('Play');
    }
  }
}
