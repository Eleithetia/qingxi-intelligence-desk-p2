# Opus safe retry frozen material

仅包含防御性数据完整性、审核状态机、合并和 P3 query-plan 资料；不含网络安全/地址解析/凭据/锁实现。


===== FILE: config/sources.json =====

{
  "config_version": "p2-v1",
  "sources": [
    {"id":"arxiv","type":"paper","enabled":true,"source_rating":"C","endpoint":"https://export.arxiv.org/api/query","categories":["cs.AI","cs.LG","q-bio.NC"]},
    {"id":"biorxiv","type":"paper","enabled":true,"source_rating":"C","endpoint":"https://api.biorxiv.org/details/biorxiv/","categories":["neuroscience"]},
    {"id":"github","type":"code","enabled":true,"source_rating":"S","endpoint":"https://api.github.com","repositories":["edge0-ai/Edge0","google-ai-edge/LiteRT-LM"]},
    {"id":"official-rss","type":"official","source_rating":"S","feeds":["https://blog.google/technology/ai/rss/","https://ai.google.dev/rss.xml"]},
    {"id":"community","type":"community","enabled":false,"source_rating":"C","experimental":true,"note":"P2 只保留适配器接口，不纳入默认主体"}
  ]
}


===== FILE: config/profile.md =====

# 兴趣主题

- 神经科学、脑科学与意识研究
- AI、大模型、端侧推理、NPU、记忆系统与 Agent
- 心理学、精神分析与哲学
- 文学创作与叙事理论
- 数码硬件与移动生态
- 医学健康（常见病）
- 人文社科、历史与经济大势
- 美食与食品科学

本文件只描述兴趣范围，不定义事实可信度、来源等级或发布门槛。


===== FILE: config/rules.md =====

# 路由与核读规则

- 默认只接收公开 HTTP(S) 内容；需登录的来源记录 AUTH_REQUIRED，不存 cookie。
- 单轮最多 8 个 URL、并发上限 3、单 URL 超时 20 秒；失败隔离，不吞配置/写入/安全错误。
- 来源等级、来源权重不进入盲化评分输入，评分后才结算。
- S 级判定基于兴趣加权前分数；未人工核读的候选不得进入必读发布。
- 每日 LLM 评分最多 40 次；预算在调用前预留，失败调用仍计入已预留次数。
- 跨源合并只用确定性 URL/标识/标题规则，不调用 LLM；不能确认的独立性标记 unknown。


===== FILE: config/methodology.md =====

# 三层判断声明

## 事实可信度
依据原文、方法、版本、数据和可复核证据判断；不使用用户偏好替代事实证据。

## 新闻重要性
依据相关性、影响范围和时效判断；不把喜欢的来源直接等同于重要。

## 研究解释
明确所采用的理论或分析框架，并保留替代解释；解释不冒充中立事实。

发布记录必须保留 method_tags、perspective_note、alternative_explanations、evidence_status、reviewed_by、reviewed_at。


===== FILE: src/config.js =====

import path from 'node:path';
import { readJson, readText, sha256, hashObject, ROOT } from './util.js';
import { PROMPT_VERSION } from './scoring/prompt.js';

export async function loadConfig(root = ROOT) {
  const configDir = path.join(root, 'config');
  const [profile, rules, sources, methodology, rubric] = await Promise.all([
    readText(path.join(configDir, 'profile.md')),
    readText(path.join(configDir, 'rules.md')),
    readJson(path.join(configDir, 'sources.json')),
    readText(path.join(configDir, 'methodology.md')),
    readText(path.join(configDir, 'rubric.md'))
  ]);
  if (!sources || !Array.isArray(sources.sources)) throw new Error('Invalid config/sources.json: sources[] is required');
  const configHash = hashObject({ profile, rules, sources, methodology, rubric });
  return {
    root,
    configDir,
    profile,
    rules,
    sources,
    methodology,
    rubric,
    configHash,
    config_version: sources.config_version || `p2-${configHash.slice(0, 8)}`,
    profile_id: sha256(profile).slice(0, 12),
    rules_version: sha256(rules).slice(0, 12),
    methodology_version: sha256(methodology).slice(0, 12),
    prompt_version: sha256(rubric).slice(0, 10),
    prompt_template_version: PROMPT_VERSION(rubric)
  };
}

export async function createRunManifest(config, options = {}) {
  const runId = options.runId || `${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}_${Math.random().toString(16).slice(2, 10)}`;
  return {
    schema_version: 'p2.run.v1',
    run_id: runId,
    started_at: new Date().toISOString(),
    config_hash: config.configHash,
    config_version: config.config_version,
    methodology_version: config.methodology_version,
    prompt_version: config.prompt_version,
    prompt_template_version: config.prompt_template_version,
    profile_id: config.profile_id,
    rules_version: config.rules_version,
    profile_snapshot_hash: sha256(config.profile),
    rules_snapshot_hash: sha256(config.rules),
    rubric_snapshot_hash: sha256(config.rubric),
    source_ids: config.sources.sources.filter((source) => source.enabled !== false).map((source) => source.id),
    mode: options.mode || 'offline',
    limits: { max_urls: 8, concurrency: 3, per_url_timeout_ms: 20_000, batch_deadline_ms: 120_000, max_redirects: 3, max_bytes: 2_000_000 },
    review_binding: {
      schema_version: 'p2.review-binding.v1',
      run_id: runId,
      config_hash: config.configHash,
      prompt_version: config.prompt_version,
      prompt_template_version: config.prompt_template_version,
      require_entry_hash: true,
      require_candidate_hash: true
    },
    status: 'started'
  };
}


===== FILE: src/hashing.js =====

import { sha256 } from './util.js';
import { canonicalizeUrl } from './security/url.js';

function canonicalUrl(value) {
  if (!value) return null;
  try { return canonicalizeUrl(String(value)); } catch { return String(value); }
}

/**
 * Canonical identity for one derived feed entry. Volatile scoring/review fields
 * and parent-feed hashes are intentionally excluded so every trust boundary can
 * recompute the same digest from the entry itself.
 */
export function computeEntryHash(entry = {}) {
  return sha256(JSON.stringify({
    source_url: canonicalUrl(entry.source_url),
    final_url: canonicalUrl(entry.final_url),
    source_type: entry.source_type || null,
    page_title: entry.page_title || entry.title || null,
    published_at: entry.published_at || null,
    identifier: entry.identifier || entry.metadata?.identifier || null,
    version: entry.version || entry.metadata?.version || null,
    text: entry.text_body ?? entry.body ?? entry.summary ?? ''
  }));
}

export function assertEntryHash(entry = {}) {
  const expected = computeEntryHash(entry);
  const supplied = [entry.entry_hash, entry.candidate_hash, entry.source_provenance?.entry_hash, entry.provenance?.entry_hash].filter(Boolean);
  if (supplied.some((hash) => hash !== expected)) {
    const error = new Error('entry hash does not match canonical entry fields');
    error.code = 'ENTRY_HASH_MISMATCH';
    error.expected = expected;
    throw error;
  }
  return expected;
}


===== FILE: src/index.js =====

