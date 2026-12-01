import { sha256 } from '../util.js';

export const SOURCE_ROLES = Object.freeze({
  DEFINITION: 'definition',
  PRIMARY_RESEARCH: 'primary_research',
  REVIEW: 'review',
  METHOD_DATA: 'method_data',
  COUNTEREVIDENCE: 'counterevidence',
  METADATA_INDEX: 'metadata_index'
});

/** Which quota bucket a source role counts against. */
export const QUOTA_ROLE_MAP = Object.freeze({
  definition: ['definition'],
  primary_or_review: ['primary_research', 'review'],
  method_or_data: ['method_data'],
  counterevidence: ['counterevidence']
});

/**
 * Candidate sources only. Nothing here is approved: `status` is `proposed`
 * until approveSource() is called with explicit verification evidence.
 */
export const SOURCE_REGISTRY = Object.freeze([
  { source_id: 'pubmed', publisher: 'NCBI/NLM', source_role: 'primary_research', access_kind: 'api', url: 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/', evidence_scope: 'literature', license: 'mixed', url_stability: 'high', status: 'proposed', verified_by: null, verified_at: null, evidence_refs: [] },
  { source_id: 'europe-pmc', publisher: 'Europe PMC', source_role: 'review', access_kind: 'api', url: 'https://www.ebi.ac.uk/europepmc/webservices/rest/', evidence_scope: 'literature_fulltext', license: 'mixed', url_stability: 'high', status: 'proposed', verified_by: null, verified_at: null, evidence_refs: [] },
  { source_id: 'crossref', publisher: 'Crossref', source_role: 'metadata_index', access_kind: 'api', url: 'https://api.crossref.org/', evidence_scope: 'metadata', license: 'open', url_stability: 'high', status: 'proposed', verified_by: null, verified_at: null, evidence_refs: [] },
  { source_id: 'openalex', publisher: 'OpenAlex', source_role: 'metadata_index', access_kind: 'api', url: 'https://api.openalex.org/', evidence_scope: 'metadata', license: 'open', url_stability: 'high', status: 'proposed', verified_by: null, verified_at: null, evidence_refs: [] },
  { source_id: 'nih-nimh-brain', publisher: 'NIH/NIMH/BRAIN Initiative', source_role: 'definition', access_kind: 'web', url: 'https://www.braininitiative.nih.gov/', evidence_scope: 'official_definition', license: 'public', url_stability: 'medium', status: 'proposed', verified_by: null, verified_at: null, evidence_refs: [] },
  { source_id: 'hcp', publisher: 'Human Connectome Project', source_role: 'method_data', access_kind: 'dataset', url: 'https://www.humanconnectome.org/', dataset_id: 'hcp', evidence_scope: 'public_data', license: 'data-use-agreement', url_stability: 'medium', status: 'proposed', verified_by: null, verified_at: null, evidence_refs: [] },
  { source_id: 'allen-brain-atlas', publisher: 'Allen Institute', source_role: 'definition', access_kind: 'dataset', url: 'https://atlas.brain-map.org/', dataset_id: 'allen-human-atlas', evidence_scope: 'anatomical_reference', license: 'allen-terms', url_stability: 'medium', status: 'proposed', verified_by: null, verified_at: null, evidence_refs: [] },
  { source_id: 'openneuro', publisher: 'OpenNeuro', source_role: 'method_data', access_kind: 'dataset', url: 'https://openneuro.org/', evidence_scope: 'public_data', license: 'per-dataset', url_stability: 'medium', status: 'proposed', verified_by: null, verified_at: null, evidence_refs: [] },
  { source_id: 'neurovault', publisher: 'NeuroVault', source_role: 'method_data', access_kind: 'dataset', url: 'https://neurovault.org/', evidence_scope: 'statistical_maps', license: 'per-collection', url_stability: 'medium', status: 'proposed', verified_by: null, verified_at: null, evidence_refs: [] },
  { source_id: 'zenodo', publisher: 'Zenodo', source_role: 'metadata_index', access_kind: 'archive', url: 'https://zenodo.org/', evidence_scope: 'doi_archive', license: 'per-record', url_stability: 'high', status: 'proposed', verified_by: null, verified_at: null, evidence_refs: [] },
  { source_id: 'figshare', publisher: 'Figshare', source_role: 'metadata_index', access_kind: 'archive', url: 'https://figshare.com/', evidence_scope: 'doi_archive', license: 'per-record', url_stability: 'high', status: 'proposed', verified_by: null, verified_at: null, evidence_refs: [] },
  { source_id: 'counterevidence-search', publisher: 'multi-index', source_role: 'counterevidence', access_kind: 'query_plan', url: 'https://www.ebi.ac.uk/europepmc/webservices/rest/search', evidence_scope: 'counterevidence', license: 'n/a', url_stability: 'high', status: 'proposed', verified_by: null, verified_at: null, evidence_refs: [] }
]);

const DOI_PATTERN = /10\.\d{4,9}\/[^?#\s]+/i;

/**
 * One independent source = one publisher / dataset / paper-derived page. Two
 * mirrors, two landing pages or two aggregator records of the same work must
 * collapse to a single key, otherwise the quota can be satisfied by duplication.
 */
export function independenceKey(entry = {}) {
  if (entry.independence_group) return `group:${entry.independence_group}`;
  const doi = String(entry.url || entry.identifier || '').match(DOI_PATTERN)?.[0];
  if (doi) return `doi:${doi.toLowerCase()}`;
  if (entry.dataset_id) return `dataset:${String(entry.dataset_id).toLowerCase()}`;
  if (entry.derived_from_paper) return `paper:${String(entry.derived_from_paper).toLowerCase()}`;
  const publisher = entry.publisher || entry.source_id || 'unknown';
  return `publisher:${String(publisher).toLowerCase()}`;
}

export function sourcesForRole(role) {
  return SOURCE_REGISTRY.filter((entry) => entry.source_role === role);
}

export function registryEntry(sourceId) {
  return SOURCE_REGISTRY.find((entry) => entry.source_id === sourceId) || null;
}

/** Registry promotion is explicit: no verification record, no approved status. */
export function approveSource(registry, sourceId, { verifiedBy, verifiedAt, evidenceRefs = [] } = {}) {
  if (!verifiedBy || !verifiedAt || !evidenceRefs.length) {
    const error = new Error(`source ${sourceId} cannot be approved without verifiedBy, verifiedAt and evidenceRefs`);
    error.code = 'SOURCE_VERIFICATION_REQUIRED';
    throw error;
  }
  let found = false;
  const next = registry.map((entry) => {
    if (entry.source_id !== sourceId) return entry;
    found = true;
    return { ...entry, status: 'approved', verified_by: verifiedBy, verified_at: verifiedAt, evidence_refs: [...evidenceRefs] };
  });
  if (!found) throw new Error(`unknown source: ${sourceId}`);
  return next;
}

export function registryDigest(registry = SOURCE_REGISTRY) {
  return sha256(JSON.stringify(registry.map((entry) => [entry.source_id, entry.source_role, entry.status])));
}
