import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'reviews', 'opus-round7-20261128');
const relFiles = [];
const includeDirs = ['config', 'src', 'test'];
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
for (const file of [
  'reviews/round4-20261128/p3-source-expansion-proposal.md',
  'reviews/round4-20261128/kimi-validation-summary.md',
  'reviews/round4-20261128/lead-validation.md',
  'reviews/round5-20261128/kimi-round5/content.md',
  'reviews/round5-20261128/lead-validation.md',
  'reviews/round6-20261128/kimi-round6/content.md',
  'reviews/round6-20261128/kimi-validation-summary.md',
  'reviews/round6-20261128/lead-validation.md',
  'reviews/opus-round7-20261128/opus-task-round7.md',
  'reviews/opus-round7-20261128/handoff-contract.md'
]) relFiles.push(file);

const unique = [...new Set(relFiles)].sort((a, b) => a.localeCompare(b));
const manifest = [];
const sections = [
  '# 晴汐情报台 P2/P3 current implementation material — Opus Round 7',
  '',
  '冻结说明：本材料从当前工作树同一时刻读取，包含 config/src/test、Kimi Round6 打回原文与 P3 设计要求；不包含 data/、临时 replay root、API 凭据或运行时锁文件。Opus 只使用它完成修订交接，不把冻结材料视为实现授权。',
  ''
];
for (const rel of unique) {
  const abs = path.join(root, rel);
  const content = await fs.readFile(abs, 'utf8');
  const hash = crypto.createHash('sha256').update(content).digest('hex');
  manifest.push({ path: rel, bytes: Buffer.byteLength(content), sha256: hash });
  sections.push(`\n===== FILE: ${rel} =====\n`);
  sections.push(content);
}
const material = sections.join('\n');
const createdAt = new Date().toISOString();
await fs.mkdir(out, { recursive: true });
await fs.writeFile(path.join(out, 'material-manifest-opus.json'), JSON.stringify({ schema_version: 'qingxi.p2p3.implementation-material.round7.v1', created_at: createdAt, file_count: manifest.length, files: manifest }, null, 2) + '\n');
await fs.writeFile(path.join(out, 'frozen-material-opus.md'), material);
await fs.writeFile(path.join(out, 'freeze-opus.txt'), `created_at=${createdAt}\nfile_count=${manifest.length}\nmaterial_sha256=${crypto.createHash('sha256').update(material).digest('hex')}\n`);
console.log(JSON.stringify({ createdAt, fileCount: manifest.length, materialBytes: Buffer.byteLength(material), out }, null, 2));
