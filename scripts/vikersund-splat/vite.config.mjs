// Builds the splat spike add-on for Vikersund GP (see addon.ts) into the game's folder:
//
//   npx vite build --config scripts/vikersund-splat/vite.config.mjs
//
// The renderer itself is not copied here: it is read from the Globe Courier project next door
// ("Flight delivery game/src/splat"), so there is one copy of that code. three.js comes from this repo.
import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const splatSrc = path.resolve(repo, '../Flight delivery game/src/splat');

export default defineConfig({
  root: here,
  publicDir: false,
  resolve: {
    alias: {
      '@splat': splatSrc,
      three: path.resolve(repo, 'node_modules/three'),
    },
    dedupe: ['three'],
  },
  build: {
    target: 'es2022',
    outDir: path.resolve(repo, 'public/games/monsterhoppet/assets'),
    emptyOutDir: false,
    lib: { entry: path.resolve(here, 'addon.ts'), formats: ['es'], fileName: () => 'splat-addon.js' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
