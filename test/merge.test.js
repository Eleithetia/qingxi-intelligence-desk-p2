import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeSignals } from '../src/merge.js';

test('same arXiv item and GitHub release merge while retaining independent evidence group', () => {
  const events = mergeSignals([
    { signal_id: 'paper', final_url: 'https://arxiv.org/abs/2501.12345v1', source_url: 'https://arxiv.org/abs/2501.12345v1', source_type: 'paper', source_rating: 'A', page_title: 'On-device memory routing for compact language agents', published_at: '2026-11-27' },
    { signal_id: 'code', final_url: 'https://github.com/example/memory-router/releases/tag/v1', source_url: 'https://github.com/example/memory-router/releases/tag/v1', source_type: 'code', source_rating: 'S', page_title: 'On-device memory routing for compact language agents v1', published_at: '2026-11-27' }
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].members.length, 2);
  assert.equal(events[0].evidence[0].relation, 'context_only');
  assert.equal(events[0].evidence[0].independence_group, events[0].independence_group);
  assert.deepEqual(new Set(events[0].evidence.map((item) => item.source_rating)), new Set(['A', 'S']));
});

test('unrelated records do not merge by source rating', () => {
  const events = mergeSignals([
    { signal_id: 'a', final_url: 'https://example.com/a', source_type: 'official', source_rating: 'S', page_title: 'New neural interface benchmark', published_at: '2026-11-27' },
    { signal_id: 'b', final_url: 'https://example.com/b', source_type: 'official', source_rating: 'S', page_title: 'Chocolate fermentation temperature study', published_at: '2026-11-27' }
  ]);
  assert.equal(events.length, 2);
});
