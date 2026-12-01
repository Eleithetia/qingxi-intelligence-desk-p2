import { sha256, normalizeWhitespace, truncate, isoNow } from '../util.js';
import { canonicalizeUrl } from '../security/url.js';
import { assertEntryHash, computeProvenanceHash } from '../hashing.js';

export const SIGNAL_FIELDS = [
  'source_url', 'final_url', 'source_type', 'fetched_at', 'http_status', 'content_type', 'charset_used',
  'charset_source', 'page_title', 'author', 'published_at', 'extractor_version', 'content_hash', 'raw_ref',
  'text_ref', 'truncated', 'original_chars', 'fetch_status', 'skip_reason'
];

/**
 * Normalize one SignalItem while keeping the fetched response and the extracted
 * item text distinct. `content_hash` always refers to raw_body when supplied;
 * `text_hash` refers to the extracted/derived body.
 */
export function normalizeSignal(input = {}) {
  const rawBody = String(input.raw_body ?? input.body ?? input.text ?? '');
  const extractedBody = String(input.text_body ?? input.body ?? input.text ?? '');
  const rawSourceUrl = input.source_url || input.url;
  if (!rawSourceUrl) throw new Error('SignalItem requires source_url');
  const syntheticUrl = input.synthetic_url === true && input.url_kind === 'synthetic' && input.fetch_status === 'failed';
  let sourceUrl = null;
  let finalUrl = null;
  let sourceRef = null;
  let sourceUrlError = null;
  let finalUrlError = null;
  let sourceRefError = null;
  if (!syntheticUrl) {
    try { sourceUrl = canonicalizeUrl(rawSourceUrl); } catch (error) { sourceUrlError = error; }
    const rawFinalUrl = input.final_url || rawSourceUrl;
    try { finalUrl = canonicalizeUrl(rawFinalUrl); } catch (error) { finalUrlError = error; }
    const rawSourceRef = input.source_ref || finalUrl;
    if (rawSourceRef) {
      try { sourceRef = canonicalizeUrl(rawSourceRef); } catch (error) { sourceRefError = error; }
    }
  }
  const invalidUrl = !syntheticUrl && Boolean(sourceUrlError || finalUrlError || sourceRefError);
  const hasFetchStatus = Object.hasOwn(input, 'fetch_status');
  const requestedFetchStatus = hasFetchStatus ? input.fetch_status : 'ok';
  const invalidFetchStatus = typeof requestedFetchStatus !== 'string' || !['ok', 'partial', 'failed'].includes(requestedFetchStatus);
  const normalizedFetchStatus = invalidUrl || invalidFetchStatus ? 'failed' : requestedFetchStatus;
  const normalizedSkipReason = invalidUrl ? 'BLOCKED_URL' : (invalidFetchStatus ? 'INVALID_FETCH_STATUS' : (input.skip_reason || null));
  const originalChars = input.original_chars ?? rawBody.length;
  const maxChars = input.max_chars ?? 120_000;
  const text = extractedBody.length > maxChars ? extractedBody.slice(0, maxChars) : extractedBody;
  const failed = normalizedFetchStatus !== 'ok';
  const rawHash = failed ? null : sha256(rawBody);
  const normalizedFetchError = invalidUrl ? 'BLOCKED_URL' : (input.fetch_error || null);
  const pageTitle = normalizeWhitespace(input.page_title || input.title || '');
  const identifier = input.identifier ?? input.source_provenance?.identifier ?? input.metadata?.identifier ?? null;
  const version = input.version ?? input.source_provenance?.version ?? input.metadata?.version ?? null;
  // Hashes are derived outputs, never trusted as input. Build the complete
  // normalized shape first so publication-visible provenance fields are bound
  // to exactly the object that leaves this function.
  const sourceProvenance = {
    ...(input.source_provenance || {}),
    source_id: input.source_provenance?.source_id ?? input.source_id ?? input.metadata?.source_id ?? null,
    source_type: input.source_provenance?.source_type ?? input.source_type ?? 'unknown',
    publisher: input.source_provenance?.publisher || input.publisher || input.metadata?.publisher || input.author || null,
    source_url: sourceUrl,
    final_url: finalUrl,
    fetched_at: input.fetched_at || input.source_provenance?.fetched_at || isoNow(),
    raw_ref: input.raw_ref ?? input.source_provenance?.raw_ref ?? null,
    text_ref: input.text_ref ?? input.source_provenance?.text_ref ?? null,
    content_hash: rawHash,
    entry_hash: undefined,
    provenance_hash: undefined,
    source_ref: sourceRef,
    identifier,
    version,
    source_rating: input.source_rating ?? input.source_provenance?.source_rating ?? null
  };
  const legacyProvenance = {
    ...(input.provenance || {}),
    source_ref: sourceRef,
    source_url: sourceUrl,
    final_url: finalUrl,
    source_type: input.source_type || 'unknown',
    source_rating: input.source_rating ?? input.provenance?.source_rating ?? null,
    fetched_at: input.fetched_at || input.provenance?.fetched_at || isoNow(),
    raw_ref: input.raw_ref ?? input.provenance?.raw_ref ?? null,
    text_ref: input.text_ref ?? input.provenance?.text_ref ?? null,
    content_hash: rawHash,
    entry_hash: undefined,
    provenance_hash: undefined
  };
  const normalized = {
    signal_id: input.signal_id || `sig_${sha256(`${finalUrl || sourceUrl || ''}|${input.published_at || ''}|${input.page_title || ''}`).slice(0, 20)}`,
    source_id: input.source_id || input.metadata?.source_id || sourceProvenance.source_id || null,
    source_url: sourceUrl, final_url: finalUrl,
    source_type: input.source_type || 'unknown', fetched_at: input.fetched_at || isoNow(),
    http_status: input.http_status ?? null, content_type: input.content_type || 'text/plain',
    response_headers: input.response_headers || {}, redirect_chain: input.redirect_chain || [],
    fetch_error: normalizedFetchError, parser_error: input.parser_error || null,
    charset_used: input.charset_used || 'utf-8', charset_source: input.charset_source || 'default',
    page_title: pageTitle,
    author: normalizeWhitespace(input.author || ''), published_at: input.published_at || null,
    extractor_version: input.extractor_version || 'p2-normalize-v2', content_hash: rawHash,
    entry_hash: undefined,
    text_hash: sha256(text),
    raw_ref: input.raw_ref || null, text_ref: input.text_ref || null,
    truncated: Boolean(input.truncated ?? extractedBody.length > maxChars), original_chars: originalChars,
    fetch_status: normalizedFetchStatus, skip_reason: normalizedSkipReason,
    summary: truncate(normalizeWhitespace(input.summary || text), input.summary_chars || 4000),
    body: text,
    raw_body: rawBody,
    text_body: text,
    source_ref: sourceRef,
    url_kind: syntheticUrl ? 'synthetic' : 'http', synthetic_url: syntheticUrl,
    identifier,
    version,
    source_rating: input.source_rating || null,
    source_provenance: sourceProvenance,
    provenance: legacyProvenance,
    fact_confidence: input.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', independence_group: input.independence_group || null, evidence_refs: [] },
    fact_credibility: input.fact_credibility || { status: 'unassessed', score: null, basis: [] },
    news_importance: input.news_importance || { level: 'unknown', score: null, basis: [] },
    interest_score: input.interest_score ?? null,
    interest_relevance: input.interest_relevance || { status: 'unassessed', score: null, basis: [] },
    evidence_status: input.evidence_status || 'unreviewed',
    method_tags: input.method_tags || [],
    perspective_note: input.perspective_note || '',
    alternative_explanations: input.alternative_explanations || [],
    reviewed_by: input.reviewed_by || null,
    reviewed_at: input.reviewed_at || null,
    verification: Object.hasOwn(input, 'verification') ? input.verification : { status: 'unverified', checks: [] },
    checks: Object.hasOwn(input, 'checks') ? input.checks : [],
    metadata: input.metadata || {}
  };
  const entryHash = assertEntryHash(normalized);
  const provenanceHash = computeProvenanceHash(normalized);
  return {
    ...normalized,
    entry_hash: entryHash,
    candidate_hash: entryHash,
    source_provenance: { ...sourceProvenance, entry_hash: entryHash, provenance_hash: provenanceHash },
    provenance: { ...legacyProvenance, entry_hash: entryHash, provenance_hash: provenanceHash }
  };
}
