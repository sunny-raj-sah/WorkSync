// Bundles tests/ui.test.mjs with esbuild (JSX + Vite's import.meta.env) and runs it in Node + jsdom.
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'tests', '.ui.bundle.mjs');
await build({
  entryPoints: [path.join(root, 'tests', 'ui.test.mjs')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error',
  jsx: 'automatic', loader: { '.js': 'jsx' }, define: { 'import.meta.env': '{}' }, external: ['jsdom'],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
});
const r = spawnSync(process.execPath, [out], { stdio: 'inherit', cwd: root });
process.exit(r.status ?? 1);
