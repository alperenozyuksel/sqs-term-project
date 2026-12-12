import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git'].includes(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/\.(mjs|js)$/.test(path)) {
      const result = path.includes('public')
        ? spawnSync(process.execPath, ['--input-type=module', '--check'], {
            input: readFileSync(path),
            stdio: ['pipe', 'inherit', 'inherit'],
          })
        : spawnSync(process.execPath, ['--check', path], { stdio: 'inherit' });
      if (result.status !== 0) process.exit(1);
    }
  }
}
walk('.');
console.log('JavaScript sözdizimi kontrolleri başarılı.');