#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, createRunManifest } from './config.js';
import { ROOT, readJson, isoNow } from './util.js';
import { assertEntryHash } from './hashing.js';
import { initStore, appendRaw, appendJson, writeRunManifest } from './store.js';
import { normalizeSignal } from './sources/normalize.js';
import { adaptersForSources } from './sources/adapters.js';
import { createRequestBudget } from './sources/fetch.js';
import { scoreCandidate, llmConfig } from './scoring/score.js';
import { mergeSignals } from './merge.js';
import { hasPendingChecks, recordReview } from './reviews.js';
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
  return {
    ...signal,
    entry_hash: entryHash,
    source_provenance: { ...(signal.source_provenance || {}), entry_hash: entryHash },
    provenance: { ...(signal.provenance || {}), entry_hash: entryHash }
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
  const manifest = await createRunManifest(config, { mode: fixture ? 'fixture' : 'public' });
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
    const base = attachChecks({
      ...signal, candidate_id: candidateId, candidate_hash: entryHashFor(signal), entry_hash: entryHashFor(signal), title: signal.page_title, summary: signal.summary,
      source_url: signal.source_url, final_url: signal.final_url, run_id: manifest.run_id,
      config_hash: manifest.config_hash, config_version: manifest.config_version, prompt_version: manifest.prompt_version,
      prompt_template_version: manifest.prompt_template_version,
      rating_source: signal.metadata?.rating_source || 'unknown'
    });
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
        promptVersion: config.prompt_version,
        promptTemplateVersion: config.prompt_template_version
      });
    }
    candidates.push({
      ...base, ...score,
      fetch_skip_reason: signal.skip_reason || null,
      score_skip_reason: score.score_skip_reason || (score.score_failed ? score.skip_reason : null),
      skip_reason: score.skip_reason ?? signal.skip_reason ?? null
    });
  }
  const mergeable = candidates.filter((candidate) => !['failed', 'partial'].includes(candidate.fetch_status));
  const events = mergeSignals(mergeable).map((event) => ({ ...event, run_id: manifest.run_id, config_hash: manifest.config_hash, prompt_version: manifest.prompt_version }));
  const eventByCandidate = new Map();
  for (const event of events) for (const member of event.members) eventByCandidate.set(member.candidate_id || member.signal_id, event);
  const enrichedCandidates = candidates.map((candidate) => {
    const event = eventByCandidate.get(candidate.candidate_id || candidate.signal_id);
    return event ? { ...candidate, event_id: event.event_id, independence_group: event.independence_group, fact_confidence: { ...(candidate.fact_confidence || {}), independence_group: event.independence_group } } : candidate;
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
        candidate_hash: candidate.entry_hash || candidate.candidate_hash || null,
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
        candidate_hash: candidate.entry_hash || candidate.candidate_hash || null,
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
  return { run_id: manifest.run_id, manifest, counts: manifest.counts, llm_skipped: manifest.counts.score_skipped, publication: publication ? { run_id: publication.run_id, file: publication.file } : { status: 'NO_PUBLISHED_SNAPSHOT' } };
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
  throw new Error(`Unknown command: ${command}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => { console.error(JSON.stringify({ error: error.code || 'FAILED', message: error.message }, null, 2)); process.exitCode = 1; });


===== FILE: src/merge.js =====

import { canonicalizeUrl } from './security/url.js';
import { sha256, normalizeWhitespace } from './util.js';

function identityFor(item) {
  const urls = [item.final_url, item.source_url].filter(Boolean).map(String);
  const provenance = item.source_provenance || {};
  const metadata = item.metadata || {};
  for (const url of urls) {
    const doi = url.match(/10\.\d{4,9}\/[^?#\s]+/i)?.[0];
    if (doi) return { key: `doi:${doi.toLowerCase()}`, family: `doi:${doi.toLowerCase()}`, kind: 'doi' };
    const arxiv = url.match(/(?:arxiv(?:\.org\/(?:abs|pdf)\/|:))([0-9]{4}\.\d{4,5}(?:v\d+)?)/i)?.[1];
    if (arxiv) {
      const key = `arxiv:${arxiv.replace(/v\d+$/, '')}`;
      return { key, family: key, kind: 'arxiv' };
    }
    const githubMatch = url.match(/github\.com\/([^/]+\/[^/?#]+)/i)?.[1];
    if (githubMatch) {
      const base = `github:${githubMatch.toLowerCase().replace(/\.git$/, '')}`;
      const releaseTag = url.match(/\/releases\/tag\/([^/?#]+)/i)?.[1] || null;
      const version = item.version || provenance.version || metadata.version || releaseTag || item.tag || metadata.tag || null;
      const commit = item.commit || provenance.commit || metadata.commit || null;
      const qualifier = version || commit;
      return { key: qualifier ? `${base}@${String(qualifier).toLowerCase()}` : base, family: base, kind: 'github' };
    }
  }
  return null;
}

function titleTokens(item) {
  return new Set(normalizeWhitespace(item.page_title || item.title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter((token) => token.length > 1 && !['the', 'a', 'an', 'of', 'for', 'and', 'with'].includes(token)));
}
function jaccard(a, b) { if (!a.size || !b.size) return 0; let common = 0; for (const token of a) if (b.has(token)) common += 1; return common / (a.size + b.size - common); }
function dateMs(item) { const value = item.published_at ? Date.parse(item.published_at) : NaN; return Number.isFinite(value) ? value : null; }

function sourceKey(item) {
  const provenance = item.source_provenance || {};
  const sourceId = item.source_id || provenance.source_id || item.metadata?.source_id || null;
  const publisher = item.publisher || provenance.publisher || item.metadata?.publisher || null;
  return `${sourceId || item.source_type || 'unknown'}|${publisher || 'unknown'}`;
}

function sameStableEvidence(a, b) {
  if (a.identity?.key && b.identity?.key && a.identity.key === b.identity.key) return true;
  return Boolean(a.canonicalUrl && b.canonicalUrl && a.canonicalUrl === b.canonicalUrl);
}

function stableKey(candidate) {
  return candidate.identity?.key || candidate.canonicalUrl || null;
}

function titleCompatible(a, b, titleThreshold, windowDays) {
  // A GitHub repository's different releases are distinct stable records;
  // title similarity must not collapse versions back into one event.
  if (a.identity?.kind === 'github' && b.identity?.kind === 'github'
    && a.identity.family === b.identity.family && a.identity.key !== b.identity.key) return false;
  if (a.date === null || b.date === null) return false;
  if (Math.abs(a.date - b.date) > windowDays * 86400000) return false;
  return jaccard(a.tokens, b.tokens) >= titleThreshold;
}

class DisjointSet {
  constructor(size) { this.parent = Array.from({ length: size }, (_, index) => index); }
  find(value) {
    let root = value;
    while (this.parent[root] !== root) root = this.parent[root];
    while (this.parent[value] !== value) { const next = this.parent[value]; this.parent[value] = root; value = next; }
    return root;
  }
  union(left, right) {
    const a = this.find(left); const b = this.find(right);
    if (a !== b) this.parent[b] = a;
  }
}

/**
 * Merge records without allowing title similarity to manufacture a stable
 * independence group. Stable identifier/canonical URL edges form the only
 * stable components; title edges can join an event, but never relabel stable
 * components. If title edges bridge multiple stable components, the event-level
 * independence group is unknown.
 */
export function mergeSignals(items = [], { titleThreshold = 0.62, windowDays = 45 } = {}) {
  const prepared = items.map((item) => {
    let canonicalUrl = null;
    try { canonicalUrl = canonicalizeUrl(item.final_url || item.source_url); } catch { canonicalUrl = String(item.final_url || item.source_url || ''); }
    const identity = identityFor(item);
    return { ...item, canonicalUrl, identity, tokens: titleTokens(item), date: dateMs(item), stable_key: stableKey({ identity, canonicalUrl }) };
  });
  if (prepared.length === 0) return [];

  // First build stable connected components using only exact identity/URL edges.
  const stable = new DisjointSet(prepared.length);
  const firstByStableKey = new Map();
  for (let index = 0; index < prepared.length; index += 1) {
    const key = prepared[index].stable_key;
    if (!key) continue;
    const previous = firstByStableKey.get(key);
    if (previous !== undefined) stable.union(previous, index);
    else firstByStableKey.set(key, index);
  }

  // Then form event components using title edges. This may bridge stable
  // components for context, but the stable component labels remain separate.
  const events = new DisjointSet(prepared.length);
  for (let left = 0; left < prepared.length; left += 1) {
    for (let right = left + 1; right < prepared.length; right += 1) {
      if (titleCompatible(prepared[left], prepared[right], titleThreshold, windowDays)) events.union(left, right);
    }
  }
  // Exact stable edges must remain in the same event even when titles differ.
  for (let index = 0; index < prepared.length; index += 1) {
    for (let other = index + 1; other < prepared.length; other += 1) {
      if (stable.find(index) === stable.find(other)) events.union(index, other);
    }
  }

  const stableMembers = new Map();
  for (let index = 0; index < prepared.length; index += 1) {
    const root = stable.find(index);
    if (!stableMembers.has(root)) stableMembers.set(root, []);
    stableMembers.get(root).push(index);
  }
  const stableLabels = new Map();
  for (const [root, memberIndexes] of stableMembers) {
    // A singleton stable identity has no independent corroborating peer and
    // therefore remains unknown; repeated stable evidence gets a group label.
    if (memberIndexes.length < 2) continue;
    const keys = memberIndexes.map((index) => prepared[index].identity?.key || prepared[index].canonicalUrl || prepared[index].signal_id || String(index)).sort();
    stableLabels.set(root, `ind_${sha256(keys.join('|')).slice(0, 12)}`);
  }

  const eventMembers = new Map();
  for (let index = 0; index < prepared.length; index += 1) {
    const root = events.find(index);
    if (!eventMembers.has(root)) eventMembers.set(root, []);
    eventMembers.get(root).push(index);
  }
  return [...eventMembers.values()].sort((a, b) => a[0] - b[0]).map((memberIndexes, index) => {
    const rawMembers = memberIndexes.map((memberIndex) => prepared[memberIndex]);
    const keys = rawMembers.map((member) => member.identity?.key || member.canonicalUrl || member.signal_id || String(index)).sort();
    const eventId = `event_${sha256(keys.join('|')).slice(0, 16)}`;
    const memberStableGroups = rawMembers.map((member) => stableLabels.get(stable.find(prepared.indexOf(member))) || 'unknown');
    const members = rawMembers.map((member, memberIndex) => {
      const independenceGroup = memberStableGroups[memberIndex];
      return {
        ...member,
        independence_group: independenceGroup,
        fact_confidence: { ...(member.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', evidence_refs: [] }), independence_group: independenceGroup }
      };
    });
    const stableRoots = new Set(rawMembers.map((member) => stable.find(prepared.indexOf(member))));
    const allStable = stableRoots.size === 1 && members.length > 0 && members.every((member) => member.independence_group !== 'unknown');
    const anyStable = members.some((member) => member.independence_group !== 'unknown');
    const eventIndependenceGroup = allStable ? members[0].independence_group : 'unknown';
    const evidence = members.map((member, memberIndex) => {
      const supports = members.some((other, otherIndex) => otherIndex !== memberIndex && sameStableEvidence(
        { identity: { key: member.identity_key }, canonicalUrl: member.canonical_url },
        { identity: { key: other.identity_key }, canonicalUrl: other.canonical_url }
      ));
      const conflictingVersion = member.identity_family && members.some((other, otherIndex) => otherIndex !== memberIndex && other.identity_family === member.identity_family && other.identity_key !== member.identity_key);
      return {
        signal_id: member.signal_id,
        source_ref: member.source_ref || member.final_url || member.source_url,
        source_provenance: member.source_provenance || null,
        source_type: member.source_type,
        source_rating: member.source_rating || null,
        relation: supports ? 'supports' : conflictingVersion ? 'contradicts' : 'context_only',
        independence_group: member.independence_group,
        verification: member.verification || { status: 'unverified', checks: [] },
        fact_confidence: { ...(member.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', evidence_refs: [] }), independence_group: member.independence_group }
      };
    });
    return {
      event_id: eventId,
      independence_group: eventIndependenceGroup,
      identity_keys: [...new Set(groupIdentityKeys(rawMembers))],
      members,
      evidence,
      source_count: new Set(rawMembers.map(sourceKey)).size,
      merged_by: allStable ? 'stable_identifier_or_canonical_url' : anyStable ? 'mixed_stable_and_title_similarity' : 'title_similarity',
      merge_confidence: allStable ? 'high' : 'low'
    };
  });
}

function groupIdentityKeys(members) {
  return members.map((member) => member.identity?.key || member.identity_key).filter(Boolean);
}

export function mergeCandidates(candidates, options = {}) {
  return mergeSignals(candidates, options);
}


===== FILE: src/reviews.js =====

import { appendJson, listJson } from './store.js';
import { isoNow, randomId } from './util.js';
import { assertEntryHash } from './hashing.js';

function candidateId(candidate) { return candidate?.candidate_id || candidate?.signal_id || null; }

/** The review binding must follow the derived entry, not a parent feed hash. */
export function candidateHash(candidate) {
  // Always recompute from canonical entry fields. A supplied stale hash is not
  // an authorization token; it is a tamper signal.
  return assertEntryHash(candidate || {});
}

function hasUsableCheckResult(check) {
  if (!check || !Object.hasOwn(check, 'result')) return false;
  const result = check.result;
  if (result === null || result === undefined) return false;
  if (typeof result === 'string') return result.trim().length > 0;
  if (Array.isArray(result)) return result.length > 0;
  if (typeof result === 'object') return Object.keys(result).length > 0;
  return true;
}

export function hasPendingChecks(value) {
  const checks = Array.isArray(value) ? value : (value?.checks || value?.verification?.checks || []);
  return checks.some((check) => {
    if (!check || check.triggered === false) return false;
    if (check.status === 'pending_human_review' || check.status === 'pending') return true;
    if (['completed', 'resolved', 'closed'].includes(check.status) && !hasUsableCheckResult(check)) return true;
    return Object.hasOwn(check, 'result') && !hasUsableCheckResult(check);
  });
}

/**
 * A candidate's pending checks may be closed by a review only when every
 * triggered check has a matching, version-compatible, non-pending result.
 * This is the explicit G6 completion boundary used by publication.
 */
export function hasClosedChecks(candidate, checkResults = []) {
  const checks = Array.isArray(candidate) ? candidate : (candidate?.checks || candidate?.verification?.checks || []);
  const triggered = checks.filter((check) => check && check.triggered !== false);
  if (!triggered.some((check) => hasPendingChecks([check]))) return true;
  if (!Array.isArray(checkResults)) return false;
  const byId = new Map(checkResults.filter(Boolean).map((result) => [result.check_id, result]));
  return triggered.every((check) => {
    const result = byId.get(check.check_id);
    if (!result || hasPendingChecks([result])) return false;
    if (check.template_version && result.template_version !== check.template_version) return false;
    if (!hasUsableCheckResult(result)) return false;
    return true;
  });
}

export function resolvedChecks(candidate, review = null) {
  const checks = candidate?.checks || candidate?.verification?.checks || [];
  const results = new Map((review?.check_results || []).filter(Boolean).map((result) => [result.check_id, result]));
  return checks.map((check) => {
    const result = results.get(check.check_id);
    if (!result || (check.template_version && result.template_version !== check.template_version) || !hasUsableCheckResult(result)) return check;
    return { ...check, ...result, status: result.status || 'completed' };
  });
}

export async function recordReview(root, {
  candidate_id, event_id = null, decision, reviewed_by, notes = '', method_tags = [],
  perspective_note = '', alternative_explanations = [], evidence_status = 'reviewed',
  run_id = null, config_hash = null, prompt_version = null, prompt_template_version = null,
  candidate_hash = null, check_results = [], review_mode = 'human'
}) {
  if (!candidate_id) throw new Error('review requires candidate_id');
  if (!['approve', 'reject', 'stale'].includes(decision)) throw new Error('review decision must be approve, reject, or stale');
  if (!reviewed_by) throw new Error('reviewed_by is required');
  if (decision === 'approve' && hasPendingChecks(check_results)) {
    const error = new Error('cannot approve while checks are pending');
    error.code = 'CHECKS_PENDING';
    throw error;
  }
  return appendJson(root, 'reviews', {
    review_id: randomId('review'), storage_id: run_id ? `${candidate_id}_${run_id}` : undefined, candidate_id, event_id, decision, notes, method_tags,
    perspective_note, alternative_explanations, evidence_status, reviewed_by, reviewed_at: isoNow(),
    run_id, config_hash, prompt_version, prompt_template_version, candidate_hash, check_results, review_mode
  }, 'review');
}

export async function latestReviews(root, {
  runId = null, configHash = null, promptVersion = null, promptTemplateVersion = null,
  strict = false, candidates = []
} = {}) {
  const reviews = await listJson(root, 'reviews');
  const candidateHashes = new Map(candidates.map((candidate) => [candidateId(candidate), candidateHash(candidate)]));
  const candidateById = new Map(candidates.map((candidate) => [candidateId(candidate), candidate]));
  const map = new Map();
  const blocked = new Set();
  for (const review of reviews.sort((a, b) => String(a.reviewed_at).localeCompare(String(b.reviewed_at)))) {
    const id = review.candidate_id;
    const sameRunConfig = review.run_id === runId && review.config_hash === configHash;
    const bindingValid = sameRunConfig
      && (!promptVersion || review.prompt_version === promptVersion)
      && (!promptTemplateVersion || review.prompt_template_version === promptTemplateVersion)
      && Boolean(review.candidate_hash)
      && candidateHashes.has(id)
      && candidateHashes.get(id) === review.candidate_hash;
    if (strict && !bindingValid) {
      // A malformed review from this run must not leave an older approval active.
      if (sameRunConfig) { map.delete(id); blocked.add(id); }
      continue;
    }
    const candidate = candidateById.get(id);
    const candidatePending = hasPendingChecks(candidate);
    const reviewPending = hasPendingChecks(review.check_results);
    const checksClosed = hasClosedChecks(candidate, review.check_results);
    if (review.decision === 'approve' && ((!checksClosed && candidatePending) || reviewPending)) {
      map.delete(id); blocked.add(id);
      continue;
    }
    blocked.delete(id);
    map.set(id, review);
  }
  // `blocked` is intentionally not returned: the map contains only reviews that
  // can participate in authorization, while reject/stale still supersede approvals.
  return map;
}

export async function approvedCandidateIds(root, options = {}) {
  const map = await latestReviews(root, options);
  return new Set([...map.entries()].filter(([, review]) => review.decision === 'approve' && !hasPendingChecks(review.check_results)).map(([id]) => id));
}


===== FILE: src/scoring/score.js =====

import { buildBlindInput, buildBlindPrompt, PROMPT_VERSION } from './prompt.js';
import { reserveBudget, settleBudget } from './budget.js';
import { assertSafeUrl, assertSafeUrlResolved } from '../security/url.js';
import { assertEntryHash } from '../hashing.js';

export function parseScoreResponse(raw) {
  if (typeof raw !== 'string') throw new Error('score response must be text');
  let text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = text.indexOf('{'); const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('score response does not contain a JSON object');
  text = text.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1');
  let value;
  try { value = JSON.parse(text); } catch (error) { throw new Error(`invalid score JSON: ${error.message}`); }
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 1 || !Object.hasOwn(value, 'score')) throw new Error('score JSON must contain only score');
  if (!Number.isInteger(value.score) || value.score < 0 || value.score > 100) throw new Error('score must be integer 0..100');
  return value.score;
}

export function llmConfig(env = process.env) {
  const key = env.QX_LLM_API_KEY || env.DEEPSEEK_API_KEY || '';
  const endpoint = env.QX_LLM_ENDPOINT || 'https://api.deepseek.com/chat/completions';
  const model = env.QX_LLM_MODEL || 'deepseek-flash';
  if (!key) return { state: 'missing', key: '', endpoint, model };
  try { assertSafeUrl(endpoint); } catch { return { state: 'misconfigured', key, endpoint, model, reason: 'invalid HTTP(S) endpoint' }; }
  return { state: 'available', key, endpoint, model };
}

export function createLlmClient(env = process.env, fetchImpl = fetch) {
  const config = llmConfig(env);
  return {
    state: config.state,
    config: { endpoint: config.endpoint, model: config.model },
    async score(input, prompt) {
      if (config.state !== 'available') {
        const error = new Error(config.state === 'missing' ? 'LLM API key is missing' : (config.reason || 'LLM is misconfigured'));
        error.code = config.state === 'missing' ? 'LLM_KEY_MISSING' : 'LLM_MISCONFIGURED';
        throw error;
      }
      let response;
      try {
        await assertSafeUrlResolved(config.endpoint);
        const timeoutMs = Number(env.QX_LLM_TIMEOUT_MS || 20_000);
        response = await fetchImpl(config.endpoint, { method: 'POST', headers: { authorization: `Bearer ${config.key}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: config.model, temperature: 0, messages: [{ role: 'system', content: prompt }, { role: 'user', content: JSON.stringify(input) }] }), signal: AbortSignal.timeout(timeoutMs), redirect: 'manual' });
      } catch (error) { error.code = error.name === 'TimeoutError' || error.name === 'AbortError' ? 'LLM_TIMEOUT' : 'LLM_TRANSPORT_FAILED'; throw error; }
      if (!response.ok) { const error = new Error(`LLM HTTP ${response.status}`); error.code = 'LLM_TRANSPORT_FAILED'; throw error; }
      const payload = await response.json();
      const content = payload?.choices?.[0]?.message?.content ?? payload?.output?.text ?? '';
      return parseScoreResponse(String(content));
    }
  };
}

