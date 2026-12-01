import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const first = await fs.readFile(path.join(here, 'drop/content.md'), 'utf8');
const continuation = await fs.readFile(path.join(here, 'continuation-drop/content.md'), 'utf8');
const cut = first.indexOf('  "residual_risks": [');
const start = continuation.indexOf('  "residual_risks": [');
const close = continuation.indexOf('\n}\n```', start);
if (cut < 0 || start < 0 || close < 0) throw new Error('incomplete Opus handoff markers');
const handoff = JSON.parse(first.slice(0, cut) + continuation.slice(start, close) + '\n}\n');
const out = path.join(here, 'recovered');
await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(out, { recursive: true });
for (const [index, file] of handoff.files.entries()) {
  const safePath = path.normalize(file.path);
  if (safePath.startsWith('..') || path.isAbsolute(safePath)) throw new Error(`unsafe path: ${file.path}`);
  const dest = path.join(out, `${String(index + 1).padStart(2, '0')}-${safePath.replaceAll('/', '__')}.${file.kind === 'patch' ? 'patch' : 'file'}`);
  await fs.writeFile(dest, file.content, 'utf8');
}
await fs.writeFile(path.join(out, 'handoff.json'), JSON.stringify(handoff, null, 2));
console.log(JSON.stringify({ out, files: handoff.files.map(({ path, kind }) => ({ path, kind })), tests: handoff.tests }, null, 2));
