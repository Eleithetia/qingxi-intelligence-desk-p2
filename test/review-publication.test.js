import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { initStore, appendJson, listJson } from '../src/store.js';
import { reviewOnce, runOnce } from '../src/index.js';
import { approvedCandidateIds, recordReview } from '../src/reviews.js';
import { NoPublishedSnapshotError, publishSnapshot, readCurrentSnapshot } from '../src/snapshot.js';
import { computeEntryHash } from '../src/hashing.js';
import { attachChecks } from '../src/checks.js';

function manifest(overrides = {}) {
  const base = {
    run_id: 'run-1', config_hash: 'config-1', config_version: 'v1', methodology_version: 'm1',
    prompt_version: 'rubric-1', prompt_template_version: 'template-1', profile_id: 'profile',
    rules_version: 'rules', mode: 'fixture', counts: {}
  };
  const value = { ...base, ...overrides };
  value.review_binding ||= {
    schema_version: 'p2.review-binding.v1', run_id: value.run_id, config_hash: value.config_hash,
    prompt_version: value.prompt_version, prompt_template_version: value.prompt_template_version,
    require_entry_hash: true, require_candidate_hash: true
  };
  return value;
}

function candidate(id, overrides = {}) {
  const value = {
    candidate_id: id, signal_id: id, page_title: id, summary: `summary ${id}`,
    source_url: `https://example.org/${id}`, final_url: `https://example.org/${id}`,
    source_type: 'official', fetch_status: 'ok',
    prompt_version: 'rubric-1', prompt_template_version: 'template-1', checks: [],
    score: 80, ...overrides
  };
  const entryHash = computeEntryHash(value);
  return { ...value, entry_hash: entryHash, candidate_hash: entryHash };
}

async function approve(root, item, overrides = {}) {
  return recordReview(root, {
    candidate_id: item.candidate_id, decision: 'approve', reviewed_by: 'tester',
    run_id: 'run-1', config_hash: 'config-1', prompt_version: 'rubric-1',
    prompt_template_version: 'template-1', candidate_hash: item.entry_hash,
    check_results: [], ...overrides
  });
}

function publishInChild(root, runId, candidates) {
  const script = `
    import { publishSnapshot } from './src/snapshot.js';
    const root = process.argv[1];
    const runId = process.argv[2];
    const candidates = JSON.parse(process.env.QX_CANDIDATES);
    const runManifest = {
      run_id: runId, config_hash: 'config-1', config_version: 'v1', methodology_version: 'm1',
      prompt_version: 'rubric-1', prompt_template_version: 'template-1', profile_id: 'profile', rules_version: 'rules',
      review_binding: { schema_version: 'p2.review-binding.v1', run_id: runId, config_hash: 'config-1', prompt_version: 'rubric-1', prompt_template_version: 'template-1', require_entry_hash: true, require_candidate_hash: true }
    };
    try { const result = await publishSnapshot(root, { runManifest, candidates, events: [] }); console.log(JSON.stringify({ items: result.items.length })); }
    catch (error) { console.error(error.stack || error); process.exitCode = 1; }
  `;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script, root, runId], {
      cwd: process.cwd(),
      env: { ...process.env, QX_CANDIDATES: JSON.stringify(candidates) },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = ''; let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve({ stdout, stderr }) : reject(new Error(`child publish failed (${code}): ${stderr}`)));
  });
}

test('publication rejects unknown approval bypass options', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-publish-')); await initStore(root);
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest(), candidates: [], events: [], forceApprovedIds: ['c1'] }),
    (error) => error.code === 'UNKNOWN_PUBLISH_OPTION'
  );
});

test('strict review binding includes prompt template version and entry hash', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-review-')); await initStore(root);
  const item = candidate('c1', { score: 91 });
  await approve(root, item, { prompt_template_version: 'old-template' });
  const approved = await approvedCandidateIds(root, {
    runId: 'run-1', configHash: 'config-1', promptVersion: 'rubric-1',
    promptTemplateVersion: 'template-1', strict: true, candidates: [item]
  });
  assert.equal(approved.has('c1'), false);
});

test('pending or empty check results cannot be approved', async () => {
  for (const result of [null, '', '   ', {}, []]) {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-check-')); await initStore(root);
    await assert.rejects(
      recordReview(root, {
        candidate_id: 'c1', decision: 'approve', reviewed_by: 'tester',
        check_results: [{ check_id: 'concept_history', status: 'completed', result }]
      }),
      (error) => error.code === 'CHECKS_PENDING'
    );
  }
});