/** Score twice with a reservation for both calls; one failed sample invalidates the candidate this round. */
export async function scoreCandidate(candidate, { root, rubricText, client, budgetLimit = 40, promptVersion = PROMPT_VERSION(rubricText), promptTemplateVersion = PROMPT_VERSION(rubricText) } = {}) {
  if (!root) throw new Error('scoreCandidate requires root for budget ledger');
  const scorer = client || createLlmClient();
  const entryHash = assertEntryHash(candidate);
  const base = {
    candidate_id: candidate.candidate_id || candidate.signal_id,
    entry_hash: entryHash,
    candidate_hash: entryHash,
    prompt_version: promptVersion,
    prompt_template_version: promptTemplateVersion,
    score_kind: 'blind_rubric',
    llm_state: scorer.state || 'available',
    score_failed: false,
    score_skipped: false,
    score_skip_reason: null,
    unscored: false,
    unscored_reason: null,
    blind_input: buildBlindInput(candidate),
    fact_confidence: candidate.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', independence_group: candidate.independence_group || null, evidence_refs: [] },
    news_importance: candidate.news_importance || { level: 'unknown', score: null, basis: [] },
    interest_score: candidate.interest_score ?? null
  };
  if (scorer.state === 'missing') return { ...base, score_skipped: true, score_skip_reason: 'LLM_KEY_MISSING', skip_reason: 'LLM_KEY_MISSING', unscored: true, unscored_reason: 'LLM_KEY_MISSING' };
  if (scorer.state === 'misconfigured') return { ...base, score_skipped: true, score_skip_reason: 'LLM_MISCONFIGURED', skip_reason: 'LLM_MISCONFIGURED', unscored: true, unscored_reason: 'LLM_MISCONFIGURED' };
  const reservation = await reserveBudget(root, 2, { limit: budgetLimit });
  if (!reservation.ok) return { ...base, llm_state: 'available', score_skipped: true, score_skip_reason: 'BUDGET_EXHAUSTED', skip_reason: 'BUDGET_EXHAUSTED', unscored: true, unscored_reason: 'BUDGET_EXHAUSTED' };
  const prompt = buildBlindPrompt(candidate, rubricText);
  const scores = [];
  try {
    for (let index = 0; index < 2; index += 1) scores.push(await scorer.score(base.blind_input, prompt));
    await settleBudget(root, reservation.token, 'completed', { limit: budgetLimit });
  } catch (error) {
    await settleBudget(root, reservation.token, error.code || 'failed', { limit: budgetLimit });
    return { ...base, llm_state: ['LLM_TRANSPORT_FAILED', 'LLM_TIMEOUT'].includes(error.code) ? 'misconfigured' : base.llm_state, score_failed: true, score_skip_reason: null, skip_reason: 'score_failed', unscored: true, unscored_reason: 'score_failed', score_error: error.message, score_error_code: error.code || 'SCORE_FAILED' };
  }
  const rawScore = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
  return { ...base, llm_state: 'available', raw_score: rawScore, sample_scores: scores, score: rawScore, is_s_tier: rawScore >= 90, skip_reason: null, score_skip_reason: null };
}


