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
    ui.titleScreen(this, { title: tuning.title, tagline: tuning.tagline, how: [...tuning.how, input.describe()] });
    const best = save.get('best', 0);
    if (best) ui.text(this, ui.width - ui.margin, ui.margin, `BEST ${best}`, { align: 'right' });
    const y = ui.height * 0.48; // the free band of the title screen
    assets.add(this, 'warden', ui.width / 2 - 46, y, { play: assets.anim('warden', 'walk', 'E') });
    assets.add(this, 'hero', ui.width / 2 - 12, y, { play: assets.anim('hero', 'walk', 'E') });
    assets.add(this, 'parcel', ui.width / 2 + 16, y);
    assets.add(this, 'parcel', ui.width / 2 + 40, y);
    qa.expose(this, () => ({ screen: 'title' }));
  }

  update() {
    if (input.pressed('start')) {
      audio.sfx('confirm');
      this.scene.start('Play', { level: 1 }); // always say where to begin: the engine hands a scene its last data again
    }
  }
}