test('publication has a hard five-item cap and records truncation', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-cap-')); await initStore(root);
  const candidates = Array.from({ length: 6 }, (_, index) => candidate(`c${index + 1}`, { score: 90 - index }));
  for (const item of candidates) await approve(root, item);
  const runManifest = manifest();
  const result = await publishSnapshot(root, { runManifest, candidates, events: [] });
  assert.equal(result.items.length, 5);
  assert.equal(result.publish_truncated, 1);
  assert.equal(runManifest.counts.publish_truncated, 1);
  assert.deepEqual(result.publish_truncated_ids, ['c6']);
});

test('strict publication requires an explicit reason for unscored items', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-unscored-')); await initStore(root);
  const implicit = candidate('implicit', { score: undefined });
  await approve(root, implicit);
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest(), candidates: [implicit], events: [] }),
    (error) => error instanceof NoPublishedSnapshotError
  );

  const explicit = candidate('explicit', { score: undefined, unscored: true, unscored_reason: 'LLM_KEY_MISSING' });
  await approve(root, explicit, { run_id: 'run-2' });
  const result = await publishSnapshot(root, { runManifest: manifest({ run_id: 'run-2' }), candidates: [explicit], events: [] });
  assert.equal(result.items[0].unscored, true);
  assert.equal(result.items[0].unscored_reason, 'LLM_KEY_MISSING');
});

test('library publication rejects incomplete review binding', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-binding-')); await initStore(root);
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest({ review_binding: true }), candidates: [], events: [] }),
    (error) => error.code === 'REVIEW_BINDING_REQUIRED'
  );
});

test('review binding requires the exact schema and non-empty string fields', async () => {
  const cases = [
    { schema_version: 'p2.review-binding.v0' },
    { schema_version: 'p2.review-binding.v1', run_id: 'run-1', config_hash: 'config-1', prompt_version: 'rubric-1', prompt_template_version: '' },
    { schema_version: 'p2.review-binding.v1', run_id: 'run-1', config_hash: 'config-1', prompt_version: 'rubric-1', prompt_template_version: 'template-1', require_entry_hash: true },
    { schema_version: 'p2.review-binding.v1', run_id: 'run-1', config_hash: 'config-1', prompt_version: 'rubric-1', prompt_template_version: 'template-1', require_entry_hash: true, require_candidate_hash: false }
  ];
  for (const binding of cases) {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-binding-schema-')); await initStore(root);
    await assert.rejects(
      publishSnapshot(root, { runManifest: manifest({ review_binding: binding }), candidates: [], events: [] }),
      (error) => error.code === 'REVIEW_BINDING_REQUIRED'
    );
  }
});

test('partial event approval does not publish the event, but publishes independent approved candidates', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-event-gate-')); await initStore(root);
  const c1 = candidate('event-a');
  const c2 = candidate('event-b');
  const independent = candidate('independent');
  await approve(root, c1);
  await approve(root, independent);
  await appendJson(root, 'evidence', {
    event_id: 'event-1', run_id: 'run-1', independence_group: 'unknown',
    members: [c1, c2].map(({ candidate_id, signal_id }) => ({ candidate_id, signal_id }))
  }, 'evidence');
  const result = await publishSnapshot(root, {
    runManifest: manifest(), candidates: [c1, c2, independent],
    events: [{ event_id: 'event-1', members: [c1, c2] }]
  });
  assert.deepEqual(result.items.map((item) => item.candidate_id), ['independent']);
  assert.equal(result.events.length, 0);
});

test('daily publication cap is enforced across runs', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-daily-cap-')); await initStore(root);
  const first = Array.from({ length: 3 }, (_, index) => candidate(`r1-${index}`, { score: 90 - index }));
  for (const item of first) await approve(root, item);
  const firstResult = await publishSnapshot(root, { runManifest: manifest(), candidates: first, events: [] });
  assert.equal(firstResult.items.length, 3);

  const second = Array.from({ length: 3 }, (_, index) => candidate(`r2-${index}`, { score: 80 - index }));
  for (const item of second) await approve(root, item, { run_id: 'run-2' });
  const secondResult = await publishSnapshot(root, { runManifest: manifest({ run_id: 'run-2' }), candidates: second, events: [] });
  assert.equal(secondResult.items.length, 2);
  assert.equal(secondResult.counts, undefined);

  const third = candidate('r3-0', { score: 70 });
  await approve(root, third, { run_id: 'run-3' });
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest({ run_id: 'run-3' }), candidates: [third], events: [] }),
    (error) => error.code === 'DAILY_PUBLISH_CAP'
  );
});