===== FILE: src/snapshot.js =====

import path from 'node:path';
import { promises as fs } from 'node:fs';
import { atomicWrite, atomicWriteJson, ensureDir, readJson, isoNow, randomId, sha256, stableStringify } from './util.js';
import { candidateHash, hasClosedChecks, hasPendingChecks, latestReviews, resolvedChecks } from './reviews.js';

export class NoPublishedSnapshotError extends Error { constructor() { super('NO_PUBLISHED_SNAPSHOT'); this.code = 'NO_PUBLISHED_SNAPSHOT'; } }

const MAX_PUBLISH_ITEMS = 5;
const PUBLICATION_LOCK_WAIT_MS = 10_000;
const PUBLICATION_LOCK_STALE_MS = 5_000;
const PUBLICATION_LOCK_ORPHAN_GRACE_MS = 30_000;

function publicationsDir(root) { return path.join(root, 'data', 'publications'); }
function publicationLedgerFile(root) { return path.join(publicationsDir(root), 'daily-ledger.json'); }
function publicationLockDir(root) { return path.join(publicationsDir(root), 'daily-ledger.lock'); }
function publicationLockOwnerFile(root) { return path.join(publicationLockDir(root), 'owner.json'); }
function candidateId(candidate) { return candidate.candidate_id || candidate.signal_id; }
function utcDay(value = new Date()) { return new Date(value).toISOString().slice(0, 10); }

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; }
}

