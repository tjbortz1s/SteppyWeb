import { copyFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(scriptDir, '..');
const distDir = path.join(frontendRoot, 'dist');
const uiDir = path.resolve(frontendRoot, '..', 'SteppyWeb');

await mkdir(uiDir, { recursive: true });

await copyFile(path.join(distDir, 'index.html'), path.join(uiDir, 'index.html'));
await copyFile(path.join(distDir, 'index.js'), path.join(uiDir, 'index.js'));
try {
  await access(path.join(distDir, 'index.css'));
  await copyFile(path.join(distDir, 'index.css'), path.join(uiDir, 'index.css'));
} catch {
  // CSS file may not exist if no styles were imported.
}

console.log(`Copied build artifacts to ${uiDir}`);
