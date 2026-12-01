import path from 'node:path';
import { promises as fs } from 'node:fs';
import { atomicWrite, atomicWriteJson, ensureDir, readJson, isoNow, randomId, safeFileId, sha256, stableStringify } from './util.js';
import { candidateHash, checksClosable, hasPendingReviewResults, latestReviews, resolvedChecks } from './reviews.js';
import { assertSafeUrl } from './security/url.js';
import { listJson } from './store.js';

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

function memberIdKey(event) {
  return [...new Set((event.members || []).map(candidateId).filter(Boolean))].sort().join(',');
}

/** Persisted evidence for this run is the authoritative event membership. */
async function loadPersistedEvents(root, runId) {
  if (!runId) return [];
  let records;
  try { records = await listJson(root, 'evidence'); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  return records.filter((record) => record && record.event_id && record.run_id === runId);
}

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
  if (typeof runManifest.run_id !== 'string') throw new TypeError('publishSnapshot requires a string runManifest.run_id');
  const runId = safeFileId(runManifest.run_id);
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
    if (candidate.fetch_status !== 'ok') return false;
    if (candidate.score_failed) return false;
    try {
      assertSafeUrl(candidate.source_url);
      assertSafeUrl(candidate.final_url);
      for (const value of [candidate.source_ref, candidate.source_provenance?.source_url, candidate.source_provenance?.final_url, candidate.provenance?.source_url, candidate.provenance?.final_url]) {
        if (value !== null && value !== undefined && value !== '') assertSafeUrl(value);
      }
    } catch { return false; }
    if (!review || review.decision !== 'approve' || hasPendingReviewResults(review.check_results)) return false;
    // G6 closure uses the same fail-closed predicate as resolvedChecks(). A
    // review may close the original pending checks, but never with a
    // non-terminal, unknown or empty result.
    if (!checksClosable(candidate, review)) return false;
    // Strict runs may publish an explicitly marked pure list when scoring is
    // unavailable, but never silently turn a missing score into an item.
    if (!hasScore(candidate) && !hasExplicitUnscoredReason(candidate) && strict) return false;
    return true;
  });
  // Candidate hashes are mandatory and must still equal the canonical
  // review-content projection, so a post-review summary/body edit cannot reuse
  // an older approval.
  for (const candidate of reviewed) {
    try { candidateHash(candidate); }
    catch (error) {
      const failure = new Error(`candidate hash missing or stale: ${candidateId(candidate)}`);
      failure.code = 'CANDIDATE_HASH_REQUIRED';
      failure.cause = error;
      throw failure;
    }
  }
  if (!reviewed.length) throw new NoPublishedSnapshotError();
  await ensureDir(publicationsDir(root));
  const byId = new Map(reviewed.map((candidate) => [candidateId(candidate), candidate]));
  // Event membership cannot be manufactured by omitting events: persisted
  // evidence for this run is authoritative, a conflicting caller payload is
  // rejected, and a candidate carrying an event_id is never published as an
  // independent item while its event stays withheld or partial.
  const persistedEvents = await loadPersistedEvents(root, runManifest.run_id);
  const knownEvents = new Map();
  for (const event of persistedEvents) knownEvents.set(event.event_id, event);
  for (const event of events) {
    if (!event?.event_id) continue;
    const persisted = knownEvents.get(event.event_id);
    if (!persisted) {
      const error = new Error(`event provenance missing for ${event.event_id}`);
      error.code = 'EVENT_PROVENANCE_REQUIRED';
      throw error;
    }
    if (event.run_id !== undefined && event.run_id !== runManifest.run_id) {
      const error = new Error(`event run mismatch for ${event.event_id}`);
      error.code = 'EVENT_PROVENANCE_MISMATCH';
      throw error;
    }
    if (memberIdKey(persisted) !== memberIdKey(event)) {
      const error = new Error(`event membership mismatch for ${event.event_id}`);
      error.code = 'EVENT_PROVENANCE_MISMATCH';
      throw error;
    }
  }
  const eventCandidateIds = new Set();
  for (const event of knownEvents.values()) {
    for (const member of event.members || []) {
      const id = candidateId(member);
      if (id) eventCandidateIds.add(id);
    }
  }
  for (const candidate of reviewed) {
    if (candidate.event_id) eventCandidateIds.add(candidateId(candidate));
  }
  // An event is publishable only when every member was reviewed in this run.
  // Incomplete events are not flattened into individual items; truly independent
  // candidates (not present in any event) are handled separately below.
  const publishedEvents = [];
  const eventItems = [];
  for (const event of knownEvents.values()) {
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
    const jsonFile = path.join(publicationsDir(root), `${runId}.json`);
    const mdFile = path.join(publicationsDir(root), `${runId}.md`);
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
  if (typeof runId !== 'string' || !runId) throw new TypeError('readSnapshot requires a string runId');
  const safeRunId = safeFileId(runId);
  const file = path.join(publicationsDir(root), `${safeRunId}.json`);
  const snapshot = await readJson(file, null);
  if (!snapshot) return null;
  return { ...snapshot, publication_state: await publicationState(root, safeRunId) };
}

export async function readCurrentSnapshot(root) {
  const pointer = await readJson(path.join(publicationsDir(root), 'current.json'), null);
  if (!pointer?.current_run_id || typeof pointer.current_run_id !== 'string') return null;
  const safeRunId = safeFileId(pointer.current_run_id);
  const file = path.join(publicationsDir(root), `${safeRunId}.json`);
  try { return { ...(await readJson(file)), publication_state: 'current' }; } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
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