async function readPublicationOwner(root) {
  try { return JSON.parse(await fs.readFile(publicationLockOwnerFile(root), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT' || error instanceof SyntaxError || error.name === 'SyntaxError') return null; throw error; }
}

async function reclaimPublicationLock(root) {
  const lock = publicationLockDir(root);
  let stat;
  try { stat = await fs.stat(lock); } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  const owner = await readPublicationOwner(root);
  const heartbeat = Date.parse(owner?.heartbeat_at || '');
  const lastActivity = Number.isFinite(heartbeat) ? Math.max(stat.mtimeMs, heartbeat) : stat.mtimeMs;
  if (Date.now() - lastActivity <= PUBLICATION_LOCK_STALE_MS || processAlive(owner?.pid)) return false;
  if (!owner && Date.now() - stat.mtimeMs <= PUBLICATION_LOCK_ORPHAN_GRACE_MS) return false;
  const quarantine = `${lock}.reclaim-${randomId('publication-lock')}`;
  try { await fs.rename(lock, quarantine); } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  await fs.rm(quarantine, { recursive: true, force: true });
  return true;
}

async function withPublicationLock(root, operation) {
  await ensureDir(publicationsDir(root));
  const lock = publicationLockDir(root);
  const started = Date.now();
  while (true) {
    try { await fs.mkdir(lock); } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      await reclaimPublicationLock(root);
      if (Date.now() - started > PUBLICATION_LOCK_WAIT_MS) { const timeout = new Error('publication ledger lock timeout'); timeout.code = 'PUBLICATION_LOCK_TIMEOUT'; throw timeout; }
      await new Promise((resolve) => setTimeout(resolve, 10));
      continue;
    }
    const owner = { token: randomId('publication-lock'), pid: process.pid, started_at: isoNow(), heartbeat_at: isoNow() };
    let published = false;
    let heartbeatTimer;
    let heartbeatPending = Promise.resolve();
    const queueHeartbeat = () => {
      owner.heartbeat_at = isoNow();
      heartbeatPending = heartbeatPending
        .catch(() => {})
        .then(() => atomicWriteJson(publicationLockOwnerFile(root), owner))
        .catch(() => {});
      return heartbeatPending;
    };
    try {
      await atomicWriteJson(publicationLockOwnerFile(root), owner);
      published = true;
      heartbeatTimer = setInterval(queueHeartbeat, 1_000);
      heartbeatTimer.unref?.();
      return await operation();
    } finally {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      await heartbeatPending;
      if (published) {
        const current = await readPublicationOwner(root);
        if (current?.token === owner.token) await fs.rm(lock, { recursive: true, force: true });
      } else await fs.rm(lock, { recursive: true, force: true });
    }
  }
}

const REVIEW_BINDING_SCHEMA = 'p2.review-binding.v1';
const REVIEW_BINDING_FIELDS = ['run_id', 'config_hash', 'prompt_version', 'prompt_template_version'];

function nonEmptyString(value) { return typeof value === 'string' && value.trim().length > 0; }

export function completeReviewBinding(binding, runManifest = {}) {
  return Boolean(binding && typeof binding === 'object' && !Array.isArray(binding) &&
    binding.schema_version === REVIEW_BINDING_SCHEMA &&
    REVIEW_BINDING_FIELDS.every((field) => nonEmptyString(binding[field]) && nonEmptyString(runManifest[field]) && binding[field] === runManifest[field]) &&
    binding.require_entry_hash === true && binding.require_candidate_hash === true);
}

async function readPublicationLedger(root) {
  return readJson(publicationLedgerFile(root), { schema_version: 'p2.publication-ledger.v1', cap: MAX_PUBLISH_ITEMS, days: {} });
}

function ledgerDay(ledger, day) {
  ledger.days ||= {};
  ledger.days[day] ||= { item_count: 0, runs: {} };
  ledger.days[day].runs ||= {};
  return ledger.days[day];
}

export async function writeImmutableJson(file, value) {
  try {
    await atomicWriteJson(file, value, { overwrite: false });
  } catch (error) {
    if (error.code !== 'IMMUTABLE_EXISTS') throw error;
    let existing;
    try { existing = await readJson(file, null); }
    catch (readError) {
      const mismatch = new Error(`immutable publication payload mismatch: ${file}`);
      mismatch.code = 'IMMUTABLE_CONTENT_MISMATCH';
      mismatch.cause = readError;
      throw mismatch;
    }
    if (stableStringify(existing) !== stableStringify(value)) {
      const mismatch = new Error(`immutable publication payload mismatch: ${file}`);
      mismatch.code = 'IMMUTABLE_CONTENT_MISMATCH';
      throw mismatch;
    }
  }
}

async function writeImmutableText(file, text) {
  try { await atomicWrite(file, text, { overwrite: false }); }
  catch (error) {
    if (error.code !== 'IMMUTABLE_EXISTS') throw error;
    const existing = await fs.readFile(file, 'utf8');
    if (existing !== text) {
      const mismatch = new Error(`immutable publication content mismatch: ${file}`);
      mismatch.code = 'IMMUTABLE_CONTENT_MISMATCH';
      throw mismatch;
    }
  }
}
function hasScore(candidate) { return Number.isInteger(candidate.score) && candidate.score >= 0 && candidate.score <= 100 && !candidate.score_failed; }
function hasExplicitUnscoredReason(candidate) { return candidate.unscored === true && typeof candidate.unscored_reason === 'string' && candidate.unscored_reason.trim().length > 0 && !candidate.score_failed; }
function publishRank(item) { return Number.isInteger(item.score) ? item.score : -1; }

function assertPublishOptions(options) {
  const allowed = new Set(['runManifest', 'candidates', 'events']);
  const unknown = Object.keys(options).filter((key) => !allowed.has(key));
  if (unknown.length) {
    const error = new TypeError(`Unknown publish option: ${unknown[0]}`);
    error.code = 'UNKNOWN_PUBLISH_OPTION';
    throw error;
  }
}

export async function publishSnapshot(root, options = {}) {
  assertPublishOptions(options);
  const { runManifest, candidates = [], events = [] } = options;
  if (!runManifest?.run_id) throw new TypeError('publishSnapshot requires runManifest.run_id');
  if (!completeReviewBinding(runManifest.review_binding, runManifest)) {
    const error = new Error('publishSnapshot requires a complete review binding');
    error.code = 'REVIEW_BINDING_REQUIRED';
    throw error;
  }
  const strict = true;
  const reviewOptions = {
    runId: runManifest.run_id,
    configHash: runManifest.config_hash,
    promptVersion: runManifest.prompt_version,
    promptTemplateVersion: runManifest.prompt_template_version,
    strict,
    candidates
  };
  // Resolve reviews before filtering candidates: a bound review may close a
  // candidate's pending checks via complete check_results (G6).
  const reviews = await latestReviews(root, reviewOptions);
  const reviewed = candidates.filter((candidate) => {
    const review = reviews.get(candidateId(candidate));
    if (['failed', 'partial'].includes(candidate.fetch_status)) return false;
    if (candidate.score_failed || hasPendingChecks(candidate) && !hasClosedChecks(candidate, review?.check_results)) return false;
    if (!review || review.decision !== 'approve' || hasPendingChecks(review.check_results)) return false;
    // Strict runs may publish an explicitly marked pure list when scoring is
    // unavailable, but never silently turn a missing score into an item.
    if (!hasScore(candidate) && !hasExplicitUnscoredReason(candidate) && strict) return false;
    return true;
  });
  if (!reviewed.length) throw new NoPublishedSnapshotError();
  await ensureDir(publicationsDir(root));
  const byId = new Map(reviewed.map((candidate) => [candidateId(candidate), candidate]));
  const eventCandidateIds = new Set(events.flatMap((event) => (event.members || []).map(candidateId)));
  // An event is publishable only when every member was reviewed in this run.
  // Incomplete events are not flattened into individual items; truly independent
  // candidates (not present in any event) are handled separately below.
  const publishedEvents = [];
  const eventItems = [];
  for (const event of events) {
    const members = (event.members || []).map((member) => byId.get(candidateId(member))).filter(Boolean);
    if (!members.length || members.length !== (event.members || []).length) continue;
    const memberReviews = members.map((member) => reviews.get(candidateId(member))).filter(Boolean);
    if (memberReviews.length !== members.length) continue;
    const publishedEvent = { ...event, members };
    publishedEvents.push(publishedEvent);
    const representative = members[0];
    const review = reviews.get(candidateId(representative)) || null;
    const scoredMembers = members.filter(hasScore);
    const scoreSource = scoredMembers.slice().sort((a, b) => (b.score - a.score) || candidateId(a).localeCompare(candidateId(b)))[0] || null;
    const aggregateScore = scoreSource ? scoreSource.score : null;
    eventItems.push({
      ...representative,
      event_id: event.event_id,
      independence_group: event.independence_group,
      fact_confidence: { ...(representative.fact_confidence || {}), independence_group: event.independence_group },
      source_refs: members.map((member) => member.source_ref || member.final_url || member.source_url),
      source_types: [...new Set(members.map((member) => member.source_type))],
      source_ratings: [...new Set(members.map((member) => member.source_rating).filter(Boolean))],
      evidence_status: memberReviews.every((entry) => entry.evidence_status === 'reviewed') ? 'reviewed' : (memberReviews[0]?.evidence_status || 'human_reviewed'),
      method_tags: review?.method_tags || representative.method_tags || [],
      perspective_note: review?.perspective_note || representative.perspective_note || '',
      alternative_explanations: review?.alternative_explanations || representative.alternative_explanations || [],
      reviewed_by: review?.reviewed_by || representative.reviewed_by || null,
      reviewed_at: review?.reviewed_at || representative.reviewed_at || null,
      entry_hash: candidateHash(representative),
      candidate_hash: candidateHash(representative),
      score: aggregateScore,
      raw_score: aggregateScore,
      is_s_tier: Boolean(aggregateScore !== null && aggregateScore >= 90),
      score_source_candidate_id: scoreSource ? candidateId(scoreSource) : null,
      per_member_scores: members.map((member) => ({ candidate_id: candidateId(member), score: hasScore(member) ? member.score : null, unscored: !hasScore(member) })),
      unscored: aggregateScore === null,
      unscored_reason: aggregateScore === null ? (members.find((member) => member.unscored_reason)?.unscored_reason || 'UNSCORED_MEMBER') : null,
      review,
      member_reviews: memberReviews,
      checks: members.flatMap((member) => resolvedChecks(member, reviews.get(candidateId(member))))
    });
  }
  const individualItems = reviewed.filter((candidate) => !eventCandidateIds.has(candidateId(candidate))).map((candidate) => {
    const review = reviews.get(candidateId(candidate)) || null;
    return {
      ...candidate,
      entry_hash: candidateHash(candidate),
      candidate_hash: candidateHash(candidate),
      evidence_status: review ? (review.evidence_status || 'reviewed') : 'review_incomplete',
      method_tags: review?.method_tags || candidate.method_tags || [],
      perspective_note: review?.perspective_note || candidate.perspective_note || '',
      alternative_explanations: review?.alternative_explanations || candidate.alternative_explanations || [],
      reviewed_by: review?.reviewed_by || candidate.reviewed_by || null,
      reviewed_at: review?.reviewed_at || candidate.reviewed_at || null,
      unscored: !hasScore(candidate),
      unscored_reason: !hasScore(candidate) ? (candidate.unscored_reason || 'UNSCORED_MEMBER') : null,
      review,
      checks: resolvedChecks(candidate, review)
    };
  });
  const items = [...eventItems, ...individualItems];
  if (!items.length) throw new NoPublishedSnapshotError();

  return withPublicationLock(root, async () => {
    // Rank scored material first, then explicit pure-list items. The cap is a
    // hard invariant both per snapshot and across all runs on the UTC day.
    items.sort((a, b) => (publishRank(b) - publishRank(a)) || candidateId(a).localeCompare(candidateId(b)));
    const day = utcDay();
    const ledger = await readPublicationLedger(root);
    const dayLedger = ledgerDay(ledger, day);
    const existingRun = dayLedger.runs[runManifest.run_id];
    const otherRunCount = Object.entries(dayLedger.runs)
      .filter(([runId]) => runId !== runManifest.run_id)
      .reduce((total, [, run]) => total + (Number.isInteger(run.item_count) ? run.item_count : 0), 0);
    const remaining = Math.max(0, MAX_PUBLISH_ITEMS - otherRunCount);
    const allowed = existingRun ? Math.min(items.length, existingRun.item_count || 0) : Math.min(items.length, remaining);
    if (allowed <= 0) {
      const error = new NoPublishedSnapshotError();
      error.code = 'DAILY_PUBLISH_CAP';
      throw error;
    }
    const publishedItems = items.slice(0, allowed);
    const publishedAt = typeof existingRun?.published_at === 'string' ? existingRun.published_at : isoNow();
    const truncatedIds = items.slice(allowed).map((item) => item.event_id || candidateId(item));
    const publishedEventIds = new Set(publishedItems.map((item) => item.event_id).filter(Boolean));
    const publicationEvents = publishedEvents.filter((event) => !event.event_id || publishedEventIds.has(event.event_id));
    if (runManifest.counts && typeof runManifest.counts === 'object') {
      runManifest.counts.publish_candidates = items.length;
      runManifest.counts.publish_items = publishedItems.length;
      runManifest.counts.publish_truncated = truncatedIds.length;
      runManifest.counts.publish_truncated_ids = truncatedIds;
      runManifest.counts.publish_daily_cap_remaining = Math.max(0, remaining - publishedItems.length);
    }
    const snapshot = {
      schema_version: 'p2.publication.v1', run_id: runManifest.run_id, config_hash: runManifest.config_hash,
      config_version: runManifest.config_version, methodology_version: runManifest.methodology_version,
      prompt_version: runManifest.prompt_version, prompt_template_version: runManifest.prompt_template_version,
      profile_id: runManifest.profile_id, rules_applied: runManifest.rules_version,
      published_at: publishedAt, publication_state: 'current', review_mode: runManifest.mode,
      max_publish_items: MAX_PUBLISH_ITEMS, daily_publish_cap: MAX_PUBLISH_ITEMS,
      publish_truncated: truncatedIds.length, publish_truncated_ids: truncatedIds,
      items: publishedItems, events: publicationEvents,
      evidence_status: publishedItems.every((item) => ['reviewed', 'human_reviewed'].includes(item.evidence_status)) ? (publishedItems.every((item) => item.evidence_status === 'reviewed') ? 'reviewed' : 'human_reviewed') : 'review_incomplete',
      content_hash: sha256(JSON.stringify({ items: publishedItems, events: publicationEvents }))
    };
    const jsonFile = path.join(publicationsDir(root), `${runManifest.run_id}.json`);
    const mdFile = path.join(publicationsDir(root), `${runManifest.run_id}.md`);
    await writeImmutableJson(jsonFile, snapshot);
    await writeImmutableText(mdFile, renderSnapshot(snapshot));
    const runEntry = { item_count: publishedItems.length, item_ids: publishedItems.map((item) => item.event_id || candidateId(item)), published_at: snapshot.published_at };
    dayLedger.runs[runManifest.run_id] = runEntry;
    dayLedger.item_count = Object.values(dayLedger.runs).reduce((total, run) => total + (Number.isInteger(run.item_count) ? run.item_count : 0), 0);
    ledger.updated_at = isoNow();
    await atomicWriteJson(publicationLedgerFile(root), ledger);
    const pointerFile = path.join(publicationsDir(root), 'current.json');
    const oldPointer = await readJson(pointerFile, { current_run_id: null, stale_run_ids: [] });
    const pointer = { schema_version: 'p2.publication-pointer.v1', current_run_id: runManifest.run_id, current_file: jsonFile, stale_run_ids: oldPointer.current_run_id ? [oldPointer.current_run_id, ...(oldPointer.stale_run_ids || [])].filter((id, index, values) => id && values.indexOf(id) === index) : (oldPointer.stale_run_ids || []), updated_at: isoNow() };
    await atomicWriteJson(pointerFile, pointer);
    return { ...snapshot, file: jsonFile, markdown_file: mdFile, pointer_file: pointerFile, daily_ledger_file: publicationLedgerFile(root) };
  });
}

export async function publicationState(root, runId) {
  const pointer = await readJson(path.join(publicationsDir(root), 'current.json'), null);
  if (!pointer || !runId) return 'unknown';
  if (pointer.current_run_id === runId) return 'current';
  if ((pointer.stale_run_ids || []).includes(runId)) return 'stale';
  return 'unknown';
}

export async function readSnapshot(root, runId) {
  const file = path.join(publicationsDir(root), `${runId}.json`);
  const snapshot = await readJson(file, null);
  if (!snapshot) return null;
  return { ...snapshot, publication_state: await publicationState(root, runId) };
}

export async function readCurrentSnapshot(root) {
  const pointer = await readJson(path.join(publicationsDir(root), 'current.json'), null);
  if (!pointer?.current_file) return null;
  try { return { ...(await readJson(pointer.current_file)), publication_state: 'current' }; } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

export function renderSnapshot(snapshot) {
  const lines = [`# 晴汐情报台随取简报`, '', `- run_id: ${snapshot.run_id}`, `- config_version: ${snapshot.config_version}`, `- methodology_version: ${snapshot.methodology_version}`, `- review_mode: ${snapshot.review_mode || 'unknown'}`, `- evidence_status: ${snapshot.evidence_status}`, `- prompt_template_version: ${snapshot.prompt_template_version || 'unknown'}`, ''];
  for (const [index, item] of snapshot.items.entries()) {
    const confidence = item.fact_confidence || {};
    const verification = item.verification || {};
    lines.push(`## ${index + 1}. ${item.page_title || item.title || '(无标题)'}`);
    lines.push(`- score: ${item.score ?? '未评分'}${item.is_s_tier ? ' · S-tier(raw)' : ''}`);
    if (item.unscored) lines.push(`- unscored_reason: ${item.unscored_reason || 'unknown'}`);
    lines.push(`- fact_confidence: ${confidence.level || 'unknown'} · verification: ${confidence.verification_level || verification.status || 'unverified'}`);
    lines.push(`- checks: ${(item.checks || []).map((check) => check.check_id).join(', ') || 'none'}`);
    lines.push(`- source: ${item.final_url || item.source_url || ''}`);
    lines.push(`- reviewed_by: ${item.review?.reviewed_by || 'unknown'}`);
    lines.push(''); lines.push(item.summary || item.body || ''); lines.push('');
  }
  return `${lines.join('\n').trim()}\n`;
}


===== FILE: test/kimi-followup.test.js =====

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


===== FILE: test/review-publication.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { initStore } from '../src/store.js';
import { approvedCandidateIds, recordReview } from '../src/reviews.js';
import { NoPublishedSnapshotError, publishSnapshot } from '../src/snapshot.js';
import { computeEntryHash } from '../src/hashing.js';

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
  return { ...value, entry_hash: computeEntryHash(value) };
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


===== FILE: test/snapshot.test.js =====

import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initStore } from '../src/store.js';
import { recordReview } from '../src/reviews.js';
import { publishSnapshot, readCurrentSnapshot } from '../src/snapshot.js';
import { computeEntryHash } from '../src/hashing.js';

test('only reviewed candidates publish and merged events produce one item', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-snapshot-')); await initStore(root);
  const candidates = [
    { candidate_id: 'paper', signal_id: 'paper', page_title: 'Same', summary: 'paper', source_ref: 'https://arxiv.org/abs/2501.12345', score: 80 },
    { candidate_id: 'code', signal_id: 'code', page_title: 'Same', summary: 'code', source_ref: 'https://github.com/a/b', score: 79 },
    { candidate_id: 'unreviewed', signal_id: 'unreviewed', page_title: 'No', summary: 'no', source_ref: 'https://example.org/no', score: 10 }
  ].map((candidate) => ({ ...candidate, entry_hash: computeEntryHash(candidate) }));
  const binding = { schema_version: 'p2.review-binding.v1', run_id: 'r1', config_hash: 'c', prompt_version: 'p', prompt_template_version: 'pt', require_entry_hash: true, require_candidate_hash: true };
  await recordReview(root, { candidate_id: 'paper', decision: 'approve', reviewed_by: 'tester', run_id: 'r1', config_hash: 'c', prompt_version: 'p', prompt_template_version: 'pt', candidate_hash: candidates[0].entry_hash });
  await recordReview(root, { candidate_id: 'code', decision: 'approve', reviewed_by: 'tester', run_id: 'r1', config_hash: 'c', prompt_version: 'p', prompt_template_version: 'pt', candidate_hash: candidates[1].entry_hash });
  const result = await publishSnapshot(root, { runManifest: { run_id: 'r1', config_hash: 'c', config_version: 'v', methodology_version: 'm', prompt_version: 'p', prompt_template_version: 'pt', profile_id: 'profile', rules_version: 'rules', review_binding: binding }, candidates, events: [{ event_id: 'e1', independence_group: 'ind_1', members: candidates.slice(0, 2) }] });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].independence_group, 'ind_1');
  assert.equal(result.items[0].evidence_status, 'reviewed');
  assert.equal(result.items[0].reviewed_by, 'tester');
  assert.equal((await readCurrentSnapshot(root)).run_id, 'r1');
  assert.equal((await fs.readdir(path.join(root, 'data', 'publications'))).some((name) => name === 'r1.json'), true);
});


