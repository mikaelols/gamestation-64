// Loads the drive's mods (plain classic scripts) into Node, as vikersund-gp/alpine/load.mjs does for the alpine ones.
// Each ends with `module.exports = ...` when there is a `module`; the town and the traffic ask `require` for the physics.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../../public/games/vikersund-gp/mods/', import.meta.url));

export function loadDrive() {
  const loaded = {};
  const req = (name) => {
    const f = name.replace(/^\.\//, '');
    if (!(f in loaded)) {
      const module = { exports: {} };
      new Function('module', 'exports', 'require', readFileSync(dir + f, 'utf8'))(module, module.exports, req);
      loaded[f] = module.exports;
    }
    return loaded[f];
  };
  const has = (f) => existsSync(dir + f);
  return {
    Phys: req('drive-physics.js'),
    Town: has('drive-town.js') ? req('drive-town.js') : null,
    Traffic: has('drive-traffic.js') ? req('drive-traffic.js') : null,
  };
}
