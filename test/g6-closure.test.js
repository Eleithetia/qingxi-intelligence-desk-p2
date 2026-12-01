import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initStore, appendJson, writeRunManifest } from '../src/store.js';
import {
  TERMINAL_CHECK_STATUSES,
  isCheckClosed,
  hasPendingChecks,
  hasClosedChecks,
  resolvedChecks,
  checksClosable,
  recordReview
} from '../src/reviews.js';
import { NoPublishedSnapshotError, publishSnapshot, readSnapshot } from '../src/snapshot.js';
import { computeEntryHash } from '../src/hashing.js';
import { attachChecks } from '../src/checks.js';

const CLOSING = ['completed', 'resolved', 'closed'];
const NON_CLOSING = ['pending', 'pending_human_review', 'in_progress', 'draft', 'failed', 'unknown', undefined, null, ''];

function candidate(id, overrides = {}) {
  const value = {
    candidate_id: id, signal_id: id, page_title: id, summary: `summary ${id}`,
    source_url: `https://example.org/${id}`, final_url: `https://example.org/${id}`,
    source_type: 'official', fetch_status: 'ok', score: 80, checks: [],
    ...overrides
  };
  const entryHash = computeEntryHash(value);
  return { ...value, entry_hash: entryHash, candidate_hash: entryHash };
}

function manifest(runId = 'g6-run') {
  return {
    run_id: runId, config_hash: 'config-1', config_version: 'v1', methodology_version: 'm1',
    prompt_version: 'rubric-1', prompt_template_version: 'template-1', profile_id: 'profile',
    rules_version: 'rules', mode: 'fixture', counts: {},
    review_binding: {
      schema_version: 'p2.review-binding.v1', run_id: runId, config_hash: 'config-1',
      prompt_version: 'rubric-1', prompt_template_version: 'template-1',
      require_entry_hash: true, require_candidate_hash: true
    }
  };
}

async function approve(root, item, overrides = {}) {
  return recordReview(root, {
    candidate_id: item.candidate_id, decision: 'approve', reviewed_by: 'tester',
    run_id: 'g6-run', config_hash: 'config-1', prompt_version: 'rubric-1',
    prompt_template_version: 'template-1', candidate_hash: item.candidate_hash,
    check_results: [], ...overrides
  });
}

test('terminal status list is exactly completed, resolved, closed', () => {
  assert.deepEqual([...TERMINAL_CHECK_STATUSES], CLOSING);
});

test('only explicit terminal statuses close a check', () => {
  for (const status of CLOSING) {
    assert.equal(isCheckClosed({ check_id: 'c', status, result: { verdict: 'pass' } }), true, String(status));
  }
  for (const status of NON_CLOSING) {
    assert.equal(isCheckClosed({ check_id: 'c', status, result: { verdict: 'pass' } }), false, String(status));
  }
});

test('terminal status without a usable result stays open', () => {
  for (const result of [null, undefined, '', '   ', {}, []]) {
    for (const status of CLOSING) {
      assert.equal(isCheckClosed({ check_id: 'c', status, result }), false, `${status}/${JSON.stringify(result)}`);
    }
  }
  for (const status of CLOSING) {
    assert.equal(isCheckClosed({ check_id: 'c', status }), false, `${status}/missing result`);
  }
});

test('untriggered checks never block closure', () => {
  assert.equal(isCheckClosed({ check_id: 'c', triggered: false, status: 'draft' }), true);
  assert.equal(hasPendingChecks([{ check_id: 'c', triggered: false, status: 'draft' }]), false);
});

test('verification checks cannot be hidden by an empty top-level checks array', () => {
  const candidateValue = { checks: [], verification: { checks: [{ check_id: 'nested', status: 'pending_human_review' }] } };
  assert.equal(hasPendingChecks(candidateValue), true);
  assert.equal(hasClosedChecks(candidateValue, []), false);
  assert.equal(checksClosable(candidateValue, { check_results: [] }), false);
  const resolved = resolvedChecks(candidateValue, {
    check_results: [{ check_id: 'nested', status: 'completed', result: { verdict: 'pass' } }]
  });
  assert.equal(resolved[0].status, 'completed');
});

test('malformed check entries remain pending instead of being filtered out', () => {
  for (const malformed of ['', false, 0, null]) {
    const candidateValue = { checks: [malformed] };
    assert.equal(hasPendingChecks(candidateValue), true, JSON.stringify(malformed));
    assert.equal(hasClosedChecks(candidateValue, []), false, JSON.stringify(malformed));
    assert.equal(checksClosable(candidateValue, { check_results: [] }), false, JSON.stringify(malformed));
  }
});

