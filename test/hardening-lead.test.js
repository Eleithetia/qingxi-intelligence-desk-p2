import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { atomicWrite } from '../src/util.js';
import { mergeSignals } from '../src/merge.js';
import { detectChecks } from '../src/checks.js';
import { normalizeSignal } from '../src/sources/normalize.js';
import { parseGithub } from '../src/sources/adapters.js';

test('immutable atomic writes reject concurrent replacement', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-atomic-'));
  const file = path.join(root, 'same.json');
  const results = await Promise.allSettled([
    atomicWrite(file, 'first', { overwrite: false }),
    atomicWrite(file, 'second', { overwrite: false })
  ]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter((result) => result.status === 'rejected' && result.reason.code === 'IMMUTABLE_EXISTS').length, 1);
  assert.ok(['first', 'second'].includes(await fs.readFile(file, 'utf8')));
});

test('different GitHub releases do not collapse into one event', () => {
  const events = mergeSignals([
    { signal_id: 'v1', final_url: 'https://github.com/acme/repo/releases/tag/v1.0.0', source_url: 'https://github.com/acme/repo/releases/tag/v1.0.0', source_id: 'github', source_type: 'code', version: 'v1.0.0', page_title: 'Memory router release', published_at: '2026-11-01' },
    { signal_id: 'v2', final_url: 'https://github.com/acme/repo/releases/tag/v2.0.0', source_url: 'https://github.com/acme/repo/releases/tag/v2.0.0', source_id: 'github', source_type: 'code', version: 'v2.0.0', page_title: 'Memory router release', published_at: '2026-11-02' }
  ]);
  assert.equal(events.length, 2);
});

test('title similarity without dates does not bypass the merge window', () => {
  const events = mergeSignals([
    { signal_id: 'old', final_url: 'https://example.org/old', source_type: 'official', page_title: 'Neural interface benchmark' },
    { signal_id: 'new', final_url: 'https://example.org/new', source_type: 'official', page_title: 'Neural interface benchmark' }
  ]);
  assert.equal(events.length, 2);
});

test('checks use word boundaries and do not scan long body for concept history', () => {
  assert.deepEqual(detectChecks({ page_title: 'Thai food', summary: 'Recipe', body: 'A long body mentioning artificial intelligence.' }), []);
  assert.deepEqual(detectChecks({ page_title: 'Thai food', summary: 'Recipe', body: 'A long body mentioning a concept history.' }), []);
});

test('normalized signals expose source_id and failed signals have no content hash', () => {
  const ok = normalizeSignal({ source_url: 'https://example.org/a', source_id: 'rss-1', source_type: 'official', body: 'ok' });
  const failed = normalizeSignal({ source_url: 'https://example.org/fail', source_id: 'rss-1', source_type: 'official', fetch_status: 'failed', skip_reason: 'HTTP_ERROR', body: '' });
  assert.equal(ok.source_id, 'rss-1');
  assert.equal(failed.content_hash, null);
  assert.equal(failed.source_provenance.content_hash, null);
});

test('github releases are ordered newest-first for dedupe', () => {
  const body = JSON.stringify([
    { tag_name: 'v1.0.0', name: 'old', body: 'old release', html_url: 'https://github.com/acme/repo/releases/tag/v1.0.0', published_at: '2026-11-01T00:00:00Z' },
    { tag_name: 'v2.0.0', name: 'new', body: 'new release', html_url: 'https://github.com/acme/repo/releases/tag/v2.0.0', published_at: '2026-11-20T00:00:00Z' },
    { tag_name: 'v1.5.0', name: 'mid', body: 'mid release', html_url: 'https://github.com/acme/repo/releases/tag/v1.5.0', published_at: '2026-11-10T00:00:00Z' }
  ]);
  const signals = parseGithub({ raw_body: body, body, source_provenance: { publisher: 'GitHub' }, final_url: 'https://api.github.com/x' }, 'acme/repo');
  assert.equal(signals.length, 3);
  assert.equal(signals[0].version, 'v2.0.0');
  assert.equal(signals[1].version, 'v1.5.0');
  assert.equal(signals[2].version, 'v1.0.0');
});