===== FILE: README.md =====

# 晴汐情报台 P2（可离线验收版）

独立 Node.js >=22 项目，覆盖 P2 的公开资料摄取、确定性合并、盲化双采样评分、预算账本、人工核读隔离和不可变发布快照。默认不做定时推送、周报、UI、P3 插件、IMPORT HTTP 或 B 站主体适配。

## 快速开始

```bash
cd /root/workspace/pw/情报台
npm test
node src/index.js status
# 离线固定夹具：不需要联网和 LLM key；--approve all 模拟人工核读
node src/index.js run --fixture test/fixtures/signals.json --approve all
node src/index.js brief
```

也可以使用 `npm run status`、`npm run run -- --fixture test/fixtures/signals.json --approve all`、`npm run brief`。

`run` 不带 `--fixture` 时读取 `config/sources.json` 中启用的 arXiv/GitHub/RSS 公开适配器；网络失败会在单条 SignalItem 中隔离。配置损坏、安全策略错误和写入失败会上抛，不伪装成单条抓取失败。

## LLM 配置

评分器默认使用 OpenAI 兼容接口。不要把 key 写入代码或配置文件：

```bash
export QX_LLM_API_KEY='…'       # 或 DEEPSEEK_API_KEY
export QX_LLM_ENDPOINT='https://api.deepseek.com/chat/completions' # 可选
export QX_LLM_MODEL='deepseek-flash'                                # 可选
```

无 key 时明确返回 `llm_state: missing` / `LLM_KEY_MISSING`，不会硬编码密钥；端点不可用或传输失败时为 `misconfigured`，并记录 `score_failed`。每条候选调用两次，**调用前一次性预留 2 次预算**；任一采样失败，本轮弃评。每日默认上限 40 次，账本通过进程内队列 + 跨进程锁目录 + 临时文件/rename 原子写入 `budget.json`。

## 目录

- `config/profile.md`：兴趣主题；不定义可信度。
- `config/rules.md`：路由、抓取、评分和人工核读规则。
- `config/sources.json`：四路适配器配置（论文、代码、官方、社区安全 stub）。
- `config/methodology.md`：事实可信度、新闻重要性、研究解释三层声明。
- `config/rubric.md`：唯一评分口径；其 SHA-256 前十位是 `prompt_version`。
- `data/raw/`：原始资料和元数据只增不改；重复抓取同 URL 也新建文件。
- `data/candidates/`：候选与 run manifest。
- `data/evidence/`：合并事件和 independence_group。
- `data/reviews/`：人工核读记录。
- `data/publications/`：按 run_id 的不可变 JSON/Markdown 快照和 `current.json` 指针。
- `reports/`：预留的随取报告目录。

## 来源与置信度字段（刻意不合成单一置信度）

每条 `SignalItem`、候选和证据记录都尽量保留可追溯原始引用：

- `source_provenance`：`source_id`、`source_type`、`publisher`、`source_url`、`final_url`、`fetched_at`、`raw_ref`、`text_ref`、`content_hash`、`identifier`、`version`、`source_rating`（S/A/B/C）。`source_rating` 只说明来源能证明什么，不把来源等级下放为内容真伪。
- `fact_confidence`：独立对象，包含 `level`（`low`/`unknown`/人工后可提升）、`confidence_basis`、`verification_level`、`independence_group`、`evidence_refs`。证据不足保持 `unknown`/`low`，不因高兴趣或同源重复提高。
- `news_importance`：独立对象，保留 `level`、`score`、`basis`；不等于事实可信度。
- `interest_score`：个人兴趣维度的独立值，默认 `null`；不参与事实可信度。
- `evidence_status`、`verification`、`method_tags`、`perspective_note`、`alternative_explanations`、`reviewed_by`、`reviewed_at`：人工核读后写入。未核读高分不会自动进入发布快照。
- `independence_group`：跨 arXiv/GitHub/官方/社区同一事件时只作为一份证据计数；无法确认时不强行推断为独立。
- `score`/`raw_score`：仅表示 `score_kind: blind_rubric` 的盲化五轴评分，不能当作事实置信度；`is_s_tier` 在兴趣后置加权前判断。

评分 prompt 只含 `published_at`、`title`、`summary`；来源名、来源权重、旧分数、门槛和 tags 会被排除。解析器允许去 fence、截取最外层 JSON、去尾逗号，再严格校验只有 `score` 一个键。

## 抓取与安全

`src/security/url.js` 在初始 URL 和每一跳重定向上执行 SSRF 门禁：仅 HTTP(S)，拒绝 localhost、内网/保留 IPv4/IPv6、凭据 URL 和特殊协议；抓取前还解析主机的 A/AAAA 记录并逐个复查，防止 DNS rebinding 到私网地址。`canonicalizeUrl()` 去掉跟踪参数、排序查询参数并移除 hash；`canonicalKey()` 对规范 URL 做 SHA-256，作为幂等去重键。`src/sources/fetch.js` 提供 20 秒单 URL 超时、3 跳重定向上限、响应字节上限、header → meta（前 2048 字节）→ UTF-8 三级 charset 检测；`gb2312` 映射为 GBK/GB18030。失败码包括 `FETCH_TIMEOUT`、`HTTP_ERROR`、`AUTH_REQUIRED`、`RATE_LIMITED`、`DECODE_FAILED`、`EXTRACT_EMPTY`、`CONTENT_TRUNCATED`、`BLOCKED_URL`、`CANCELLED`。

## 测试与固定夹具

`npm test` 当前覆盖 19 项：URL canonicalize/SSRF/重定向/DNS rebinding、来源与置信度字段、四路适配器回放与失败隔离、盲化输入、评分 JSON 契约、三态 LLM、双采样预算预留、零 LLM 合并与 independence_group、G6 核读提示、run-scoped 重复运行、review binding、人工核读发布隔离/原子快照。`test/fixtures/signals.json` 是离线验收夹具，不代表真实事实；其中事实可信度默认 unknown，只有显式 review 后才可发布。

## 已知限制

1. arXiv/RSS 解析器是最小 Atom/XML 提取器，复杂命名空间和富文本附件需后续增强。
2. GitHub 适配器读取公开 Releases API；不存 cookie，不实现认证、分页或速率限制恢复。
3. 社区适配器是关闭的安全 stub，P2 不实现 B 站字幕主体。
4. DNS A/AAAA 私网地址会在抓取前阻断；生产部署仍应再加受控出站代理、网络级 egress 策略和响应压缩炸弹防护。
5. `--approve all` 仅用于本地固定夹具验收；真实使用应由人工逐条写入 `data/reviews/`。
6. 不提供定时调度、自动推送、周报、UI、P3 插件或 IMPORT HTTP。


===== FILE: package.json =====

{
  "name": "qingxi-intelligence-desk-p2",
  "version": "0.1.0",
  "private": true,
  "description": "晴汐情报台 P2: offline-first ingestion, scoring, merging and reviewed snapshots",
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "test": "node --test",
    "start": "node src/index.js",
    "run": "node src/index.js run",
    "brief": "node src/index.js brief",
    "status": "node src/index.js status"
  }
}


===== FILE: reviews/round4-20261128/p3-source-expansion-proposal.md =====

# P3 来源扩展方案（设计稿，不实现）

## 1. 目标与边界

面向“主题 + 模糊范围 + 启发式向心搜集”的插件场景，P3 不应只是继续增加几个 adapter。它需要先把模糊主题变成一个可审计的检索计划，再按同心层扩展，并在证据饱和或预算达到时停止。

本稿只描述来源与检索编排，不改 P2 运行代码；不加入定时推送、周报、B 站主体或 IMPORT HTTP。

## 2. P2 与 P3 的边界

