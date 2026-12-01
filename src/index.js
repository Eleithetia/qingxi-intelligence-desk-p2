#!/usr/bin/env node
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadConfig, createRunManifest } from './config.js';
import { ROOT, readJson, isoNow, safeFileId } from './util.js';
import { assertEntryHash, computeEntryHash, computeProvenanceHash } from './hashing.js';
import { initStore, appendRaw, appendJson, writeRunManifest, listJson } from './store.js';
import { normalizeSignal } from './sources/normalize.js';
import { adaptersForSources } from './sources/adapters.js';
import { createRequestBudget } from './sources/fetch.js';
import { scoreCandidate, llmConfig } from './scoring/score.js';
import { mergeSignals } from './merge.js';
import { hasPendingChecks, recordReview, hasClosedChecks } from './reviews.js';
import { publishSnapshot, readCurrentSnapshot, NoPublishedSnapshotError, renderSnapshot } from './snapshot.js';
import { budgetStatus } from './scoring/budget.js';
import { attachChecks } from './checks.js';

function sourceDefinition(config, signal) {
  return config.sources.sources.find((source) => source.id === signal.source_id || source.id === signal.source_provenance?.source_id) || null;
}

function applyLockedSourceConfig(config, signal) {
  const definition = sourceDefinition(config, signal);
  if (!definition) return normalizeSignal(signal);
  const publisher = signal.source_provenance?.publisher || signal.publisher || definition.publisher || null;
  const rating = definition.source_rating || null;
  return normalizeSignal({
    ...signal,
    source_provenance: undefined, provenance: undefined, raw_ref: null, text_ref: null,
    source_id: definition.id,
    source_rating: rating,
    publisher,
    identifier: signal.identifier ?? signal.source_provenance?.identifier ?? signal.metadata?.identifier,
    version: signal.version ?? signal.source_provenance?.version ?? signal.metadata?.version,
    metadata: { ...(signal.metadata || {}), source_id: definition.id, publisher, rating_source: 'config', config_source_version: config.config_version }
  });
}

/** Recompute the derived entry hash and reject stale/pre-set hashes. */
function entryHashFor(signal) {
  return assertEntryHash(signal);
}

function withEntryHash(signal) {
  const entryHash = entryHashFor(signal);
  const provenanceHash = computeProvenanceHash(signal);
  return {
    ...signal,
    entry_hash: entryHash,
    candidate_hash: entryHash,
    source_provenance: { ...(signal.source_provenance || {}), entry_hash: entryHash, provenance_hash: provenanceHash },
    provenance: { ...(signal.provenance || {}), entry_hash: entryHash, provenance_hash: provenanceHash }
  };
}

function rebindEntryHash(signal) {
  const hashable = {
    ...signal,
    entry_hash: undefined,
    candidate_hash: undefined,
    source_provenance: signal.source_provenance ? { ...signal.source_provenance, entry_hash: undefined, provenance_hash: undefined } : undefined,
    provenance: signal.provenance ? { ...signal.provenance, entry_hash: undefined, provenance_hash: undefined } : undefined
  };
  const entryHash = computeEntryHash(hashable);
  const provenanceHash = computeProvenanceHash(hashable);
  return {
    ...signal,
    entry_hash: entryHash,
    candidate_hash: entryHash,
    source_provenance: { ...(signal.source_provenance || {}), entry_hash: entryHash, provenance_hash: provenanceHash },
    provenance: { ...(signal.provenance || {}), entry_hash: entryHash, provenance_hash: provenanceHash }
  };
}

function sourceAttemptCount(definition) {
  if (definition.type === 'paper') return definition.endpoint ? 1 : 0;
  if (definition.type === 'code') return Math.min(8, (definition.repositories || []).length);
  if (definition.type === 'official') return Math.min(8, (definition.feeds || []).length);
  return 0;
}

