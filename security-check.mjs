import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const skip = new Set(['.git', 'node_modules', 'data']);
const patterns = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}\b/,
  /\bvhaat_[A-Za-z0-9_-]{20,}\b/,
  /\bsk-[A-Za-z0-9]{30,}\b/,
];
let failed = false,
  files = 0;
function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(?:mjs|js|html|css|json|md|ya?ml|ps1)$/.test(e.name)) {
      files++;
      const text = readFileSync(p, 'utf8');
      if (patterns.some((re) => re.test(text))) {
        console.error('Possible credential in ' + p);
        failed = true;
      }
      if (p.includes('public') && (/\beval\s*\(/.test(text) || /\bnew Function\s*\(/.test(text))) {
        console.error('Dynamic code evaluation in ' + p);
        failed = true;
      }
    }
  }
}
walk(fileURLToPath(new URL('.', import.meta.url)));
console.log(
  `${files} source files checked. Basic credential/dynamic-code scan: ${failed ? 'FAIL' : 'PASS'}. This is not a comprehensive security audit.`,
);
if (failed) process.exit(1);
