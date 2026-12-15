// probe.mjs <file.js> [w h] [query]: open the drive (stepped by hand) and run the file's body in the page; prints what it returns
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveDir } from '../../server/forge/runner/index.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = await import('playwright-core');
const [file, w = '1280', h = '720', q = ''] = process.argv.slice(2);
const server = await serveDir(process.env.VGP_PUBLIC || path.join(root, 'public')); // VGP_PUBLIC: another folder served, to compare versions
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`${server.url}/games/vikersund-gp/index.html${q}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__vgp?.drive?.run && window.__vgp?.game, null, { timeout: 60000 });
const out = await page.evaluate(new Function(`return (async () => {${fs.readFileSync(file, 'utf8')}})()`));
if (out && out.png) fs.writeFileSync(out.png, await page.screenshot());
// shots: [{ png, look: [px, py, pz, tx, ty, tz] }]: the camera put there and a picture taken of each
for (const sh of out?.shots || []) {
  await page.evaluate((l) => window.__vgp.drive.debug.look(l.slice(0, 3), l.slice(3)), sh.look);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
  fs.writeFileSync(sh.png, await page.screenshot());
}
if (out?.shots) delete out.shots;
console.log(typeof out === 'string' ? out : JSON.stringify(out, null, 1));
await browser.close();
await server.close();