P2 已有固定来源、抓取预算、五轴评分、跨源合并、人工 review 和发布门槛。P3 应复用这些安全边界：

- 公开 HTTP(S) 优先；登录源只记录 `AUTH_REQUIRED`，不保存 cookie。
- 来源等级不得进入盲化评分输入；评分后再用于证据分层。
- 不能确认独立性的结果标记 `independence_group=unknown`。
- 未核读、pending check、失败或 hash 不完整的内容不能进入必读发布。
- 每个 P3 query plan 自己有 URL、并发、LLM 和扩展深度预算。

P3 新增的是 `query_plan`、术语图和来源角色，不改变 P2 的发布安全语义。

## 3. 向心式检索计划

一个主题请求应先生成如下可持久化计划：

```text
seed_topic
ambiguity_candidates
canonical_terms
rings[]
required_evidence_roles
source_quota
stop_conditions
```

### Ring 0：定义与消歧

确认缩写、同义词、别名、领域和时间范围。以“DMN + AMN”为例：

- DMN 通常可展开为 Default Mode Network，但仍需由检索证据确认语境。
- AMN 不能默认展开；至少保留 Autobiographical Memory Network 等候选，直到标题、摘要、作者关键词或权威词表完成消歧。
- 同一缩写的不同展开必须分成不同 `concept_id`，不能因标题相似合并。

### Ring 1：机制与理论

从已确认概念扩展到机制词、任务范式、相关网络、测量指标和替代解释。例如：

- self-referential processing、autobiographical memory、mentalizing、social cognition；
- resting-state connectivity、functional connectivity、dynamic connectivity；
- neural synchrony、inter-brain coupling、hyperscanning；
- narrative self、shared attention 等相邻概念。

Ring 1 只回答“文献如何定义和测量”，不能直接把机制解释成“精神同步已被证明”。

### Ring 2：方法与数据

为每个机制词寻找原始方法、公开数据、分析流程和复现实验。记录 modality、样本、任务、预处理、指标、统计限制和数据许可证。

### Ring 3：应用映射

只有在 Ring 0–2 有足够证据时，才搜索与目标框架的工程映射：哪些变量可观测、哪些只是代理指标、哪些无法从现有实验推出。

### Ring 4：反证与边界

强制加入替代解释、失败复现、方法学批评、样本/任务限制和负结果。没有 Ring 4 的计划不得输出“可用”结论，只能输出“证据不足”。

## 4. 候选来源族

以下是 P3 的候选来源角色，不是已经批准的信源清单；正式启用前仍需逐条做 URL、权限、内容稳定性、评级理由和交叉验证。

### A. 文献发现与权威索引

- PubMed / NCBI E-utilities：医学与神经科学文献的主索引，适合定义、综述、原始研究和 PMID 追踪。
- Europe PMC REST：补充全文、摘要和开放获取状态，适合做可复核链接。
- Crossref：DOI、版本和出版元数据；只作为元数据/去重辅助，不替代正文证据。
- OpenAlex：广覆盖的发现与引用图；适合扩展候选，不单独作为事实证明。
- Semantic Scholar：发现和引用关系辅助；需显式处理限流与聚合误差。

### B. 官方与大型项目

- NIH / NIMH / BRAIN Initiative：术语、项目范围、官方研究背景。
- Human Connectome Project：连接组、脑网络和公开数据项目背景；具体数据访问条件要单独记录。
- Allen Brain Atlas：脑区、细胞类型和空间/解剖背景；不能自动推导心理或意识结论。
- ClinicalTrials.gov：若主题进入临床或干预方向，提供试验注册与状态核对。

### C. 公开数据与方法

- OpenNeuro：BIDS 神经影像数据集发现和复核入口。
- NeuroVault：统计图与结果复用入口；需记录原研究、分析方法和空间标准。
- MNE、Nilearn、fMRIPrep、BIDS 等项目文档/论文：工程可复现性和分析方法证据，不作为生物学结论的替代。
- Zenodo、Figshare 等 DOI 数据存档：适合作为具体数据附件或代码版本来源，必须回链原论文/机构和许可证；聚合搜索命中不能直接升级为高评级信源。

### D. 综述与反证

通过 PubMed/Crossref/OpenAlex 定向寻找系统综述、meta-analysis、方法学比较和复现研究。期刊名称可作为检索约束，但期刊名本身不等于某条结论成立。对 DMN/AMN/神经同步尤其要强制检索：

- 网络定义是否跨研究一致；
- 相关性是否被误读为因果性；
- hyperscanning 的共同刺激、运动、信号泄漏和分析自由度；
- 神经同步是否等同于心理状态同步；
- 样本量、任务范式、预注册和跨实验室复现。

## 5. 来源角色与配额

每个 query plan 不按“来源越多越好”停止，而按证据角色配额停止。建议默认配额：

- 至少 1 个权威定义/官方项目来源；
- 至少 2 个彼此独立的原始研究或系统综述；
- 至少 1 个方法或公开数据来源；
- 至少 1 个替代解释/反证来源；
- 同一 publisher、同一数据集或同一论文派生页面不得计作多个独立来源。

来源元数据应至少保留：`source_id`、`source_role`、`source_rating`、`publisher`、`access_kind`、`independence_group`、`license`、`last_checked_at`、`url_stability` 和 `evidence_scope`。

## 6. 停止条件

满足任一条件即可停止当前环：

1. 连续一环没有新的 canonical term、机制、方法或反证实体；
2. 角色配额已满足且新增结果只重复已有证据；
3. 达到 URL、并发、扩展深度或 LLM 预算；
4. 关键缩写仍有多个无法消歧的含义；此时输出“需人工澄清”，不得继续扩大搜索；
5. 证据只支持类比，无法形成工程映射；输出边界说明，不升级为“可用”。

## 7. 面向“精神同步”的结论格式

最终报告应分开写四种判断：

1. **概念可借用**：DMN/AMN 或神经同步概念可作为框架语言；
2. **机制有证据**：文献对网络、记忆、自我加工或人际同步的何种测量有重复证据；
3. **工程映射可行**：哪些可观测变量能映射到系统指标，映射的代理性质和误差是什么；
4. **只是类比**：哪些“精神同步”表述超过当前实验能支持的范围。

禁止把“脑网络之间有相关活动”直接改写成“两个主体精神状态已经同步”。

## 8. 建议的 P3 第一批来源适配顺序

1. PubMed / Europe PMC：先解决文献与摘要可复核性；
2. Crossref / OpenAlex：补 DOI、版本、引用和去重；
3. NIH/NIMH、HCP、Allen Brain Atlas：补官方项目和定义层；
4. OpenNeuro / NeuroVault：补方法与数据层；
5. DOI 数据存档和方法项目：按具体主题按需启用；
6. 反证检索作为每个 query plan 的强制分支，而不是最后可选步骤。

在真实实现前，应先用一组 DMN/AMN 主题样例做离线 query-plan 回放，检查消歧、环路配额、独立性归组和停止条件，再决定哪些 adapter 进入默认配置。

===== FILE: reviews/round6-20261128/kimi-validation-summary.md =====

# 情报台 P2 Round6 Kimi 独立复审摘要

## 审计元数据

- 原文：`/root/workspace/pw/情报台/reviews/round6-20261128/kimi-round6/content.md`
- 元数据：`/root/workspace/pw/情报台/reviews/round6-20261128/kimi-round6/meta.json`
- 模型：`kimi-k3.1-pro-highspeed`
- HTTP：200，`finish=stop`
- 审计内容长度：14402 chars；reasoning：105153 chars
- `startedAt=2026-11-28T12:20:02.321Z`
- `finishedAt=2026-11-28T12:28:03.773Z`
- 冻结材料：51 files，237919 bytes
- `material_sha256=4b7a51d409330277b8dc7a093bbdd013c406aa52295694cfc32c5ecbac251c1f`

## 结论

- `AUDIT_VERDICT: BLOCKED`
- `CONFIDENCE: medium`
- `FINAL_DECISION: 不允许 P2 正式交付`

Kimi 认为 Round5 的多数定向问题已有明确代码修复，G5 stable-component merge 核心修复已闭合；但当前仍存在两条可直接穿过人工发布门禁的路径：审批后替换 `summary`/`body` 不一定改变 canonical hash，非终态或缺失状态的 G6 check result 可能关闭人工检查。此外 DNS preflight 与实际 transport 之间仍有 rebinding/TOCTOU 缺口。

## G1–G9

- **G1 发布门禁与 binding：PARTIAL**。`completeReviewBinding` 的 schema、非空版本和 manifest 匹配已较严格，未见 `strict=false`/`forceApprovedIds` 旁路；但 `assertEntryHash` 用 `.filter(Boolean)`，候选缺失 hash 可被静默接受，`latestReviews` 只强制 review hash，不强制候选自身带非空 hash。
- **G2 事件成员与 G6：FAIL**。`hasPendingChecks` 只识别 pending/pending_human_review；`in_progress`、`draft`、`failed` 或缺失 status 的非空 result 可能被当作关闭。`resolvedChecks` 还会把缺失 status 默认成 completed；调用方传 `events:[]` 时带 event_id 的已审批候选可能被当作独立候选发布。
- **G3 日级 cap：PARTIAL**。单快照/UTC 日级 cap、ledger、跨进程锁和同 run 正常重试存在；但 JSON 已写入、ledger 未写入时 kill，重试可能生成新 `published_at` 并因 immutable mismatch 无法恢复；`DAILY_PUBLISH_CAP` 可能被 `runOnce` 当作普通无快照吞掉。
- **G4 hash chain：FAIL**。共享 hash 已接入，但 `computeEntryHash` 使用 `text_body ?? body ?? summary`；正常候选同时有三者时，审批后只改 `summary`，hash 不变而 `renderSnapshot` 优先输出新 summary，旧 review 仍可发布。必须为实际发布内容定义唯一 canonical projection。
- **G5 merge independence：PASS**。stable identity/canonical URL 形成 stable component，title edge 只连接 event；跨 stable roots 的 event 为 unknown；GitHub 不同 release 的保护仍在。Kimi指出一个低严重度 evidence relation 字段接线问题：读取 `member.identity_key/member.canonical_url/member.identity_family`，而 prepared member 使用 `identity.key/canonicalUrl/identity.family`，导致稳定证据可能被标成 `context_only`，不会高估独立性。
- **G6 cancellation/DNS：PARTIAL**。batch abort、allSettled、DNS signal/deadline 和 cancellation/timeout 映射已有；但 validated DNS addresses 未用于实际连接，transport 可重新解析 hostname，仍有 DNS rebinding/TOCTOU；IPv4 special ranges 和 NAT64 覆盖仍不完整；README 口径需避免声称防 rebinding。
- **G7 budget lock：PARTIAL**。owner/PID/heartbeat/stale quarantine、跨午夜 reservation 和 rejection 处理已在；但 budget heartbeat 仍可能每次 interval 直接启动异步写，`heartbeatPending` 只等待最后一次，早期延迟写可能在释放后完成并回写新 owner 的锁目录。
- **G8 immutable/heartbeat：PARTIAL**。JSON/Markdown 完整 payload 校验、link(2)、publication heartbeat 串行链已有；但没有真实延迟 heartbeat、跨进程恢复和各阶段 kill 的冻结证据，JSON→Markdown→ledger→pointer 仍有崩溃窗口。
- **G9 provenance/operations：PARTIAL**。成功路径 started→completed、status_history、版本/hash和中间物追踪已在；失败路径可能永久停在 started，缺统一 failed/finished_at/error code；真实 data、原始 replay JSON、完整测试 stdout 未冻结，Kimi不能独立确认 Lead 的 52/52 和 replay 数字。

