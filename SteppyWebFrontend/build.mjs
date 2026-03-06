import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(rootDir, 'dist');

await mkdir(distDir, { recursive: true });

await build({
  entryPoints: [path.join(rootDir, 'src', 'main.tsx')],
  bundle: true,
  outfile: path.join(distDir, 'index.js'),
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  jsx: 'automatic',
  sourcemap: false,
  minify: true
});

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SteppyWeb</title>
  <link rel="stylesheet" href="./index.css" />
</head>
<body>
  <div id="root"></div>
  <script src="./index.js"></script>
</body>
</html>
`;

await writeFile(path.join(distDir, 'index.html'), html, 'utf8');
console.log('Built dist/index.html, dist/index.js, and dist/index.css (if emitted by esbuild)');
