import {readdirSync, readFileSync} from 'node:fs';
import {dirname, join, relative, resolve, sep} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const ignored = new Set(['node_modules', 'coverage']);
function check(file) {
  const result = spawnSync(process.execPath, ['--check', file], {stdio:'inherit'});
  if (result.status !== 0) process.exitCode = 1;
  // A game may use its own files and shared code. Shared runtime may not depend on a game.
  const owner = path => path.startsWith('games/') ? path.split('/')[1] : undefined;
  const source = relative(root, file).split(sep).join('/');
  if (source === 'server.js' || source.startsWith('test/')) return;
  const imports = /\b(?:from\s*|import\s*(?:\(\s*)?)['"](\.[^'"]+)['"]/g;
  for (const [,specifier] of readFileSync(file, 'utf8').matchAll(imports)) {
    const target = relative(root, resolve(dirname(file), specifier)).split(sep).join('/');
    if ((owner(target) && owner(target) !== owner(source)) || (owner(source) && target === 'server.js')) {
      console.error(`Зависимость между играми: ${source} → ${target}`);
      process.exitCode = 1;
    }
  }
}

function walk(dir) {
  for (const entry of readdirSync(dir, {withFileTypes:true})) {
    if (entry.name.startsWith('.') || ignored.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.isFile() && /\.(?:m?js|cjs)$/.test(entry.name)) check(path);
  }
}
walk(root);
