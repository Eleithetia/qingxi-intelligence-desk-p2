import { appendJson, listJson } from './store.js';
import { isoNow, randomId, stableStringify } from './util.js';
import { assertCandidateIntegrity } from './hashing.js';

/** Only these statuses may close a check. Everything else stays open. */
export const TERMINAL_CHECK_STATUSES = Object.freeze(['completed', 'resolved', 'closed']);

function candidateId(candidate) { return candidate?.candidate_id || candidate?.signal_id || null; }

/** The review binding follows the canonical review-content projection. */
export function candidateHash(candidate) {
  return assertCandidateIntegrity(candidate || {});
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

/**
 * The single G6 predicate. A check is closed only when it is untriggered or it
 * carries an explicit terminal status AND a usable result. Missing status,
 * `pending`, `pending_human_review`, `in_progress`, `draft`, `failed`, empty
 * strings, empty objects and empty arrays never close a check.
 */
export function isCheckClosed(check) {
  if (!check || typeof check !== 'object') return false;
  if (check.triggered === false) return true;
  if (!TERMINAL_CHECK_STATUSES.includes(check.status)) return false;
  return hasUsableCheckResult(check);
}

/**
 * A review result closes a triggered candidate check only when it does not
 * claim that it was itself untriggered. `triggered:false` is valid on the
 * candidate definition, but must not be accepted from the closing result.
 */
export function isReviewResultClosed(result) {
  return Boolean(result && result.triggered !== false && isCheckClosed(result));
}

/** Review results fail closed on malformed or non-array check_results. */
export function hasPendingReviewResults(value) {
  if (value === undefined) return false;
  const results = Array.isArray(value)
    ? value
    : (value && typeof value === 'object' && Object.hasOwn(value, 'check_results') ? value.check_results : null);
  if (!Array.isArray(results)) return true;
  return results.some((result) => !isReviewResultClosed(result));
}

function candidateCheckPlan(value) {
  if (Array.isArray(value)) return { valid: true, checks: value };
  if (!value || typeof value !== 'object') return { valid: true, checks: [] };
  const checks = [];
  if (Object.hasOwn(value, 'checks')) {
    if (!Array.isArray(value.checks)) return { valid: false, checks: [] };
    checks.push(...value.checks);
  }
  if (Object.hasOwn(value, 'verification')) {
    const verification = value.verification;
    if (!verification || typeof verification !== 'object' || Array.isArray(verification)) {
      return { valid: false, checks: [] };
    }
    if (Object.hasOwn(verification, 'checks')) {
      if (!Array.isArray(verification.checks)) return { valid: false, checks: [] };
      checks.push(...verification.checks);
    }
  }
  const seenById = new Map();
  const uniqueChecks = [];
  for (const check of checks) {
    const checkId = check && typeof check === 'object' ? check.check_id : null;
    if (!checkId) {
      uniqueChecks.push(check);
      continue;
    }
    const prior = seenById.get(checkId);
    if (prior) {
      if (stableStringify(prior) !== stableStringify(check)) return { valid: false, checks: [] };
      continue;
    }
    seenById.set(checkId, check);
    uniqueChecks.push(check);
  }
  return { valid: true, checks: uniqueChecks };
}

export function hasPendingChecks(value) {
  const plan = candidateCheckPlan(value);
  if (!plan.valid) return true;
  return plan.checks.some((check) => !isCheckClosed(check));
}

/** Shared by latestReviews and publishSnapshot so both agree with resolvedChecks. */
export function checksClosable(candidate, review = null) {
  if (!hasPendingChecks(candidate)) return true;
  const results = Array.isArray(review) ? review : (review?.check_results || []);
  return hasClosedChecks(candidate, results);
}

export function hasClosedChecks(candidate, checkResults = []) {
  const plan = candidateCheckPlan(candidate);
  if (!plan.valid) return false;
  const checks = plan.checks;
  const triggered = checks.filter((check) => !(check && check.triggered === false));
  const pending = triggered.filter((check) => !isCheckClosed(check));
  if (!pending.length) return true;
  if (!Array.isArray(checkResults)) return false;
  const byId = new Map(checkResults
    .filter((result) => result && result.check_id)
    .map((result) => [result.check_id, result]));
  return pending.every((check) => {
    if (!check || typeof check !== 'object') return false;
    const result = byId.get(check.check_id);
    if (!isReviewResultClosed(result)) return false;
    if (check.template_version && result.template_version !== check.template_version) return false;
    return true;
  });
}

/**
 * Merge review results back into candidate checks using the same closure
 * predicate. A non-terminal or empty result leaves the original check intact;
 * the status is never invented.
 */
export function resolvedChecks(candidate, review = null) {
  const plan = candidateCheckPlan(candidate);
  const checks = plan.valid ? plan.checks : [];
  const rawResults = Array.isArray(review) ? review : review?.check_results;
  const results = new Map((Array.isArray(rawResults) ? rawResults : [])
    .filter((result) => result && result.check_id && isReviewResultClosed(result))
    .map((result) => [result.check_id, result]));
  return checks.map((check) => {
    const result = results.get(check?.check_id);
    if (!result) return check;
    if (check.template_version && result.template_version !== check.template_version) return check;
    return { ...check, ...result, status: result.status };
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
  if (decision === 'approve' && hasPendingReviewResults(check_results)) {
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
  const computedHashes = new Map();
  const invalidCandidates = new Set();
  const candidateById = new Map();
  for (const candidate of candidates) {
    const id = candidateId(candidate);
    if (!id) continue;
    candidateById.set(id, candidate);
    try { computedHashes.set(id, candidateHash(candidate)); }
    catch { invalidCandidates.add(id); }
  }
  const map = new Map();
  const blocked = new Set();
  for (const review of reviews.slice().sort((a, b) => String(a.reviewed_at).localeCompare(String(b.reviewed_at)))) {
    const id = review.candidate_id;
    const sameRunConfig = review.run_id === runId && review.config_hash === configHash;
    const bindingValid = Boolean(sameRunConfig
      && (!promptVersion || review.prompt_version === promptVersion)
      && (!promptTemplateVersion || review.prompt_template_version === promptTemplateVersion)
      && typeof review.candidate_hash === 'string' && review.candidate_hash.trim().length > 0
      && !invalidCandidates.has(id)
      && computedHashes.has(id)
      && computedHashes.get(id) === review.candidate_hash);
    if (!bindingValid) {
      // A stale or malformed review must not leave an older approval active.
      if (strict) {
        if (map.has(id)) map.delete(id);
        if (sameRunConfig) blocked.add(id);
      }
      continue;
    }
    const candidate = candidateById.get(id);
    const reviewPending = hasPendingReviewResults(review.check_results);
    const closable = checksClosable(candidate, review);
    if (review.decision === 'approve' && (!closable || reviewPending)) {
      map.delete(id);
      blocked.add(id);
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
  return new Set([...map.entries()]
    .filter(([, review]) => review.decision === 'approve' && !hasPendingReviewResults(review.check_results))
    .map(([id]) => id));
}
