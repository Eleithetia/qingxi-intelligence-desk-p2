import { promises as fs } from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const dir = decodeURIComponent(here);
const root = path.resolve(dir, '../..');
const envText = await fs.readFile('/root/.dsh/keys/kimi.env', 'utf8');
const env = Object.fromEntries(envText.split(/\r?\n/).filter((line) => line && !line.startsWith('#')).map((line) => {
  const i = line.indexOf('=');
  return [line.slice(0, i), line.slice(i + 1).replace(/^['"]|['"]$/g, '')];
}));
if (!env.KIMI_API_KEY) throw new Error('KIMI_API_KEY missing');
const base = (env.KIMI_BASE_URL || 'https://api.moonshot.cn/v1').replace(/\/+$/, '');
const model = env.KIMI_MODEL_PREFER || 'kimi-k3.1-pro-highspeed';
const prompt = await fs.readFile(path.join(dir, 'audit-prompt.md'), 'utf8');
const material = await fs.readFile(path.join(dir, 'frozen-material.md'), 'utf8');
const freeze = await fs.readFile(path.join(dir, 'freeze.txt'), 'utf8');
const system = '你是独立的安全与工程审计员。你必须依据用户消息中的冻结材料完成审计，不写代码，不替实现方辩护，不调用外部网络，不编造测试结果。输出严格按任务要求的字段。';
const user = `${prompt}\n\n## FROZEN_MATERIAL_ID\n${freeze}\n\n## FROZEN_MATERIAL\n${material}`;
const messages = [{ role: 'system', content: system }, { role: 'user', content: user }];
const outDir = path.join(dir, 'kimi');
await fs.mkdir(outDir, { recursive: true });
await fs.writeFile(path.join(outDir, 'messages.json'), JSON.stringify(messages, null, 2));
const startedAt = new Date().toISOString();
const response = await fetch(`${base}/chat/completions`, {
  method: 'POST',
  headers: { authorization: `Bearer ${env.KIMI_API_KEY}`, 'content-type': 'application/json' },
  body: JSON.stringify({ model, messages, stream: true, stream_options: { include_usage: true }, max_tokens: 40000 }),
  signal: AbortSignal.timeout(35 * 60 * 1000),
});
const raw = await response.text();
await fs.writeFile(path.join(outDir, 'body.txt'), raw);
if (!response.ok) {
  await fs.writeFile(path.join(outDir, 'meta.json'), JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), model, status: response.status, ok: false, inputChars: user.length }, null, 2));
  throw new Error(`Kimi HTTP ${response.status}`);
}
let content = '';
let reasoning = '';
let usage = null;
let finish = null;
for (const line of raw.split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) continue;
  const data = trimmed.slice(5).trim();
  if (!data || data === '[DONE]') continue;
  try {
    const json = JSON.parse(data);
    if (json.usage) usage = json.usage;
    const delta = json.choices?.[0]?.delta || {};
    if (delta.content) content += delta.content;
    if (delta.reasoning_content) reasoning += delta.reasoning_content;
    if (json.choices?.[0]?.finish_reason) finish = json.choices[0].finish_reason;
  } catch {}
}
await fs.writeFile(path.join(outDir, 'content.md'), content);
await fs.writeFile(path.join(outDir, 'reasoning.md'), reasoning);
await fs.writeFile(path.join(outDir, 'meta.json'), JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), model, status: response.status, ok: true, inputChars: user.length, contentChars: content.length, reasoningChars: reasoning.length, finish, usage }, null, 2));
console.log(JSON.stringify({ reviewer: 'kimi', model, status: response.status, contentChars: content.length, reasoningChars: reasoning.length, outDir }, null, 2));