test('immutable publication markdown rejects same-run tampering', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-immutable-publication-')); await initStore(root);
  const item = candidate('immutable', { score: 90 });
  await approve(root, item);
  const first = await publishSnapshot(root, { runManifest: manifest(), candidates: [item], events: [] });
  await fs.appendFile(first.markdown_file, '\n tampered');
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest(), candidates: [item], events: [] }),
    (error) => error.code === 'IMMUTABLE_CONTENT_MISMATCH'
  );
});

test('immutable publication JSON verifies the full payload', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-immutable-json-')); await initStore(root);
  const item = candidate('immutable-json', { score: 90 });
  await approve(root, item);
  const first = await publishSnapshot(root, { runManifest: manifest(), candidates: [item], events: [] });
  const tampered = JSON.parse(await fs.readFile(first.file, 'utf8'));
  tampered.items[0].summary = 'tampered payload';
  await fs.writeFile(first.file, `${JSON.stringify(tampered, null, 2)}\n`);
  await assert.rejects(
    publishSnapshot(root, { runManifest: manifest(), candidates: [item], events: [] }),
    (error) => error.code === 'IMMUTABLE_CONTENT_MISMATCH'
  );
});

test('daily publication cap is serialized across concurrent processes', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-daily-cap-proc-')); await initStore(root);
  const first = Array.from({ length: 3 }, (_, index) => candidate(`p1-${index}`, { score: 90 - index }));
  const second = Array.from({ length: 3 }, (_, index) => candidate(`p2-${index}`, { score: 80 - index }));
  for (const item of first) await approve(root, item, { run_id: 'proc-1' });
  for (const item of second) await approve(root, item, { run_id: 'proc-2' });
  await Promise.all([publishInChild(root, 'proc-1', first), publishInChild(root, 'proc-2', second)]);
  const ledger = JSON.parse(await fs.readFile(path.join(root, 'data', 'publications', 'daily-ledger.json'), 'utf8'));
  const days = Object.values(ledger.days || {});
  assert.equal(days.length, 1);
  assert.equal(days[0].item_count, 5);
  assert.equal(Object.values(days[0].runs).reduce((sum, run) => sum + run.item_count, 0), 5);
});

test('publication emits one check for the normal top-level/verification mirror', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-check-mirror-')); await initStore(root);
  const attached = attachChecks(candidate('mirrored', {
    page_title: 'Artificial intelligence mechanism', summary: 'AI mechanism', body: 'AI mechanism'
  }));
  const entryHash = computeEntryHash(attached);
  const item = { ...attached, entry_hash: entryHash, candidate_hash: entryHash };
  await approve(root, item, {
    check_results: item.checks.map((check) => ({
      check_id: check.check_id, template_version: check.template_version,
      status: 'completed', result: { verdict: 'pass' }
    }))
  });
  const published = await publishSnapshot(root, { runManifest: manifest(), candidates: [item], events: [] });
  const ids = published.items[0].checks.map((check) => check.check_id);
  assert.deepEqual(ids, item.checks.map((check) => check.check_id));
  assert.equal(new Set(ids).size, ids.length);
});

test('completed review check results close candidate pending checks', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-check-close-')); await initStore(root);
  const item = candidate('checked', { checks: [{ check_id: 'counterfactual', template_version: 'checks-v1', status: 'pending_human_review', result: null }] });
  await approve(root, item, {
    check_results: [{ check_id: 'counterfactual', template_version: 'checks-v1', status: 'completed', result: { verdict: 'pass' } }]
  });
  const approved = await approvedCandidateIds(root, {
    runId: 'run-1', configHash: 'config-1', promptVersion: 'rubric-1', promptTemplateVersion: 'template-1', strict: true, candidates: [item]
  });
  assert.equal(approved.has('checked'), true);
  const published = await publishSnapshot(root, { runManifest: manifest(), candidates: [item], events: [] });
  assert.equal(published.items[0].checks[0].status, 'completed');
  assert.deepEqual(published.items[0].checks[0].result, { verdict: 'pass' });

  const mismatched = candidate('mismatched', { checks: [{ check_id: 'counterfactual', template_version: 'checks-v1', status: 'pending_human_review', result: null }] });
  await approve(root, mismatched, {
    candidate_id: 'mismatched',
    check_results: [{ check_id: 'counterfactual', status: 'completed', result: { verdict: 'pass' } }]
  });
  const afterMismatch = await approvedCandidateIds(root, {
    runId: 'run-1', configHash: 'config-1', promptVersion: 'rubric-1', promptTemplateVersion: 'template-1', strict: true, candidates: [mismatched]
  });
  assert.equal(afterMismatch.has('mismatched'), false);
});

