import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { appendRaw } from '../src/store.js';
import { normalizeSignal } from '../src/sources/normalize.js';

test('raw store is append-only and updates source provenance references', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-raw-'));
  const signal = normalizeSignal({ source_url: 'https://example.com/item', source_id: 'fixture', source_type: 'official', body: 'same body' });
  const first = await appendRaw(root, signal, signal.body);
  const second = await appendRaw(root, signal, signal.body);
  assert.notEqual(first.raw_id, second.raw_id);
  assert.equal(first.source_provenance.raw_ref, first.raw_ref);
  assert.equal(first.source_provenance.text_ref, first.text_ref);
  assert.equal((await fs.readdir(path.join(root, 'data', 'raw'))).length, 4);
});

test('raw store recomputes supplied content and text hashes', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-raw-hash-'));
  const stored = await appendRaw(root, { source_url: 'https://example.com/item', fetch_status: 'ok', raw_body: 'actual', text_body: 'extracted', content_hash: 'attacker', text_hash: 'attacker-text' });
  assert.notEqual(stored.content_hash, 'attacker');
  assert.notEqual(stored.text_hash, 'attacker-text');
});
