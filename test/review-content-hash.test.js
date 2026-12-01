import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEntryHash,
  computeProvenanceHash,
  reviewContentProjection,
  assertCandidateIntegrity,
  assertEntryHash
} from '../src/hashing.js';
import { normalizeSignal } from '../src/sources/normalize.js';

const BASE = {
  candidate_id: 'c1',
  signal_id: 'c1',
  page_title: 'Title',
  summary: 'Summary',
  body: 'Body',
  text: 'Text',
  source_url: 'https://example.org/a?utm_source=x',
  final_url: 'https://example.org/a',
  identifier: '10.1000/xyz',
  version: 'v1',
  published_at: '2026-11-28T00:00:00Z',
  source_provenance: { source_id: 'pubmed', publisher: 'NCBI', source_type: 'paper' }
};

function withHashes(entry) {
  const entry_hash = computeEntryHash(entry);
  const provenance_hash = computeProvenanceHash(entry);
  return {
    ...entry,
    entry_hash,
    candidate_hash: entry_hash,
    source_provenance: { ...(entry.source_provenance || {}), entry_hash, provenance_hash }
  };
}

test('canonical projection keeps summary, body and text as separate fields', () => {
  const projection = reviewContentProjection(BASE);
  assert.equal(projection.summary, 'Summary');
  assert.equal(projection.body, 'Body');
  assert.equal(projection.text, 'Text');
  assert.deepEqual(
    Object.keys(projection).sort(),
    ['body', 'check_plan', 'final_url', 'identifier', 'provenance', 'publication', 'published_at', 'schema_version', 'scoring', 'source_url', 'summary', 'text', 'title', 'version']
  );
});

test('changing any publishable field invalidates the stored hashes', () => {
  const base = withHashes(BASE);
  const mutations = {
    title: { page_title: 'Title v2' },
    summary: { summary: 'Summary v2' },
    body: { body: 'Body v2' },
    text: { text: 'Text v2' },
    source_url: { source_url: 'https://example.org/b' },
    identifier: { identifier: '10.1000/other' },
    version: { version: 'v2' },
    published_at: { published_at: '2026-11-29T00:00:00Z' },
    provenance: { source_provenance: { ...BASE.source_provenance, publisher: 'Other Publisher' } }
  };
  for (const [field, mutation] of Object.entries(mutations)) {
    const mutated = { ...base, ...mutation };
    const recomputed = computeEntryHash(mutated);
    assert.notEqual(recomputed, base.entry_hash, `${field} change must change the canonical hash`);
    assert.throws(
      () => assertCandidateIntegrity(mutated),
      (error) => error.code === 'ENTRY_HASH_MISMATCH',
      `${field} change must invalidate the stored hashes`
    );
  }
});

test('summary edit after approval cannot reuse the old approval hash', () => {
  const approved = withHashes(BASE);
  const edited = { ...approved, summary: 'Rewritten after review' };
  assert.throws(() => assertCandidateIntegrity(edited), (error) => error.code === 'ENTRY_HASH_MISMATCH');
});

test('body edit after approval cannot reuse the old approval hash', () => {
  const approved = withHashes(BASE);
  const edited = { ...approved, body: 'Rewritten after review' };
  assert.throws(() => assertCandidateIntegrity(edited), (error) => error.code === 'ENTRY_HASH_MISMATCH');
});

test('check-plan edits after approval cannot reuse the old approval hash', () => {
  const approved = withHashes({ ...BASE, checks: [] });
  const mutations = [
    { checks: [{ check_id: 'new-check', status: 'pending_human_review' }] },
    { checks: null },
    { checks: [], verification: { checks: [{ check_id: 'nested', status: 'pending_human_review' }] } }
  ];
  for (const mutation of mutations) {
    const edited = { ...approved, ...mutation };
    assert.notEqual(computeEntryHash(edited), approved.entry_hash);
    assert.throws(
      () => assertCandidateIntegrity(edited),
      (error) => error.code === 'ENTRY_HASH_MISMATCH',
      JSON.stringify(mutation)
    );
  }
});

test('score and tier edits after approval cannot reuse the old approval hash', () => {
  const approved = withHashes({ ...BASE, score: 1, raw_score: 1, is_s_tier: false });
  const edited = { ...approved, score: 99, raw_score: 99, is_s_tier: true };
  assert.notEqual(computeEntryHash(edited), approved.entry_hash);
  assert.throws(() => assertCandidateIntegrity(edited), (error) => error.code === 'ENTRY_HASH_MISMATCH');
});

test('malformed check-plan representations survive normalization and fail closed', () => {
  for (const malformed of [null, false, 0, '']) {
    const normalized = normalizeSignal({
      signal_id: `malformed-${String(malformed)}`, source_url: 'https://example.org/a',
      source_type: 'paper', page_title: 'Title', summary: 'Summary', body: 'Body',
      checks: malformed
    });
    assert.equal(normalized.checks, malformed);
    assert.equal(normalized.entry_hash, computeEntryHash(normalized));
  }
});

test('candidate hash fields are mandatory and never silently skipped', () => {
  assert.throws(() => assertCandidateIntegrity({ ...BASE }), (error) => error.code === 'ENTRY_HASH_REQUIRED');
  const onlyEntry = { ...BASE, entry_hash: computeEntryHash(BASE) };
  assert.throws(() => assertCandidateIntegrity(onlyEntry), (error) => error.code === 'ENTRY_HASH_REQUIRED');
  const blank = { ...BASE, entry_hash: computeEntryHash(BASE), candidate_hash: '   ' };
  assert.throws(() => assertCandidateIntegrity(blank), (error) => error.code === 'ENTRY_HASH_REQUIRED');
});

test('provenance hash must match the recomputation when present', () => {
  const base = withHashes(BASE);
  assert.equal(assertEntryHash(base), base.entry_hash);
  const tampered = { ...base, source_provenance: { ...base.source_provenance, provenance_hash: 'deadbeef' } };
  assert.throws(() => assertEntryHash(tampered), (error) => error.code === 'ENTRY_HASH_MISMATCH');
});

test('normalization refreshes stale derived hashes on a second pass', () => {
  const first = normalizeSignal({
    signal_id: 'normalize-idempotent', source_url: 'https://example.org/a', source_type: 'paper',
    page_title: 'Title', summary: 'Summary', body: 'Body', published_at: '2026-11-28T00:00:00Z'
  });
  const second = normalizeSignal({
    ...first,
    summary: 'Edited summary',
    entry_hash: 'stale',
    candidate_hash: 'stale',
    source_provenance: { ...first.source_provenance, entry_hash: 'stale', provenance_hash: 'stale' },
    provenance: { ...first.provenance, entry_hash: 'stale', provenance_hash: 'stale' }
  });
  assert.equal(second.entry_hash, computeEntryHash(second));
  assert.notEqual(second.entry_hash, 'stale');
  assert.equal(second.source_provenance.entry_hash, second.entry_hash);
  assert.equal(second.provenance.entry_hash, second.entry_hash);
});
