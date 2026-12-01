import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initStore, appendJson } from '../src/store.js';
import { recordReview } from '../src/reviews.js';
import { publishSnapshot, readCurrentSnapshot } from '../src/snapshot.js';
import { computeEntryHash } from '../src/hashing.js';

test('only reviewed candidates publish and merged events produce one item', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-snapshot-')); await initStore(root);
  const candidates = [
    { candidate_id: 'paper', signal_id: 'paper', page_title: 'Same', summary: 'paper', source_ref: 'https://arxiv.org/abs/2501.12345', source_url: 'https://arxiv.org/abs/2501.12345', final_url: 'https://arxiv.org/abs/2501.12345', fetch_status: 'ok', score: 80 },
    { candidate_id: 'code', signal_id: 'code', page_title: 'Same', summary: 'code', source_ref: 'https://github.com/a/b', source_url: 'https://github.com/a/b', final_url: 'https://github.com/a/b', fetch_status: 'ok', score: 79 },
    { candidate_id: 'unreviewed', signal_id: 'unreviewed', page_title: 'No', summary: 'no', source_ref: 'https://example.org/no', source_url: 'https://example.org/no', final_url: 'https://example.org/no', fetch_status: 'ok', score: 10 }
  ].map((candidate) => {
    const entryHash = computeEntryHash(candidate);
    return { ...candidate, entry_hash: entryHash, candidate_hash: entryHash };
  });
  const binding = { schema_version: 'p2.review-binding.v1', run_id: 'r1', config_hash: 'c', prompt_version: 'p', prompt_template_version: 'pt', require_entry_hash: true, require_candidate_hash: true };
  await recordReview(root, { candidate_id: 'paper', decision: 'approve', reviewed_by: 'tester', run_id: 'r1', config_hash: 'c', prompt_version: 'p', prompt_template_version: 'pt', candidate_hash: candidates[0].entry_hash });
  await recordReview(root, { candidate_id: 'code', decision: 'approve', reviewed_by: 'tester', run_id: 'r1', config_hash: 'c', prompt_version: 'p', prompt_template_version: 'pt', candidate_hash: candidates[1].entry_hash });
  await appendJson(root, 'evidence', {
    event_id: 'e1', run_id: 'r1', independence_group: 'ind_1',
    members: candidates.slice(0, 2).map(({ candidate_id, signal_id }) => ({ candidate_id, signal_id }))
  }, 'evidence');
  const result = await publishSnapshot(root, { runManifest: { run_id: 'r1', config_hash: 'c', config_version: 'v', methodology_version: 'm', prompt_version: 'p', prompt_template_version: 'pt', profile_id: 'profile', rules_version: 'rules', review_binding: binding }, candidates, events: [{ event_id: 'e1', independence_group: 'ind_1', members: candidates.slice(0, 2) }] });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].independence_group, 'ind_1');
  assert.equal(result.items[0].evidence_status, 'reviewed');
  assert.equal(result.items[0].reviewed_by, 'tester');
  assert.equal((await readCurrentSnapshot(root)).run_id, 'r1');
  assert.equal((await fs.readdir(path.join(root, 'data', 'publications'))).some((name) => name === 'r1.json'), true);
});

test('direct publication rejects invalid URLs and unknown fetch statuses', async () => {
  const binding = { schema_version: 'p2.review-binding.v1', run_id: 'r1', config_hash: 'c', prompt_version: 'p', prompt_template_version: 'pt', require_entry_hash: true, require_candidate_hash: true };
  for (const mutation of [{ final_url: 'javascript:alert(1)' }, { fetch_status: 'weird' }]) {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-snapshot-gate-')); await initStore(root);
    const base = { candidate_id: 'candidate', signal_id: 'candidate', page_title: 'Title', summary: 'body', source_url: 'https://example.org/a', final_url: 'https://example.org/a', fetch_status: 'ok', score: 90 };
    const entryHash = computeEntryHash(base);
    const candidate = { ...base, entry_hash: entryHash, candidate_hash: entryHash, ...mutation };
    await recordReview(root, { candidate_id: 'candidate', decision: 'approve', reviewed_by: 'tester', run_id: 'r1', config_hash: 'c', prompt_version: 'p', prompt_template_version: 'pt', candidate_hash: entryHash });
    await assert.rejects(
      () => publishSnapshot(root, { runManifest: { run_id: 'r1', config_hash: 'c', config_version: 'v', methodology_version: 'm', prompt_version: 'p', prompt_template_version: 'pt', profile_id: 'profile', rules_version: 'rules', review_binding: binding }, candidates: [candidate] }),
      (error) => error.code === 'NO_PUBLISHED_SNAPSHOT'
    );
  }
});