/** Collect all adapters under one abort controller and one request budget. */
export async function collectWithDeadline(definitions, manifest, { signal: externalSignal } = {}) {
  const limits = manifest.limits || {};
  const maxUrls = limits.max_urls ?? limits.maxUrls;
  const expectedAttempts = definitions.reduce((total, definition) => total + sourceAttemptCount(definition), 0);
  if (maxUrls != null && expectedAttempts > Number(maxUrls)) {
    throw Object.assign(new Error(`configured sources require ${expectedAttempts} URL attempts, max_urls is ${maxUrls}`), { code: 'CONFIG_MAX_URLS', expectedAttempts, maxUrls: Number(maxUrls) });
  }
  const batchController = new AbortController();
  let deadlineFired = false;
  let externalAborted = false;
  let onExternalAbort;
  if (externalSignal) {
    onExternalAbort = () => {
      externalAborted = true;
      batchController.abort(externalSignal.reason);
    };
    if (externalSignal.aborted) onExternalAbort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => {
    deadlineFired = true;
    batchController.abort(new DOMException('batch deadline exceeded', 'TimeoutError'));
  }, Number(limits.batch_deadline_ms ?? 120_000));
  const requestBudget = createRequestBudget({
    max_urls: maxUrls,
    concurrency: limits.concurrency,
  });
  const signals = [];
  try {
    const adapterOptions = {
      signal: batchController.signal,
      requestBudget,
      fetchOptions: { ...limits, timeoutMs: limits.per_url_timeout_ms, signal: batchController.signal, requestBudget }
    };
    // Start every adapter together, but let requestBudget enforce the actual
    // network concurrency. On deadline, abort first and still await every
    // adapter so no fetch promise is left orphaned.
    const settled = await Promise.allSettled(adaptersForSources(definitions).map((adapter) => adapter.collect(adapterOptions)));
    const rejected = settled.find((result) => result.status === 'rejected');
    if (rejected) throw rejected.reason;
    if (externalAborted || externalSignal?.aborted) throw Object.assign(new Error('batch cancelled'), { code: 'CANCELLED' });
    if (deadlineFired) throw Object.assign(new Error('batch deadline exceeded'), { code: 'BATCH_DEADLINE' });
    for (const result of settled) signals.push(...result.value);
    return signals;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function runOnce({ root = ROOT, fixture = null, approve = [] } = {}) {
  if (approve.includes('all') && !fixture) throw Object.assign(new Error('--approve all is allowed only with --fixture'), { code: 'APPROVE_ALL_FIXTURE_ONLY' });
  const config = await loadConfig(root);
  await initStore(root);
  const manifest = await createRunManifest(config, { mode: fixture ? 'fixture' : 'public', budgetLimit: config.budgetLimit });
  await writeRunManifest(root, manifest);
  let signals = [];
  if (fixture) {
    const fixturePath = path.isAbsolute(fixture) ? fixture : path.join(root, fixture);
    const fixtureData = await readJson(fixturePath);
    signals = (Array.isArray(fixtureData) ? fixtureData : fixtureData.signals || []).map((signal) => applyLockedSourceConfig(config, normalizeSignal(signal)));
  } else {
    const definitions = config.sources.sources.filter((source) => source.enabled !== false);
    signals = (await collectWithDeadline(definitions, manifest)).map((signal) => applyLockedSourceConfig(config, signal));
  }
  const rawSignals = [];
  for (const signal of signals) {
    const prepared = withEntryHash(signal);
    rawSignals.push(await appendRaw(root, prepared, prepared.body || ''));
  }
  const candidates = [];
  for (const signal of rawSignals) {
    const candidateId = `candidate_${signal.signal_id}`;
    const checked = attachChecks({
      ...signal, candidate_id: candidateId, title: signal.page_title, summary: signal.summary,
      source_url: signal.source_url, final_url: signal.final_url, run_id: manifest.run_id,
      config_hash: manifest.config_hash, config_version: manifest.config_version, prompt_version: manifest.prompt_version,
      prompt_template_version: manifest.prompt_template_version,
      rating_source: signal.metadata?.rating_source || 'unknown'
    });
    const candidateEntryHash = computeEntryHash(checked);
    const candidateProvenanceHash = computeProvenanceHash(checked);
    const base = {
      ...checked,
      entry_hash: candidateEntryHash,
      candidate_hash: candidateEntryHash,
      source_provenance: { ...(checked.source_provenance || {}), entry_hash: candidateEntryHash, provenance_hash: candidateProvenanceHash },
      provenance: { ...(checked.provenance || {}), entry_hash: candidateEntryHash, provenance_hash: candidateProvenanceHash }
    };
    let score;
    if (signal.fetch_status !== 'ok') {
      score = {
        llm_state: 'not_run', score_failed: false, score_skipped: true, score_skip_reason: 'FETCH_NOT_OK',
        skip_reason: signal.skip_reason || 'FETCH_NOT_OK', blind_input: null,
        prompt_version: manifest.prompt_version, prompt_template_version: manifest.prompt_template_version,
        unscored: true, unscored_reason: signal.skip_reason || 'FETCH_NOT_OK'
      };
    } else {
      score = await scoreCandidate(base, {
        root,
        rubricText: config.rubric,
        budgetLimit: config.budgetLimit ?? 100,
        promptVersion: config.prompt_version,
        promptTemplateVersion: config.prompt_template_version
      });
    }
    const merged = {
      ...base, ...score,
      fetch_skip_reason: signal.skip_reason || null,
      score_skip_reason: score.score_skip_reason || (score.score_failed ? score.skip_reason : null),
      skip_reason: score.skip_reason ?? signal.skip_reason ?? null
    };
    // The canonical review-content projection includes scoring fields, so the
    // entry/candidate hashes must be recomputed AFTER the score is merged.
    // Hashing earlier leaves stored candidates failing assertCandidateIntegrity,
    // which makes cross-run review records unable to bind (see reviewOnce).
    const entryHash = computeEntryHash(merged);
    const provenanceHash = computeProvenanceHash(merged);
    candidates.push({
      ...merged,
      entry_hash: entryHash, candidate_hash: entryHash,
      source_provenance: { ...(merged.source_provenance || {}), entry_hash: entryHash, provenance_hash: provenanceHash },
      provenance: { ...(merged.provenance || {}), entry_hash: entryHash, provenance_hash: provenanceHash }
    });
  }
  const mergeable = candidates.filter((candidate) => !['failed', 'partial'].includes(candidate.fetch_status));
  const events = mergeSignals(mergeable).map((event) => ({ ...event, run_id: manifest.run_id, config_hash: manifest.config_hash, prompt_version: manifest.prompt_version }));
  const eventByCandidate = new Map();
  for (const event of events) for (const member of event.members) eventByCandidate.set(member.candidate_id || member.signal_id, event);
  const enrichedCandidates = candidates.map((candidate) => {
    const event = eventByCandidate.get(candidate.candidate_id || candidate.signal_id);
    const enriched = event ? { ...candidate, event_id: event.event_id, independence_group: event.independence_group, fact_confidence: { ...(candidate.fact_confidence || {}), independence_group: event.independence_group } } : candidate;
    // Publication membership enriches fact_confidence, which is part of the
    // canonical review-content projection: re-hash so stored candidates keep
    // passing assertCandidateIntegrity and cross-run reviews can bind.
    const entryHash = computeEntryHash(enriched);
    const provenanceHash = computeProvenanceHash(enriched);
    return {
      ...enriched,
      entry_hash: entryHash, candidate_hash: entryHash,
      source_provenance: { ...(enriched.source_provenance || {}), entry_hash: entryHash, provenance_hash: provenanceHash },
      provenance: { ...(enriched.provenance || {}), entry_hash: entryHash, provenance_hash: provenanceHash }
    };
  });
  for (const candidate of enrichedCandidates) {
    await appendJson(root, 'candidates', { ...candidate, storage_id: `${candidate.candidate_id}_${manifest.run_id}` }, 'candidate');
  }
  for (const event of events) await appendJson(root, 'evidence', { ...event, evidence_id: event.event_id, storage_id: `${event.event_id}_${manifest.run_id}` }, 'evidence');
  if (approve.includes('all')) {
    // Fixture auto-approval is still subject to the human-check isolation gate.
    for (const candidate of enrichedCandidates.filter((item) => item.fetch_status === 'ok' && !hasPendingChecks(item))) {
      await recordReview(root, {
        candidate_id: candidate.candidate_id, event_id: eventByCandidate.get(candidate.candidate_id)?.event_id,
        decision: 'approve', reviewed_by: 'cli-fixture', evidence_status: 'reviewed', review_mode: 'fixture',
        run_id: manifest.run_id, config_hash: manifest.config_hash, prompt_version: manifest.prompt_version,
        prompt_template_version: manifest.prompt_template_version,
        candidate_hash: candidate.candidate_hash,
        check_results: candidate.checks || []
      });
    }
  } else {
    for (const id of approve) {
      const candidate = enrichedCandidates.find((item) => item.candidate_id === id);
      if (!candidate) throw Object.assign(new Error(`Cannot review candidate outside current run: ${id}`), { code: 'REVIEW_CANDIDATE_NOT_FOUND' });
      if (hasPendingChecks(candidate)) throw Object.assign(new Error(`Cannot approve candidate while checks are pending: ${id}`), { code: 'CHECKS_PENDING' });
      await recordReview(root, {
        candidate_id: id, event_id: eventByCandidate.get(id)?.event_id, decision: 'approve', reviewed_by: 'cli',
        evidence_status: 'reviewed', run_id: manifest.run_id, config_hash: manifest.config_hash,
        prompt_version: manifest.prompt_version, prompt_template_version: manifest.prompt_template_version,
        candidate_hash: candidate.candidate_hash,
        check_results: candidate.checks || []
      });
    }
  }
  manifest.finished_at = isoNow(); manifest.status = 'completed';
  manifest.counts = {
    signals: signals.length, candidates: enrichedCandidates.length, events: events.length,
    fetch_failed: enrichedCandidates.filter((candidate) => ['failed', 'partial'].includes(candidate.fetch_status)).length,
    score_skipped: enrichedCandidates.filter((candidate) => candidate.score_skipped).length,
    score_failed: enrichedCandidates.filter((candidate) => candidate.score_failed).length,
    checks_triggered: enrichedCandidates.reduce((total, candidate) => total + (candidate.checks?.length || 0), 0)
  };
  let publication = null;
  try { publication = await publishSnapshot(root, { runManifest: manifest, candidates: enrichedCandidates, events }); } catch (error) { if (!(error instanceof NoPublishedSnapshotError)) throw error; }
  if (!publication) {
    manifest.counts.publish_candidates = 0;
    manifest.counts.publish_items = 0;
    manifest.counts.publish_truncated = 0;
    manifest.counts.publish_truncated_ids = [];
  }
  await writeRunManifest(root, manifest);
  const reviewChecklist = config.reviewRequired ? await writeReviewChecklist(root, manifest, enrichedCandidates) : null;
  return { run_id: manifest.run_id, manifest, counts: manifest.counts, llm_skipped: manifest.counts.score_skipped, publication: publication ? { run_id: publication.run_id, file: publication.file } : { status: 'NO_PUBLISHED_SNAPSHOT' }, review_checklist: reviewChecklist };
}

/** 500/1000 档额外程序：落一份待复核清单，评分结果全部可追溯，人工复核后才可发布。 */
async function writeReviewChecklist(root, manifest, candidates) {
  const scored = candidates.filter((candidate) => typeof candidate.score === 'number').sort((a, b) => b.score - a.score);
  const lines = [
    `# 情报台复核清单（大预算档位）`,
    ``,
    `- run_id: ${manifest.run_id}`,
    `- 档位: ${manifest.budget_limit ?? '?'} 次/日`,
    `- 本档位要求人工复核后才允许发布。逐条核对后，对认可的候选用 \`node src/index.js run --approve <id1>,<id2>\` 发布。`,
    `- 已评分候选 ${scored.length} 条（按分数降序）：`,
    ``
  ];
  for (const candidate of scored) {
    const title = String(candidate.title || candidate.page_title || '(无标题)').trim();
    lines.push(`## ${candidate.score} 分 — ${title}`);
    lines.push(``);
    lines.push(`- candidate_id: ${candidate.candidate_id || candidate.signal_id}`);
    lines.push(`- 来源: ${candidate.source_url || candidate.final_url || '(未知)'}`);
    lines.push(`- 盲化输入摘要: ${String(candidate.blind_input?.summary || '').slice(0, 160) || '(无)'}`);
    lines.push(``);
  }
  if (!scored.length) lines.push('本轮无出分候选（可能预算耗尽或抓取失败）。', '');
  const reportsDir = path.join(root, 'reports');
  await fs.mkdir(reportsDir, { recursive: true });
  const file = path.join(reportsDir, `review-checklist-${manifest.run_id}.md`);
  await fs.writeFile(file, lines.join('\n'), 'utf8');
  return file;
}

/**
 * Cross-run review gate: record approve/reject/stale decisions for the
 * candidates of a finished run, then attempt publication. Unlike --approve
 * inside `run` (which only sees the current run), this re-opens a past run's
 * manifest + candidates + persisted evidence, so a review that happens after
 * the run (human, or an external evaluator such as Kimi) can still publish.
 * The binding stays strict: review records carry the run's own run_id,
 * config_hash, prompt versions and candidate_hash, so stale or mismatched
 * reviews cannot authorize publication.
 */
export async function reviewOnce({ root = ROOT, runId, approve = [], reject = [], stale = [], reviewer = 'cli', reviewMode = 'human', notes = '', methodTags = [], checkResultsById = {} } = {}) {
  if (!runId || typeof runId !== 'string') throw new Error('review requires --run <run_id>');
  const runIdSafe = safeFileId(runId);
  const manifestFile = path.join(root, 'data', 'candidates', `run-${runIdSafe}.manifest.json`);
  const manifest = await readJson(manifestFile, null);
  if (!manifest) throw Object.assign(new Error(`No manifest found for run: ${runId}`), { code: 'RUN_NOT_FOUND' });
  const candidates = (await listJson(root, 'candidates')).filter((item) => item.run_id === runId && item.candidate_id);
  const byId = new Map(candidates.map((candidate) => [candidate.candidate_id, candidate]));
  const targets = [];
  for (const [decision, ids] of [['approve', approve], ['reject', reject], ['stale', stale]]) {
    for (const id of ids) targets.push({ id, decision });
  }
  // Phase 1 — validate the whole batch before writing anything. Review records
  // are append-only, so a batch that fails halfway would otherwise leave a
  // partially recorded decision set behind (and possibly a spurious publish).
  const seen = new Map();
  const prepared = [];
  for (const { id, decision } of targets) {
    const candidate = byId.get(id);
    if (!candidate) throw Object.assign(new Error(`Cannot review candidate outside run ${runId}: ${id}`), { code: 'REVIEW_CANDIDATE_NOT_FOUND' });
    if (seen.has(id)) throw Object.assign(new Error(`Conflicting review decisions for candidate: ${id}`), { code: 'REVIEW_DECISION_CONFLICT' });
    seen.set(id, decision);
    const suppliedResults = Array.isArray(checkResultsById[id]) ? checkResultsById[id] : null;
    if (decision === 'approve' && hasPendingChecks(candidate) && !(suppliedResults && hasClosedChecks(candidate, suppliedResults))) {
      throw Object.assign(new Error(`Cannot approve candidate while checks are pending: ${id}`), { code: 'CHECKS_PENDING' });
    }
    prepared.push({ candidate, suppliedResults, decision });
  }
  // Phase 2 — record only after every target passed validation.
  for (const { candidate, suppliedResults, decision } of prepared) {
    await recordReview(root, {
      candidate_id: candidate.candidate_id, event_id: candidate.event_id || null, decision, reviewed_by: reviewer,
      evidence_status: 'reviewed', run_id: manifest.run_id, config_hash: manifest.config_hash,
      prompt_version: manifest.prompt_version, prompt_template_version: manifest.prompt_template_version,
      candidate_hash: candidate.candidate_hash,
      check_results: suppliedResults || candidate.checks || [], review_mode: reviewMode, notes, method_tags: methodTags
    });
  }
  let publication = null;
  try {
    publication = await publishSnapshot(root, { runManifest: manifest, candidates, events: [] });
  } catch (error) {
    if (!(error instanceof NoPublishedSnapshotError)) throw error;
  }
  return {
    run_id: runId, reviewed: targets.map(({ id, decision }) => ({ candidate_id: id, decision })),
    publication: publication ? { run_id: publication.run_id, file: publication.file, item_count: publication.items.length, publish_truncated: publication.publish_truncated } : { status: 'NO_PUBLISHED_SNAPSHOT' }
  };
}

export async function main(argv = process.argv.slice(2)) {
  const command = argv[0] || 'status';
  const root = ROOT;
  if (command === 'status') {
    const config = await loadConfig(root); const budget = await budgetStatus(root); const current = await readCurrentSnapshot(root); const llm = llmConfig();
    console.log(JSON.stringify({ ok: true, node: process.version, config_hash: config.configHash, prompt_version: config.prompt_version, prompt_template_version: config.prompt_template_version, llm_state: llm.state, llm_reason: llm.reason || null, budget: { date: budget.date, reserved: budget.reserved, consumed: budget.consumed, limit: budget.limit, available: budget.available, events: budget.events?.length || 0 }, publication: current ? { run_id: current.run_id, item_count: current.items.length, evidence_status: current.evidence_status } : { status: 'NO_PUBLISHED_SNAPSHOT' } }, null, 2)); return;
  }
  if (command === 'brief') {
    const current = await readCurrentSnapshot(root); if (!current) { console.log('NO_PUBLISHED_SNAPSHOT'); return; } console.log(renderSnapshot(current)); return;
  }
  if (command === 'run') {
    const fixtureIndex = argv.indexOf('--fixture'); const fixture = fixtureIndex >= 0 ? argv[fixtureIndex + 1] : null; const approveIndex = argv.indexOf('--approve'); const approve = approveIndex >= 0 ? String(argv[approveIndex + 1] || '').split(',').filter(Boolean) : [];
    console.log(JSON.stringify(await runOnce({ root, fixture, approve }), null, 2)); return;
  }
  if (command === 'review') {
    const opt = (name) => { const index = argv.indexOf(name); return index >= 0 ? argv[index + 1] : null; };
    const runId = opt('--run');
    const approve = String(opt('--approve') || '').split(',').filter(Boolean);
    const reject = String(opt('--reject') || '').split(',').filter(Boolean);
    const stale = String(opt('--stale') || '').split(',').filter(Boolean);
    const reviewer = opt('--reviewer') || 'cli';
    const reviewMode = opt('--review-mode') || 'human';
    const notes = opt('--notes') || '';
    const methodTags = String(opt('--method-tags') || '').split(',').filter(Boolean);
    const checkResultsFile = opt('--check-results');
    let checkResultsById = {};
    if (checkResultsFile) {
      const loaded = await readJson(checkResultsFile, null);
      if (!loaded || typeof loaded !== 'object' || Array.isArray(loaded)) throw new Error('Invalid --check-results file: expected a JSON object mapping candidate_id to check result arrays');
      for (const [candidateId, results] of Object.entries(loaded)) {
        if (!Array.isArray(results)) throw new Error(`Invalid --check-results entry for ${candidateId}: expected an array`);
        checkResultsById[candidateId] = results;
      }
    }
    console.log(JSON.stringify(await reviewOnce({ root, runId, approve, reject, stale, reviewer, reviewMode, notes, methodTags, checkResultsById }), null, 2)); return;
  }
  throw new Error(`Unknown command: ${command}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => { console.error(JSON.stringify({ error: error.code || 'FAILED', message: error.message }, null, 2)); process.exitCode = 1; });
