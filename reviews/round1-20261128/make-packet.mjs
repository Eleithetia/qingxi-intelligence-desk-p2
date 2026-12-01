import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(decodeURIComponent(new URL('../..', import.meta.url).pathname));
const out = path.join(root, 'reviews', 'round1-20261128');
const relFiles = [];
const includeDirs = ['config', 'src', 'test', 'data'];
const includeFiles = ['README.md', 'package.json', 'gpt-任务书-P2实现-20261126.md'];

async function walk(rel) {
  const abs = path.join(root, rel);
  let entries = [];
  try { entries = await fs.readdir(abs, { withFileTypes: true }); } catch { return; }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const child = path.join(rel, entry.name);
    if (entry.isDirectory()) await walk(child);
    else if (entry.isFile()) relFiles.push(child);
  }
}
for (const file of includeFiles) relFiles.push(file);
for (const dir of includeDirs) await walk(dir);
for (const file of ['reviews/local-20261128/run.json', 'reviews/local-20261128/brief.md', 'reviews/local-20261128/status.json']) relFiles.push(file);
const unique = [...new Set(relFiles)].sort((a, b) => a.localeCompare(b));
const manifest = [];
const sections = [
  '# 晴汐情报台 P2 frozen audit material',
  '',
  '冻结说明：以下材料在同一生成时刻读取，Kimi 与 Claude Opus 收到完全相同的 material 文件与审计问题。该材料只用于独立审计，不是实现授权。',
  '',
];
for (const rel of unique) {
  const abs = path.join(root, rel);
  const content = await fs.readFile(abs, 'utf8');
  const hash = crypto.createHash('sha256').update(content).digest('hex');
  manifest.push({ path: rel, bytes: Buffer.byteLength(content), sha256: hash });
  sections.push(`\n===== FILE: ${rel} =====\n`);
  sections.push(content);
}
const createdAt = new Date().toISOString();
await fs.mkdir(out, { recursive: true });
await fs.writeFile(path.join(out, 'material-manifest.json'), JSON.stringify({ schema_version: 'qingxi.p2.audit-material.v1', created_at: createdAt, file_count: manifest.length, files: manifest }, null, 2) + '\n');
await fs.writeFile(path.join(out, 'frozen-material.md'), sections.join('\n'));
await fs.writeFile(path.join(out, 'freeze.txt'), `created_at=${createdAt}\nfile_count=${manifest.length}\nmaterial_sha256=${crypto.createHash('sha256').update(sections.join('\\n')).digest('hex')}\n`);
console.log(JSON.stringify({ createdAt, fileCount: manifest.length, materialBytes: Buffer.byteLength(sections.join('\n')), out }, null, 2));
