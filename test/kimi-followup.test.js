import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeSignals } from '../src/merge.js';
import { scoreCandidate } from '../src/scoring/score.js';
import { computeEntryHash } from '../src/hashing.js';

function baseCandidate(id, overrides = {}) {
  const candidate = {
    candidate_id: id,
    signal_id: id,
    source_type: 'paper',
    source_url: `https://example.org/${id}`,
    final_url: `https://example.org/${id}`,
    page_title: 'Shared title',
    summary: 'same summary',
    ...overrides
  };
  return { ...candidate, entry_hash: computeEntryHash(candidate) };
}

test('title-only member does not inherit stable independence group', () => {
  const events = mergeSignals([
    baseCandidate('a', { final_url: 'https://arxiv.org/abs/2501.12345', page_title: 'A paper', published_at: '2026-11-28T00:00:00Z' }),
    baseCandidate('b', { final_url: 'https://arxiv.org/abs/2501.12345', page_title: 'A paper', published_at: '2026-11-28T00:00:00Z' }),
    baseCandidate('c', { final_url: 'https://independent.example/c', page_title: 'A paper', published_at: '2026-11-28T00:00:00Z' })
  ]);
  assert.equal(events.length, 1);
  const event = events[0];
  assert.equal(event.independence_group, 'unknown');
  const a = event.members.find((member) => member.signal_id === 'a');
  const b = event.members.find((member) => member.signal_id === 'b');
  const c = event.members.find((member) => member.signal_id === 'c');
  assert.match(a.independence_group, /^ind_/);
  assert.equal(a.independence_group, b.independence_group);
  assert.equal(c.independence_group, 'unknown');
  assert.equal(event.evidence.find((item) => item.signal_id === 'c').relation, 'context_only');
});

test('title bridges cannot collapse separate stable components', () => {
  const events = mergeSignals([
    baseCandidate('a', { final_url: 'https://arxiv.org/abs/2501.12345', page_title: 'Shared mechanism study', published_at: '2026-11-28T00:00:00Z' }),
    baseCandidate('b', { final_url: 'https://arxiv.org/abs/2501.12345', page_title: 'Shared mechanism study', published_at: '2026-11-28T00:00:00Z' }),
    baseCandidate('c', { final_url: 'https://papers.example.org/item/77', page_title: 'Shared mechanism study', published_at: '2026-11-28T00:00:00Z' }),
    baseCandidate('d', { final_url: 'https://papers.example.org/item/77', page_title: 'Shared mechanism study', published_at: '2026-11-28T00:00:00Z' })
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].independence_group, 'unknown');
  const groups = new Map(events[0].members.map((member) => [member.signal_id, member.independence_group]));
  assert.match(groups.get('a'), /^ind_/);
  assert.equal(groups.get('a'), groups.get('b'));
  assert.match(groups.get('c'), /^ind_/);
  assert.equal(groups.get('c'), groups.get('d'));
  assert.notEqual(groups.get('a'), groups.get('c'));
});

test('score output carries entry and candidate hash binding', async () => {
  const result = await scoreCandidate(baseCandidate('hash'), {
    root: '/tmp/qx-score-hash-does-not-write',
    client: { state: 'missing' }
  });
  assert.equal(result.entry_hash, baseCandidate('hash').entry_hash);
  assert.equal(result.candidate_hash, baseCandidate('hash').entry_hash);
});
