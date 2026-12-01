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
const task = await fs.readFile(path.join(dir, 'opus-task-round7.md'), 'utf8');
const contract = await fs.readFile(path.join(dir, 'handoff-contract.md'), 'utf8');
const material = await fs.readFile(path.join(dir, 'frozen-material-opus.md'), 'utf8');
const freeze = await fs.readFile(path.join(dir, 'freeze-opus.txt'), 'utf8');
const system = '你是负责实现和文件交接的 Opus 工程负责人。必须依据冻结材料完成用户要求的修订；不要调用外部网络，不要编造测试结果，不要声称未经 Lead 独立回归的 PASS。你不能直接写宿主文件，必须按交接协议在回复中返回完整文件或可应用 unified diff，并以 HANDOFF_COMPLETE 结束。';
const user = `${task}\n\n## HANDOFF_CONTRACT\n${contract}\n\n## FROZEN_MATERIAL_ID\n${freeze}\n\n## FROZEN_MATERIAL\n${material}`;
const messages = [{ role: 'user', content: user }];
const outDir = path.join(dir, 'opus-drop');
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
    let raw = '';
    let content = '';
    let thinking = '';
    let usage = null;
    let stopReason = null;
    let buffer = '';
    for await (const chunk of Readable.fromWeb(response.body).setEncoding('utf8')) {
      raw += chunk;
      buffer += chunk;
      let index;
      while ((index = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, index).trim();
        buffer = buffer.slice(index + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        try {
          const event = JSON.parse(data);
          if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') content += event.delta.text || '';
          if (event.type === 'content_block_delta' && event.delta?.type === 'thinking_delta') thinking += event.delta.thinking || '';
          if (event.type === 'message_start') usage = event.message?.usage || usage;
          if (event.type === 'message_delta') { usage = event.usage || usage; stopReason = event.delta?.stop_reason || stopReason; }
        } catch {}
      }
    }
    if (buffer.trim().startsWith('data:')) {
      try {
        const event = JSON.parse(buffer.trim().slice(5).trim());
        if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') content += event.delta.text || '';
        if (event.type === 'message_delta') { usage = event.usage || usage; stopReason = event.delta?.stop_reason || stopReason; }
      } catch {}
    }
    await fs.writeFile(path.join(outDir, 'body.txt'), raw);
    await fs.writeFile(path.join(outDir, 'content.md'), content);
    await fs.writeFile(path.join(outDir, 'thinking.md'), thinking);
    await fs.writeFile(path.join(outDir, 'meta.json'), JSON.stringify({
      startedAt, finishedAt: new Date().toISOString(), attempt, model, status: response.status, ok: true,
      inputChars: user.length, contentChars: content.length, thinkingChars: thinking.length, stopReason, usage,
      handoff_complete: content.includes('HANDOFF_COMPLETE'), max_tokens: 64000, thinking: { type: 'adaptive' }, stream: true
    }, null, 2));
    console.log(JSON.stringify({ reviewer: 'opus-implementer', model, status: response.status, attempt, contentChars: content.length, thinkingChars: thinking.length, stopReason, handoff_complete: content.includes('HANDOFF_COMPLETE'), outDir }, null, 2));
    process.exit(0);
  } catch (error) {
    lastError = error;
    await fs.writeFile(path.join(outDir, `error-attempt-${attempt}.txt`), String(error?.stack || error));
  }
}
await fs.writeFile(path.join(outDir, 'meta.json'), JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), model, ok: false, inputChars: user.length, error: String(lastError?.stack || lastError), max_tokens: 64000, thinking: { type: 'adaptive' }, stream: true }, null, 2));
throw lastError || new Error('Opus request failed');
