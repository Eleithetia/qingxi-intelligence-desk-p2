import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '../../..');
const out = dir;
const files = [
  'config/sources.json', 'config/profile.md', 'config/rules.md', 'config/methodology.md',
  'src/config.js', 'src/hashing.js', 'src/index.js', 'src/merge.js', 'src/reviews.js', 'src/scoring/score.js', 'src/snapshot.js',
  'test/kimi-followup.test.js', 'test/review-publication.test.js', 'test/snapshot.test.js',
  'README.md', 'package.json',
  'reviews/round4-20261128/p3-source-expansion-proposal.md',
  'reviews/round6-20261128/kimi-validation-summary.md',
  'reviews/round6-20261128/lead-validation.md'
];
const manifest = [];
const sections = ['# Opus safe retry frozen material', '', '仅包含防御性数据完整性、审核状态机、合并和 P3 query-plan 资料；不含网络安全/地址解析/凭据/锁实现。', ''];
for (const rel of files) {
  const content = await fs.readFile(path.join(root, rel), 'utf8');
  const sha256 = crypto.createHash('sha256').update(content).digest('hex');
  manifest.push({ path: rel, bytes: Buffer.byteLength(content), sha256 });
  sections.push(`\n===== FILE: ${rel} =====\n`, content);
}
const material = sections.join('\n');
const createdAt = new Date().toISOString();
await fs.writeFile(path.join(out, 'material.md'), material);
await fs.writeFile(path.join(out, 'manifest.json'), JSON.stringify({ schema_version: 'qingxi.opus.safe-retry.v1', created_at: createdAt, file_count: manifest.length, files: manifest }, null, 2) + '\n');
await fs.writeFile(path.join(out, 'freeze.txt'), `created_at=${createdAt}\nfile_count=${manifest.length}\nmaterial_sha256=${crypto.createHash('sha256').update(material).digest('hex')}\n`);
console.log(JSON.stringify({ createdAt, fileCount: manifest.length, materialBytes: Buffer.byteLength(material) }, null, 2));