test('reviewOnce validates the whole batch before recording anything', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-reviewonce-')); await initStore(root);
  const runId = 'run-int';
  await fs.writeFile(path.join(root, 'data', 'candidates', `run-${runId}.manifest.json`), JSON.stringify(manifest({ run_id: runId })));
  const item = candidate('a1', { run_id: runId });
  await appendJson(root, 'candidates', item);

  // A batch containing an unknown id must record nothing at all.
  await assert.rejects(
    reviewOnce({ root, runId, approve: ['a1', 'missing'] }),
    (error) => error.code === 'REVIEW_CANDIDATE_NOT_FOUND'
  );
  assert.equal((await listJson(root, 'reviews')).length, 0);

  // Conflicting decisions for the same candidate are rejected before writing.
  await assert.rejects(
    reviewOnce({ root, runId, approve: ['a1'], reject: ['a1'] }),
    (error) => error.code === 'REVIEW_DECISION_CONFLICT'
  );
  assert.equal((await listJson(root, 'reviews')).length, 0);

  // A valid batch records exactly its targets.
  const result = await reviewOnce({ root, runId, approve: ['a1'] });
  assert.equal(result.reviewed.length, 1);
  assert.equal((await listJson(root, 'reviews')).length, 1);
});

test('a fixture run scored without an LLM can be approved through reviewOnce and published', async () => {
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-chain-')); await initStore(root);
  await fs.cp(path.join(projectRoot, 'config'), path.join(root, 'config'), { recursive: true });
  const fixture = path.join(root, 'fixture.json');
  await fs.writeFile(fixture, JSON.stringify({ signals: [{ signal_id: 'chain-1', source_url: 'https://arxiv.org/abs/2601.00001v1', final_url: 'https://arxiv.org/abs/2601.00001v1', source_type: 'paper', source_id: 'arxiv', identifier: 'arXiv:2601.00001', version: 'v1', page_title: 'Privacy annotation pipeline', summary: 'An annotation pipeline with privacy notes.', body: 'An annotation pipeline with privacy notes.', published_at: '2026-11-29T08:00:00Z' }] }));
  const saved = { key: process.env.QX_LLM_API_KEY, endpoint: process.env.QX_LLM_ENDPOINT, model: process.env.QX_LLM_MODEL };
  delete process.env.QX_LLM_API_KEY; delete process.env.QX_LLM_ENDPOINT; delete process.env.QX_LLM_MODEL;
  try {
    const run = await runOnce({ root, fixture, approve: [] });
    assert.equal(run.counts.signals, 1);
    const candidates = (await listJson(root, 'candidates')).filter((item) => item.run_id === run.run_id && item.candidate_id === 'candidate_chain-1');
    assert.equal(candidates.length, 1);
    assert.equal(candidates[0].unscored, true);
    assert.equal(candidates[0].unscored_reason, 'LLM_KEY_MISSING');
    const result = await reviewOnce({ root, runId: run.run_id, approve: ['candidate_chain-1'], reviewer: 'tester', reviewMode: 'ai' });
    assert.notEqual(result.publication.status, 'NO_PUBLISHED_SNAPSHOT');
    const snapshot = await readCurrentSnapshot(root);
    assert.ok(snapshot);
    assert.equal(snapshot.items.length, 1);
  } finally {
    if (saved.key === undefined) delete process.env.QX_LLM_API_KEY; else process.env.QX_LLM_API_KEY = saved.key;
    if (saved.endpoint === undefined) delete process.env.QX_LLM_ENDPOINT; else process.env.QX_LLM_ENDPOINT = saved.endpoint;
    if (saved.model === undefined) delete process.env.QX_LLM_MODEL; else process.env.QX_LLM_MODEL = saved.model;
  }
});
