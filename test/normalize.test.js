import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSignal } from '../src/sources/normalize.js';

test('SignalItem preserves provenance and separates confidence axes', () => {
  const item = normalizeSignal({ source_url: 'https://example.com/a', source_id: 'official', source_type: 'official', publisher: 'Publisher', source_rating: 'S', body: 'Text', fact_confidence: { level: 'low', confidence_basis: ['unverified'], verification_level: 'unverified', independence_group: 'unknown', evidence_refs: ['https://example.com/a'] }, news_importance: { level: 'unknown', score: null, basis: [] }, interest_score: null });
  assert.equal(item.source_provenance.source_id, 'official');
  assert.equal(item.source_provenance.source_rating, 'S');
  assert.equal(item.fact_confidence.level, 'low');
  assert.equal(item.fact_confidence.independence_group, 'unknown');
  assert.equal(item.news_importance.level, 'unknown');
  assert.equal(item.interest_score, null);
});

test('malicious extracted URLs fail closed without retaining clickable values', () => {
  for (const final_url of ['http://127.0.0.1/x', 'javascript:alert(1)', 'https://user:pass@example.com/private', 'file:///tmp/x']) {
    const item = normalizeSignal({ source_url: 'https://feed.example.test/rss', final_url, body: 'entry' });
    assert.equal(item.fetch_status, 'failed', final_url);
    assert.equal(item.skip_reason, 'BLOCKED_URL', final_url);
    assert.equal(item.source_url, 'https://feed.example.test/rss', final_url);
    assert.equal(item.final_url, null, final_url);
    assert.equal(item.source_provenance.final_url, null, final_url);
  }
});

test('unknown fetch statuses fail closed and explicit community sentinel is non-clickable', () => {
  const unknown = normalizeSignal({ source_url: 'https://example.com/a', final_url: 'https://example.com/a', fetch_status: 'weird', body: 'entry' });
  assert.equal(unknown.fetch_status, 'failed');
  assert.equal(unknown.skip_reason, 'INVALID_FETCH_STATUS');
  const community = normalizeSignal({ source_url: 'about:community-disabled', final_url: 'about:community-disabled', synthetic_url: true, url_kind: 'synthetic', fetch_status: 'failed', body: '' });
  assert.equal(community.url_kind, 'synthetic');
  assert.equal(community.source_url, null);
  assert.equal(community.final_url, null);
});

test('normalize recomputes supplied content and text hashes', () => {
  const item = normalizeSignal({ source_url: 'https://example.com/a', body: 'actual', content_hash: 'attacker', text_hash: 'attacker-text' });
  assert.notEqual(item.content_hash, 'attacker');
  assert.notEqual(item.text_hash, 'attacker-text');
});
