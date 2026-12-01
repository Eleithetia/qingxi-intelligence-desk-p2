import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const envText = await fs.readFile('/root/.dsh/keys/claude.env', 'utf8');
const env = Object.fromEntries(envText.split(/\r?\n/).filter((line) => line && !line.startsWith('#')).map((line) => {
  const i = line.indexOf('=');
  return [line.slice(0, i), line.slice(i + 1).replace(/^['"]|['"]$/g, '')];
}));
const base = env.CLAUDE_BASE_URL.replace(/\/+$/, '');
const model = env.CLAUDE_MODEL_PREFER || 'claude-opus-5-5';
const task = await fs.readFile(path.join(dir, '../opus-safe-retry/task.md'), 'utf8');
const material = await fs.readFile(path.join(dir, '../opus-safe-retry/material.md'), 'utf8');
const freeze = await fs.readFile(path.join(dir, '../opus-safe-retry/freeze.txt'), 'utf8');
const partial = await fs.readFile(path.join(dir, 'drop/content.md'), 'utf8');
const system = '你是防御性数据完整性、审核状态机和研究 query-plan 编排的 Opus 工程负责人。不要调用外部网络，不要修改网络、地址解析、凭据或锁安全控制。上一轮回答因 max_tokens 在中途截断；现在只负责完成交接，不要复述已完成内容。';
const messages = [
  { role: 'user', content: `${task}\n\nFROZEN_MATERIAL_ID\n${freeze}\n\nFROZEN_MATERIAL\n${material}` },
  { role: 'assistant', content: partial },
  { role: 'user', content: '你的上一条回答在 JSON 的 residual_risks 中途截断，且没有 HANDOFF_COMPLETE。请从截断位置继续，补齐所有剩余 FILE/PATCH 内容、完整 manifest、测试说明，并以 HANDOFF_COMPLETE 结束。不要重复已经完整输出的文件；如果某个 FILE/PATCH 在截断处不完整，请从该文件的 FILE_BEGIN/PATCH_BEGIN 重新完整输出。只输出交接内容，不要解释。' }
];
const outDir = path.join(dir, 'continuation-drop');
await fs.mkdir(outDir, { recursive: true });
const startedAt = new Date().toISOString();
const response = await fetch(`${base}/messages`, {
  method: 'POST',
  headers: { 'x-api-key': env.CLAUDE_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
  body: JSON.stringify({ model, system, messages, max_tokens: 50000, thinking: { type: 'adaptive' }, output_config: { effort: 'low' }, stream: true }),
  signal: AbortSignal.timeout(60 * 60 * 1000)
});
if (!response.ok) {
  const text = await response.text();
  await fs.writeFile(path.join(outDir, 'error.txt'), text);
  throw new Error(`Opus HTTP ${response.status}`);
}
let buffer = '', content = '', raw = '', stopReason = null, usage = null;
for await (const chunk of Readable.fromWeb(response.body).setEncoding('utf8')) {
  raw += chunk; buffer += chunk;
  let index;
  while ((index = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, index).trim(); buffer = buffer.slice(index + 1);
    if (!line.startsWith('data:')) continue;
    const data = line.slice(5).trim(); if (!data || data === '[DONE]') continue;
    try {
      const event = JSON.parse(data);
      if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') content += event.delta.text || '';
      if (event.type === 'message_start') usage = event.message?.usage || usage;
      if (event.type === 'message_delta') { usage = event.usage || usage; stopReason = event.delta?.stop_reason || stopReason; }
    } catch {}
  }
}
await fs.writeFile(path.join(outDir, 'body.txt'), raw);
await fs.writeFile(path.join(outDir, 'content.md'), content);
await fs.writeFile(path.join(outDir, 'meta.json'), JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), model, status: response.status, ok: true, inputChars: messages.reduce((n, m) => n + m.content.length, 0), contentChars: content.length, stopReason, usage, handoff_complete: content.includes('HANDOFF_COMPLETE') }, null, 2));
console.log(JSON.stringify({ reviewer: 'opus-safe-retry-4-continuation', model, status: response.status, contentChars: content.length, stopReason, handoff_complete: content.includes('HANDOFF_COMPLETE'), outDir }, null, 2));
