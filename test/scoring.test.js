import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseScoreResponse, scoreCandidate } from '../src/scoring/score.js';
import { buildBlindInput, buildBlindPrompt } from '../src/scoring/prompt.js';
import { readBudget, reserveBudget, settleBudget } from '../src/scoring/budget.js';

const candidate = { candidate_id: 'c1', published_at: '2026-11-27', page_title: 'A title', summary: 'A summary', source_url: 'https://secret.example', source_rating: 'S', old_score: 100, tags: ['secret'] };

test('score response parser repairs fences and trailing comma but enforces contract', () => {
  assert.equal(parseScoreResponse('```json\n{"score": 91,}\n```'), 91);
  assert.throws(() => parseScoreResponse('{"score": 91, "reason":"leak"}'));
  assert.throws(() => parseScoreResponse('{"score": 101}'));
});

test('blind input excludes provenance, old scores, thresholds, and tags', () => {
  const input = buildBlindInput(candidate);
  assert.deepEqual(Object.keys(input).sort(), ['published_at', 'summary', 'title']);
  const prompt = buildBlindPrompt(candidate, '# rubric');
  assert.equal(prompt.includes('secret.example'), false);
  assert.equal(prompt.includes('secret'), false);
  assert.equal(prompt.includes('old_score'), false);
});

test('missing LLM is explicit and does not call budget', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-'));
  const result = await scoreCandidate(candidate, { root, rubricText: '# rubric', client: { state: 'missing' } });
  assert.equal(result.llm_state, 'missing');
  assert.equal(result.skip_reason, 'LLM_KEY_MISSING');
  assert.equal((await readBudget(root)).reserved, 0);
});

test('double sampling reserves two calls before transport and averages', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-'));
  const seen = [];
  const result = await scoreCandidate(candidate, { root, rubricText: '# rubric', promptVersion: 'rubric-v1', promptTemplateVersion: 'template-v1', client: { state: 'available', score: async (input, prompt) => { seen.push({ input, prompt }); return seen.length === 1 ? 90 : 92; } } });
  assert.equal(result.score, 91);
  assert.equal(result.prompt_version, 'rubric-v1');
  assert.equal(result.prompt_template_version, 'template-v1');
  assert.equal(result.sample_scores.length, 2);
  assert.equal((await readBudget(root)).reserved, 2);
  assert.equal(seen[0].input.source_url, undefined);
});

test('a failed sample keeps score_failed as the skip reason', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-'));
  const error = Object.assign(new Error('transport failed'), { code: 'LLM_TRANSPORT_FAILED' });
  const result = await scoreCandidate(candidate, { root, rubricText: '# rubric', promptVersion: 'rubric-v1', promptTemplateVersion: 'template-v1', client: { state: 'available', score: async () => { throw error; } } });
  assert.equal(result.score_failed, true);
  assert.equal(result.skip_reason, 'score_failed');
  assert.equal(result.score_skip_reason, null);
  assert.equal(result.prompt_template_version, 'template-v1');
});

test('budget rollover preserves an open reservation token across midnight', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-'));
  const token = 'reservation-cross-midnight';
  await fs.writeFile(path.join(root, 'budget.json'), JSON.stringify({
    schema_version: 'p2.budget.v1', date: '2000-01-01', limit: 40, reserved: 1, consumed: 0, available: 39,
    reservations: { [token]: { count: 1, reserved_at: '2000-01-01T23:59:59.000Z', reservation_date: '2000-01-01', status: 'reserved' } }, events: []
  }));
  const state = await readBudget(root);
  assert.equal(state.reservations[token].status, 'reserved');
  assert.equal(state.reserved, 0);
  const settled = await settleBudget(root, token, 'completed');
  assert.equal(settled.reservations[token].status, 'settled');
  assert.equal(settled.consumed, 0);
});

function reserveInChild(root, count) {
  const budgetModule = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/scoring/budget.js')).href;
  const script = `import { reserveBudget } from ${JSON.stringify(budgetModule)};\nconst root = ${JSON.stringify(root)};\nfor (let i = 0; i < ${count}; i += 1) await reserveBudget(root, 1, { limit: 40 });`;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? resolve() : reject(new Error(`child exited ${code || signal}: ${stderr}`)));
  });
}

test('budget file lock serializes competing processes without lost reservations', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-race-'));
  await Promise.all([reserveInChild(root, 8), reserveInChild(root, 8), reserveInChild(root, 8)]);
  const state = await readBudget(root, { limit: 40 });
  assert.equal(state.reserved, 24);
  assert.equal(Object.keys(state.reservations).length, 24);
});

test('stale-lock recovery checks ownership and never removes a live owner lock', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-budget-lock-'));
  const lock = path.join(root, 'budget.json.lock');
  await fs.mkdir(lock);
  await fs.writeFile(path.join(lock, 'owner.json'), JSON.stringify({ token: 'live-owner', pid: process.pid, heartbeat_at: '2000-01-01T00:00:00.000Z' }));
  await fs.utimes(lock, new Date(0), new Date(0));
  await assert.rejects(reserveBudget(root, 1, { limit: 40, lockWaitMs: 30, lockStaleMs: 1 }), { code: 'BUDGET_LOCK_TIMEOUT' });
  assert.equal(JSON.parse(await fs.readFile(path.join(lock, 'owner.json'), 'utf8')).token, 'live-owner');
  await fs.rm(lock, { recursive: true, force: true });

  await fs.mkdir(lock);
  await fs.writeFile(path.join(lock, 'owner.json'), JSON.stringify({ token: 'dead-owner', pid: 999999999, heartbeat_at: '2000-01-01T00:00:00.000Z' }));
  await fs.utimes(lock, new Date(0), new Date(0));
  const result = await reserveBudget(root, 1, { limit: 40, lockWaitMs: 100, lockStaleMs: 1 });
  assert.equal(result.ok, true);
});