## 必须优先修复

### HIGH

1. **审批后摘要/body 替换仍可使用旧 review**（`src/hashing.js::computeEntryHash`、`src/reviews.js::candidateHash`、`src/snapshot.js::renderSnapshot/publishSnapshot`）。定义覆盖真实发布 title/summary/body/URL/identifier/version/provenance 的唯一 canonical review-content projection；审批后修改任一发布字段必须使旧 review 失效，并补矩阵测试。
2. **非终态/缺失状态 G6 result 可关闭检查**（`src/reviews.js::hasPendingChecks/hasClosedChecks/resolvedChecks`）。只允许明确终态 `completed/resolved/closed`；缺失、`draft`、`in_progress`、`failed`、pending 状态均不得关闭；发布必须走同一 closure predicate。
3. **DNS transport rebinding/TOCTOU**（`src/security/url.js::resolveSafeUrl`、`src/sources/fetch.js::fetchPublic`）。若不能实现 transport pinning 或受控 egress，必须继续把它标为未解决的安全边界，不能宣称完整 SSRF 防护。

### MEDIUM

- publication 前强制候选自身 `entry_hash`、`candidate_hash` 为非空字符串且二者/review hash 均等于重算值。
- 不允许通过省略/伪造 `events` 把不完整事件成员 flatten 成独立候选；发布层应从持久化 evidence 校验事件成员。
- 设计 JSON→Markdown→ledger→pointer 的可恢复 publication journal，处理中途 kill 后同 run 幂等恢复。
- budget heartbeat 使用完整串行写队列，释放前等待所有在途写并校验 owner token/锁代际。
- `runOnce` 统一记录失败 manifest；`DAILY_PUBLISH_CAP` 不应降级成普通无快照。

## 不可由当前 fixture 替代

真实四路网络、真实 DNS rebinding/最终 peer、真实 LLM 和预算对账、真实人工 G6、publication/budget kill recovery、多进程延迟 I/O/immutable 竞态均未完成受控验收。当前本地 52/52 与两次 replay 只能作为 Lead 本地证据，不构成独立 PASS。

## 当前状态

P2 Round6 仍为 **BLOCKED**；P3 来源扩展保持设计-only。修复 H1/H2、hash 必填和事件完整性边界后，仍需重新运行本地回归并再次进行独立定向复审；在此之前不得宣称正式交付。


===== FILE: reviews/round6-20261128/lead-validation.md =====

# 情报台 P2 Round6 本地验收记录

## 范围

本轮针对 Kimi Round5 `AUDIT_VERDICT: BLOCKED` 继续修复可在本地验证的 B1–B8：

- B1：稳定 identity/canonical URL 形成独立连通分量；标题边只能连接 event，不能把不同 stable components 合成一个 stable independence group。
- B2/B4/B5：发布使用 review-aware G6 closure；review binding 必须是精确 `p2.review-binding.v1`，版本字段非空且完全匹配；check result 不得为空字符串、空数组或空对象。
- B3：entry/candidate/provenance hash 使用共享 canonical hash 全链重算，拒绝预置旧 hash。
- B6：外部 batch abort 传播到底层传输，等待所有 adapter settle 后抛 `CANCELLED`；DNS lookup 接收 signal，并区分 cancellation/deadline。
- B7/B8：immutable JSON 比对完整 payload；publication heartbeat 串行写入，释放前等待在途写入。

P3 来源扩展没有实现，只保留已落盘的向心式来源扩展设计。

## 本轮改动

- `src/merge.js`
  - 稳定 identity/canonical URL 使用 disjoint-set 形成 stable components；
  - title edges 仅形成 event components，不重标 stable member group；
  - 跨 stable components 的 event 使用 `independence_group='unknown'`；
  - 保留 `mergeSignals(items = [], { titleThreshold = 0.62, windowDays = 45 } = {})` 与 `mergeCandidates(candidates, options = {})`。
- `src/hashing.js`
  - 新增 `computeEntryHash(entry = {})` 与 `assertEntryHash(entry = {})`；
  - canonicalize source/final URL、source type、title、published date、identifier、version、text；
  - entry/candidate/source provenance hash 与规范值不一致时抛 `ENTRY_HASH_MISMATCH`。
- `src/sources/normalize.js`、`src/sources/adapters.js`、`src/index.js`、`src/scoring/score.js`、`src/reviews.js`、`src/snapshot.js`
  - 接入共享 hash 计算；派生 entry 清除父 hash；review、score、publication 不再信任预置旧 hash。
- `src/security/url.js`、`src/sources/fetch.js`
  - DNS lookup 支持 AbortSignal 和剩余 deadline；取消映射 `CANCELLED`，超时映射 `FETCH_TIMEOUT`；保留 DNS preflight 不是 transport pinning 的边界说明。
- `src/index.js`
  - `collectWithDeadline()` 对外部 abort 设置 `externalAborted`，等待 `Promise.allSettled` 后再抛 batch `CANCELLED`，不返回 partial signals；内部 deadline 仍映射 `BATCH_DEADLINE`。
- `test/kimi-followup.test.js`、`test/url.test.js`、`test/p2-regression.test.js`
  - 新增 stable-component、DNS cancellation/timeout、batch abort/底层 transport abort 回归。

`src/snapshot.js`、`src/reviews.js` 的 review-aware G6、严格 binding、完整 immutable JSON、heartbeat 串行化及对应测试由 snapshot-hardening 已完成并合入共享工作区。

## 验证命令与结果

1. `node --test test/url.test.js`：**7/7 通过**，包含 DNS 外部取消与 deadline timeout。
2. `node --test test/p2-regression.test.js`：**7/7 通过**，包含 batch abort 等待所有 adapter settle、底层 transport 收到 abort。
3. 关键源文件 `node --check`：**全部通过**。
4. `npm test`：**52 tests，52 pass，0 fail，退出码 0**。
5. `node src/index.js status`：退出码 0；Node `v24.22.1`；`llm_state=missing`；budget reserved/consumed=`0/0`、limit=`40`；当前 publication `item_count=2`、`evidence_status=reviewed`。

## Round6 受控 fixture replay

脚本：`reviews/round6-20261128-replay.mjs`。

原始证据：`/tmp/qx-round6-validation.json`；本轮使用临时已知答案 fixture，包含两个会触发 `concept_history` 与 `counterfactual` 的候选；同一临时 root 连续运行两次。两次 run_id 不同，硬数完全一致：

- `signals=2`
- `candidates=2`
- `events=2`
- `fetch_failed=0`
- `score_skipped=2`
- `score_failed=0`
- `checks_triggered=4`
- `publish_candidates=0`
- `publish_items=0`
- 两次均为 `NO_PUBLISHED_SNAPSHOT`
- current snapshot 为 `null`
- 每个 manifest 都是 `null→started→completed`，最终 `completed`
- 中间物：`raw_json=8`、`candidate_json=6`（其中 2 个 manifest）、`evidence_json=4`、`review_json=0`、`publication_json=0`

已知答案回放两次均得到：

- `skip_reason=LLM_KEY_MISSING`
- `score_skip_reason=LLM_KEY_MISSING`
- checks：`[concept_history,counterfactual]`

## 四条自查

| 自查项 | 证据 | 结论 |
|---|---|---|
| 硬数 | `npm test` 52/52；URL 7/7；P2 regression 7/7；两次 replay counts 完全一致 | 通过 |
| 倒数第二步日志 | 两个 run manifest 均落盘 `null→started`、`started→completed`，最终 completed | 通过 |
| 已知答案回放 | 两次候选的 skip reason 与 checks 均为同一结果 | 通过 |
| 中间物落盘 | raw/candidate/evidence/review/publication 文件计数已读取并写入证据 | 通过 |

## 结论与边界

本轮 B1–B8 的本地可验证修复均已加入回归，当前本地回归为 **52/52 通过**，Round6 受控 replay 两次结果一致。

这不是 Kimi 正式审计 PASS，也不能宣称 P2 已进入正式交付。以下边界仍需独立受控验证：

- DNS preflight 不是 transport-level pinning，DNS rebinding 的传输级 TOCTOU 仍存在；
- 真实公网四路来源、真实 LLM 响应与预算故障；
- 多进程 immutable 写入的 kill/crash 恢复；
- 真实人工 G6 review 闭环；
- publication heartbeat 在真实延迟 I/O 下的跨进程恢复。

准确状态：**P2 Round6 修复版已通过本地 52/52 回归和两次受控四条自查；正式交付仍需对最新冻结源码进行独立定向复审。**

## Kimi Round6 独立复审结果

Kimi Round6 冻结材料：51 files，`material_sha256=4b7a51d409330277b8dc7a093bbdd013c406aa52295694cfc32c5ecbac251c1f`。结果见 `reviews/round6-20261128/kimi-validation-summary.md` 与原文 `reviews/round6-20261128/kimi-round6/content.md`。

`AUDIT_VERDICT: BLOCKED`，`CONFIDENCE: medium`，`FINAL_DECISION: 不允许 P2 正式交付`。Kimi 确认 G5 stable-component merge 核心修复，但发现仍可直接穿过发布门禁的 H1 摘要替换旧 hash、H2 非终态 G6 result 关闭检查，以及候选 hash 必填/事件完整性边界；DNS transport-level rebinding 仍未关闭。结论不得升级为 PASS。
