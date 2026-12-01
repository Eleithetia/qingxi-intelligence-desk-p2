import { sha256, stableStringify } from './util.js';
import { canonicalizeUrl } from './security/url.js';

export const REVIEW_CONTENT_SCHEMA = 'p3.review-content.v2';
export const PROVENANCE_SCHEMA = 'p3.provenance.v2';

/**
 * Fields that can change what a reader actually sees after publication.
 * Every one of them enters the canonical projection on its own line. There is
 * deliberately no `a ?? b ?? c` fallback between summary / body / text: a
 * fallback would let a post-review edit of `summary` keep the old digest when
 * `body` happens to be present.
 */
const PROVENANCE_FIELDS = Object.freeze([
  'source_id',
  'source_type',
  'publisher',
  'access_kind',
  'license',
  'identifier',
  'version',
  'retrieved_via'
]);

function canonicalUrl(value) {
  if (value === null || value === undefined || value === '') return null;
  try { return canonicalizeUrl(String(value)); }
  catch (error) {
    const blocked = new Error('invalid URL in canonical review-content projection');
    blocked.code = 'BLOCKED_URL';
    blocked.cause = error;
    throw blocked;
  }
}

function firstText(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null) return String(value);
  }
  return null;
}

function provenanceProjection(entry = {}) {
  const raw = entry.source_provenance || entry.provenance || {};
  const projection = {};
  for (const field of PROVENANCE_FIELDS) {
    const value = raw[field] ?? entry[field] ?? null;
    projection[field] = value === undefined ? null : value;
  }
  return projection;
}

function withoutDerivedHashes(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value ?? null;
  const { entry_hash: _entryHash, candidate_hash: _candidateHash, provenance_hash: _provenanceHash, ...rest } = value;
  return rest;
}

function publicationProjection(entry = {}) {
  return {
    source_ref: entry.source_ref ?? null,
    source_rating: entry.source_rating ?? null,
    author: entry.author ?? null,
    fact_confidence: entry.fact_confidence ?? null,
    verification: entry.verification ?? null,
    evidence_status: entry.evidence_status ?? null,
    method_tags: entry.method_tags ?? null,
    perspective_note: entry.perspective_note ?? null,
    alternative_explanations: entry.alternative_explanations ?? null,
    reviewed_by: entry.reviewed_by ?? null,
    reviewed_at: entry.reviewed_at ?? null,
    metadata: entry.metadata ?? null,
    news_importance: entry.news_importance ?? null,
    interest_score: entry.interest_score ?? null,
    interest_relevance: entry.interest_relevance ?? null,
    raw_ref: entry.raw_ref ?? null,
    text_ref: entry.text_ref ?? null,
    content_hash: entry.content_hash ?? null,
    text_hash: entry.text_hash ?? null,
    source_provenance: withoutDerivedHashes(entry.source_provenance),
    provenance: withoutDerivedHashes(entry.provenance)
  };
}

function scoringProjection(entry = {}) {
  return {
    score: entry.score ?? null,
    raw_score: entry.raw_score ?? null,
    sample_scores: Array.isArray(entry.sample_scores) ? entry.sample_scores : null,
    is_s_tier: entry.is_s_tier ?? null,
    score_failed: entry.score_failed ?? false,
    score_skipped: entry.score_skipped ?? false,
    score_skip_reason: entry.score_skip_reason ?? null,
    unscored: entry.unscored ?? false,
    unscored_reason: entry.unscored_reason ?? null,
    score_kind: entry.score_kind ?? null,
    llm_state: entry.llm_state ?? null,
    prompt_version: entry.prompt_version ?? null,
    prompt_template_version: entry.prompt_template_version ?? null
  };
}

function checkPlanProjection(entry = {}) {
  const checks = Object.hasOwn(entry, 'checks') ? entry.checks : [];
  let verificationChecks = [];
  if (Object.hasOwn(entry, 'verification')) {
    const verification = entry.verification;
    if (verification && typeof verification === 'object' && !Array.isArray(verification)) {
      verificationChecks = Object.hasOwn(verification, 'checks') ? verification.checks : [];
    } else {
      // Preserve malformed representations in the digest instead of collapsing
      // them to an empty plan. Review closure will fail closed on the same value.
      verificationChecks = verification;
    }
  }
  return { checks, verification_checks: verificationChecks };
}

/** The single canonical description of publishable review content. */
export function reviewContentProjection(entry = {}) {
  return {
    schema_version: REVIEW_CONTENT_SCHEMA,
    title: firstText(entry.page_title, entry.title),
    summary: firstText(entry.summary),
    body: firstText(entry.body, entry.body_text),
    text: firstText(entry.text, entry.text_body),
    source_url: canonicalUrl(entry.source_url),
    final_url: canonicalUrl(entry.final_url),
    identifier: firstText(entry.identifier, entry.metadata?.identifier),
    version: firstText(entry.version, entry.metadata?.version),
    published_at: entry.published_at ?? null,
    provenance: provenanceProjection(entry),
    publication: publicationProjection(entry),
    scoring: scoringProjection(entry),
    check_plan: checkPlanProjection(entry)
  };
}

export function computeEntryHash(entry = {}) {
  return sha256(stableStringify(reviewContentProjection(entry)));
}

export const computeReviewHash = computeEntryHash;
export const computeCandidateHash = computeEntryHash;

export function computeProvenanceHash(entry = {}) {
  const projection = reviewContentProjection(entry);
  return sha256(stableStringify({
    schema_version: PROVENANCE_SCHEMA,
    entry_hash: sha256(stableStringify(projection)),
    provenance: projection.provenance
  }));
}

function isNonEmptyHash(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Verify every supplied hash slot against the canonical projection. Missing
 * slots are only tolerated when the caller does not require them; nothing is
 * silently dropped the way `.filter(Boolean)` used to.
 */
export function assertEntryHash(entry = {}, {
  requireEntryHash = false,
  requireCandidateHash = false,
  requireProvenanceHash = false
} = {}) {
  const expected = computeEntryHash(entry);
  const expectedProvenance = computeProvenanceHash(entry);
  const slots = [
    ['entry_hash', entry.entry_hash, expected, requireEntryHash],
    ['candidate_hash', entry.candidate_hash, expected, requireCandidateHash],
    ['source_provenance.entry_hash', entry.source_provenance?.entry_hash, expected, false],
    ['provenance.entry_hash', entry.provenance?.entry_hash, expected, false],
    ['source_provenance.provenance_hash', entry.source_provenance?.provenance_hash, expectedProvenance, requireProvenanceHash],
    ['provenance.provenance_hash', entry.provenance?.provenance_hash, expectedProvenance, false]
  ];
  const problems = [];
  for (const [name, value, expectedValue, required] of slots) {
    if (!isNonEmptyHash(value)) {
      if (required) problems.push({ name, reason: 'missing' });
      continue;
    }
    if (value !== expectedValue) problems.push({ name, reason: 'mismatch', expected: expectedValue, supplied: value });
  }
  if (problems.length) {
    const error = new Error('entry hash does not match canonical review-content projection');
    error.code = problems.some((problem) => problem.reason === 'missing') ? 'ENTRY_HASH_REQUIRED' : 'ENTRY_HASH_MISMATCH';
    error.expected = expected;
    error.expected_provenance_hash = expectedProvenance;
    error.problems = problems;
    throw error;
  }
  return expected;
}

/** A candidate must carry both hashes and both must equal the recomputation. */
export function assertCandidateIntegrity(candidate = {}) {
  return assertEntryHash(candidate, { requireEntryHash: true, requireCandidateHash: true });
}