test('malformed check-plan representations fail closed and remain hash-visible', () => {
  for (const malformed of ['', false, 0, null, undefined]) {
    const candidateValue = { checks: malformed };
    assert.equal(hasPendingChecks(candidateValue), true, `top-level ${String(malformed)}`);
    assert.equal(hasClosedChecks(candidateValue, []), false, `top-level ${String(malformed)}`);
    assert.equal(checksClosable(candidateValue, { check_results: [] }), false, `top-level ${String(malformed)}`);
  }
  for (const malformed of ['', false, 0, null, undefined]) {
    const candidateValue = { checks: [], verification: { checks: malformed } };
    assert.equal(hasPendingChecks(candidateValue), true, `nested ${String(malformed)}`);
    assert.equal(hasClosedChecks(candidateValue, []), false, `nested ${String(malformed)}`);
  }
});

test('resolvedChecks publishes the combined top-level and verification check plan', () => {
  const candidateValue = {
    checks: [],
    verification: { checks: [{ check_id: 'nested', status: 'pending_human_review' }] }
  };
  const resolved = resolvedChecks(candidateValue, {
    check_results: [{ check_id: 'nested', status: 'completed', result: { verdict: 'pass' } }]
  });
  assert.deepEqual(resolved.map((check) => check.check_id), ['nested']);
  assert.equal(resolved[0].status, 'completed');
});

test('normal attached check mirrors deduplicate in the canonical resolved plan', () => {
  const attached = attachChecks({ page_title: 'Artificial intelligence', summary: 'AI', body: 'AI' });
  const results = attached.checks.map((check) => ({
    check_id: check.check_id, template_version: check.template_version,
    status: 'completed', result: { verdict: 'pass' }
  }));
  const resolved = resolvedChecks(attached, { check_results: results });
  assert.deepEqual(resolved.map((check) => check.check_id), attached.checks.map((check) => check.check_id));
  assert.equal(new Set(resolved.map((check) => check.check_id)).size, resolved.length);
});

test('malformed review check_results fail closed', async () => {
  for (const malformed of [null, '', false, 0, {}]) {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-g6-malformed-review-results-'));
    await initStore(root);
    await assert.rejects(
      recordReview(root, {
        candidate_id: 'c1', decision: 'approve', reviewed_by: 'tester', check_results: malformed
      }),
      (error) => error.code === 'CHECKS_PENDING',
      String(malformed)
    );
  }
});

test('triggered:false review results cannot close a triggered pending check', async () => {
  const pending = { checks: [{ check_id: 'x', template_version: 'checks-v1', status: 'pending_human_review', result: null }] };
  const bypass = { check_results: [{ check_id: 'x', template_version: 'checks-v1', triggered: false, status: 'completed', result: { verdict: 'pass' } }] };
  assert.equal(hasClosedChecks(pending, bypass.check_results), false);
  assert.equal(checksClosable(pending, bypass), false);
  assert.equal(resolvedChecks(pending, bypass)[0].status, 'pending_human_review');

  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-g6-triggered-false-'));
  await initStore(root);
  await assert.rejects(
    recordReview(root, {
      candidate_id: 'c1', decision: 'approve', reviewed_by: 'tester', check_results: bypass.check_results
    }),
    (error) => error.code === 'CHECKS_PENDING'
  );
});

test('resolvedChecks never invents a completed status', () => {
  const candidateValue = { checks: [{ check_id: 'x', template_version: 'checks-v1', status: 'pending_human_review' }] };
  const unresolved = resolvedChecks(candidateValue, { check_results: [{ check_id: 'x', status: 'in_progress', result: { ok: true } }] });
  assert.equal(unresolved[0].status, 'pending_human_review');
  const resolved = resolvedChecks(candidateValue, { check_results: [{ check_id: 'x', template_version: 'checks-v1', status: 'resolved', result: { ok: true } }] });
  assert.equal(resolved[0].status, 'resolved');
});

test('review aware closure and resolvedChecks agree', () => {
  const pending = { checks: [{ check_id: 'x', template_version: 'checks-v1', status: 'pending_human_review' }] };
  const closingReview = { check_results: [{ check_id: 'x', template_version: 'checks-v1', status: 'completed', result: { verdict: 'pass' } }] };
  const nonClosingReview = { check_results: [{ check_id: 'x', template_version: 'checks-v1', status: 'failed', result: { verdict: 'pass' } }] };
  assert.equal(checksClosable(pending, closingReview), true);
  assert.equal(hasClosedChecks(pending, closingReview.check_results), true);
  assert.equal(checksClosable(pending, nonClosingReview), false);
  assert.equal(hasClosedChecks(pending, nonClosingReview.check_results), false);
});

test('recordReview refuses non-terminal check results for approve', async () => {
  for (const status of NON_CLOSING) {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-g6-approve-'));
    await initStore(root);
    await assert.rejects(
      recordReview(root, {
        candidate_id: 'c1', decision: 'approve', reviewed_by: 'tester',
        check_results: [{ check_id: 'x', status, result: { verdict: 'pass' } }]
      }),
      (error) => error.code === 'CHECKS_PENDING',
      String(status)
    );
  }
});

