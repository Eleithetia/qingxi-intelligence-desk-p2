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
        { identity: { key: member.identity?.key }, canonicalUrl: member.canonicalUrl },
        { identity: { key: other.identity?.key }, canonicalUrl: other.canonicalUrl }
      ));
      const conflictingVersion = Boolean(member.identity?.family) && members.some((other, otherIndex) => otherIndex !== memberIndex && other.identity?.family === member.identity?.family && other.identity?.key !== member.identity?.key);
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
