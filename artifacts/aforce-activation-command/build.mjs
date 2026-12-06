// Bundles src/app.js (+ @workspace/event-activation) into one self-contained
// dist/index.html for founder review. Usage: node build.mjs
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const r = await build({
  entryPoints: [resolve(here, 'src/app.js')], bundle: true, write: false, format: 'iife',
  target: 'es2020', minify: false, legalComments: 'none',
  alias: { '@workspace/event-activation': resolve(here, '../../lib/event-activation/src/index.ts') },
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync(resolve(here, 'src/index.html'), 'utf8').replace('/*__APP__*/', () => js);
mkdirSync(resolve(here, 'dist'), { recursive: true });
writeFileSync(resolve(here, 'dist/index.html'), html);
console.log('dist/index.html', (html.length / 1024).toFixed(0), 'KB');