test('publication refuses to close checks with a non-terminal result', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-g6-publish-'));
  await initStore(root);
  const item = candidate('gated', { checks: [{ check_id: 'x', template_version: 'checks-v1', status: 'pending_human_review' }] });
  await appendJson(root, 'reviews', {
    review_id: 'review_forced', candidate_id: 'gated', decision: 'approve', reviewed_by: 'tester',
    reviewed_at: '2026-11-28T00:00:00Z', run_id: 'g6-run', config_hash: 'config-1',
    prompt_version: 'rubric-1', prompt_template_version: 'template-1',
    candidate_hash: item.candidate_hash, evidence_status: 'reviewed',
    check_results: [{ check_id: 'x', template_version: 'checks-v1', status: 'in_progress', result: { verdict: 'pass' } }]
  }, 'review');
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest(), candidates: [item], events: [] }),
    (error) => error instanceof NoPublishedSnapshotError
  );
});

test('omitting events cannot flatten an event member into an independent item', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-g6-event-'));
  await initStore(root);
  const member = candidate('member', { event_id: 'event-1' });
  const independent = candidate('independent');
  await approve(root, member);
  await approve(root, independent);
  const result = await publishSnapshot(root, {
    runManifest: manifest(), candidates: [member, independent], events: []
  });
  assert.deepEqual(result.items.map((item) => item.candidate_id), ['independent']);
});

test('run identifiers cannot escape storage paths', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-g6-path-'));
  await initStore(root);
  const unsafe = '../../escape-probe';
  await assert.rejects(
    writeRunManifest(root, { run_id: unsafe, status: 'completed' }),
    (error) => error.code === 'PATH_ESCAPE'
  );
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest(unsafe), candidates: [], events: [] }),
    (error) => error.code === 'PATH_ESCAPE'
  );
  await assert.rejects(
    readSnapshot(root, unsafe),
    (error) => error.code === 'PATH_ESCAPE'
  );
  assert.equal(await fs.stat(path.join(root, 'data', 'publications', 'current.json')).then(() => true).catch(() => false), false);
});

test('caller-created events require same-run persisted evidence', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-g6-forged-event-'));
  await initStore(root);
  const a = candidate('forged-a');
  const b = candidate('forged-b');
  await approve(root, a);
  await approve(root, b);
  await assert.rejects(
    publishSnapshot(root, {
      runManifest: manifest(), candidates: [a, b],
      events: [{ event_id: 'forged-event', run_id: 'g6-run', members: [a, b] }]
    }),
    (error) => error.code === 'EVENT_PROVENANCE_REQUIRED'
  );
  const publicationDir = path.join(root, 'data', 'publications');
  const files = await fs.readdir(publicationDir);
  assert.equal(files.includes('g6-run.json'), false);
  assert.equal(files.includes('current.json'), false);
});

test('evidence from another run cannot authorize a caller event', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-g6-cross-run-event-'));
  await initStore(root);
  const a = candidate('cross-a');
  const b = candidate('cross-b');
  await approve(root, a);
  await approve(root, b);
  await appendJson(root, 'evidence', {
    event_id: 'cross-run-event', run_id: 'other-run', members: [a, b]
  }, 'evidence');
  await assert.rejects(
    publishSnapshot(root, {
      runManifest: manifest(), candidates: [a, b],
      events: [{ event_id: 'cross-run-event', run_id: 'g6-run', members: [a, b] }]
    }),
    (error) => error.code === 'EVENT_PROVENANCE_REQUIRED'
  );
});

test('caller event run_id cannot relabel persisted evidence', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-g6-event-run-mismatch-'));
  await initStore(root);
  const a = candidate('run-a');
  const b = candidate('run-b');
  await approve(root, a);
  await approve(root, b);
  await appendJson(root, 'evidence', {
    event_id: 'run-bound-event', run_id: 'g6-run', independence_group: 'unknown',
    members: [a, b].map(({ candidate_id, signal_id }) => ({ candidate_id, signal_id }))
  }, 'evidence');
  await assert.rejects(
    publishSnapshot(root, {
      runManifest: manifest(), candidates: [a, b],
      events: [{ event_id: 'run-bound-event', run_id: 'other-run', members: [a, b] }]
    }),
    (error) => error.code === 'EVENT_PROVENANCE_MISMATCH'
  );
});

test('persisted event membership is authoritative over the caller payload', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-g6-persisted-'));
  await initStore(root);
  const a = candidate('a1');
  const b = candidate('b1');
  await approve(root, a);
  await approve(root, b);
  await appendJson(root, 'evidence', {
    event_id: 'event-1', run_id: 'g6-run', independence_group: 'unknown',
    members: [{ candidate_id: 'a1', signal_id: 'a1' }, { candidate_id: 'b1', signal_id: 'b1' }]
  }, 'evidence');
  await assert.rejects(
    publishSnapshot(root, {
      runManifest: manifest(), candidates: [a, b],
      events: [{ event_id: 'event-1', members: [a] }]
    }),
    (error) => error.code === 'EVENT_PROVENANCE_MISMATCH'
  );
});
