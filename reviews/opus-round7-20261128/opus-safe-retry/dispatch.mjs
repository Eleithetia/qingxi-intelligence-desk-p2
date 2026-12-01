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
if (!env.CLAUDE_API_KEY) throw new Error('CLAUDE_API_KEY missing');
const base = (env.CLAUDE_BASE_URL || '').replace(/\/+$/, '');
if (!base) throw new Error('CLAUDE_BASE_URL missing');
const model = env.CLAUDE_MODEL_PREFER || 'claude-opus-5-5';
const task = await fs.readFile(path.join(dir, 'task.md'), 'utf8');
const material = await fs.readFile(path.join(dir, 'material.md'), 'utf8');
const freeze = await fs.readFile(path.join(dir, 'freeze.txt'), 'utf8');
const system = '你是负责防御性数据完整性、审核状态机和研究 query-plan 编排的 Opus 工程负责人。不要调用外部网络，不要修改或讨论网络/地址解析/凭据/锁安全控制。必须按任务交接协议返回完整文件或 unified diff，以 HANDOFF_COMPLETE 结束；不要声称未经 Lead 回归的 PASS。';
const user = `${task}\n\n## FROZEN_MATERIAL_ID\n${freeze}\n\n## FROZEN_MATERIAL\n${material}`;
const messages = [{ role: 'user', content: user }];
const outDir = path.join(dir, 'drop');
await fs.mkdir(outDir, { recursive: true });
await fs.writeFile(path.join(outDir, 'messages.json'), JSON.stringify({ system, messages }, null, 2));
const startedAt = new Date().toISOString();
let lastError = null;
for (let attempt = 1; attempt <= 2; attempt += 1) {
  try {
    const response = await fetch(`${base}/messages`, {
      method: 'POST',
      headers: { 'x-api-key': env.CLAUDE_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, system, messages, max_tokens: 64000, thinking: { type: 'adaptive' }, stream: true }),
      signal: AbortSignal.timeout(60 * 60 * 1000)
    });
    if (!response.ok) {
      const text = await response.text();
      await fs.writeFile(path.join(outDir, `error-attempt-${attempt}.txt`), text);
      lastError = new Error(`Opus HTTP ${response.status}`);
      continue;
    }
    let raw = '', content = '', thinking = '', buffer = '', usage = null, stopReason = null;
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
          if (event.type === 'content_block_delta' && event.delta?.type === 'thinking_delta') thinking += event.delta.thinking || '';
          if (event.type === 'message_start') usage = event.message?.usage || usage;
          if (event.type === 'message_delta') { usage = event.usage || usage; stopReason = event.delta?.stop_reason || stopReason; }
        } catch {}
      }
    }
    await fs.writeFile(path.join(outDir, 'body.txt'), raw);
    await fs.writeFile(path.join(outDir, 'content.md'), content);
    await fs.writeFile(path.join(outDir, 'thinking.md'), thinking);
    await fs.writeFile(path.join(outDir, 'meta.json'), JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), attempt, model, status: response.status, ok: true, inputChars: user.length, contentChars: content.length, thinkingChars: thinking.length, stopReason, usage, handoff_complete: content.includes('HANDOFF_COMPLETE') }, null, 2));
    console.log(JSON.stringify({ reviewer: 'opus-safe-retry', model, status: response.status, attempt, contentChars: content.length, stopReason, handoff_complete: content.includes('HANDOFF_COMPLETE'), outDir }, null, 2));
    process.exit(0);
  } catch (error) {
    lastError = error;
    await fs.writeFile(path.join(outDir, `error-attempt-${attempt}.txt`), String(error?.stack || error));
  }
}
await fs.writeFile(path.join(outDir, 'meta.json'), JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), model, ok: false, inputChars: user.length, error: String(lastError?.stack || lastError) }, null, 2));
throw lastError || new Error('Opus request failed');
