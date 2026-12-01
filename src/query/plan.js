import { sha256 } from '../util.js';
import { SOURCE_ROLES, QUOTA_ROLE_MAP, independenceKey } from './source-roles.js';

export const PLAN_SCHEMA = 'p3.query-plan.v1';

export const RINGS = Object.freeze([
  { ring: 0, name: 'definition_disambiguation' },
  { ring: 1, name: 'mechanism_theory' },
  { ring: 2, name: 'method_public_data' },
  { ring: 3, name: 'application_mapping' },
  { ring: 4, name: 'counterevidence_boundary' }
]);

export const DEFAULT_SOURCE_QUOTA = Object.freeze({
  definition: 1,
  primary_or_review: 2,
  method_or_data: 1,
  counterevidence: 1
});

export const DEFAULT_BUDGET = Object.freeze({
  max_urls: 24,
  max_depth: 4,
  max_llm_calls: 40,
  used_urls: 0,
  used_llm_calls: 0
});

export const STOP_CONDITION_IDS = Object.freeze([
  'no_new_entities',
  'quota_satisfied',
  'budget_exhausted',
  'ambiguity_unresolved',
  'analogy_only'
]);

/**
 * Seed hints are candidate expansions, never facts. `auto_confirmable: false`
 * marks an abbreviation with no dominant expansion in the field: it stays
 * ambiguous until a human explicitly confirms it.
 */
// Domain-specific abbreviation expansions are supplied by the caller after
// evidence-backed disambiguation. Keeping the default empty prevents an example
// such as DMN/AMN from becoming a fixed research taxonomy.
export const SEED_HINTS = Object.freeze({});

function slug(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'unresolved';
}

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function ringEntries(plan, ringNumber) {
  return (plan.rings || []).find((item) => item.ring === ringNumber)?.entries || [];
}

function quotaRoleFor(role) {
  for (const [bucket, roles] of Object.entries(QUOTA_ROLE_MAP)) {
    if (roles.includes(role)) return bucket;
  }
  return null;
}

export function createQueryPlan(seedTopic, {
  abbreviations = [],
  aliases = [],
  domains = [],
  timeRange = null,
  hints = SEED_HINTS,
  budget = {},
  sourceQuota = DEFAULT_SOURCE_QUOTA
} = {}) {
  const seed = String(seedTopic || '').trim();
  if (!seed) throw new Error('seed_topic is required');
  const surfaces = abbreviations.length
    ? abbreviations.map(String)
    : Object.keys(hints).filter((surface) => seed.toUpperCase().includes(surface));
  const ambiguity = [];
  for (const surface of surfaces) {
    const hintList = hints[surface] || [];
    if (!hintList.length) {
      ambiguity.push({
        concept_id: `${surface}:unresolved`, surface_form: surface, kind: 'abbreviation', expansion: null,
        domain: 'unknown', time_range: timeRange, status: 'proposed', auto_confirmable: false, evidence_refs: []
      });
      continue;
    }
    for (const hint of hintList) {
      ambiguity.push({
        concept_id: `${surface}:${slug(hint.expansion)}`, surface_form: surface, kind: 'abbreviation',
        expansion: hint.expansion, domain: hint.domain || 'unknown', time_range: timeRange,
        status: 'proposed', auto_confirmable: hint.auto_confirmable !== false, evidence_refs: []
      });
    }
  }
  for (const alias of aliases) {
    ambiguity.push({
      concept_id: `alias:${slug(alias)}`, surface_form: String(alias), kind: 'alias', expansion: String(alias),
      domain: 'unknown', time_range: timeRange, status: 'proposed', auto_confirmable: true, evidence_refs: []
    });
  }
  for (const domain of domains) {
    ambiguity.push({
      concept_id: `domain:${slug(domain)}`, surface_form: seed, kind: 'domain', expansion: String(domain),
      domain: 'unknown', time_range: timeRange, status: 'proposed', auto_confirmable: true, evidence_refs: []
    });
  }
  if (timeRange) {
    ambiguity.push({
      concept_id: `time:${slug(timeRange)}`, surface_form: seed, kind: 'time_range', expansion: String(timeRange),
      domain: 'unknown', time_range: timeRange, status: 'proposed', auto_confirmable: true, evidence_refs: []
    });
  }

  const plan = {
    schema_version: PLAN_SCHEMA,
    plan_id: `plan_${sha256(JSON.stringify({ seed, surfaces: ambiguity.map((candidate) => candidate.concept_id) })).slice(0, 20)}`,
    seed_topic: seed,
    ambiguity_candidates: ambiguity,
    canonical_terms: [],
    rings: RINGS.map((ring) => ({ ...ring, status: 'open', terms: [], entries: [], new_entities: 0 })),
    required_evidence_roles: Object.entries(sourceQuota).map(([bucket, minCount]) => ({
      role: bucket, min_count: minCount, roles: QUOTA_ROLE_MAP[bucket] || [bucket], satisfied_count: 0
    })),
    source_quota: { ...sourceQuota },
    budget: { ...DEFAULT_BUDGET, ...budget },
    sources: [],
    stop_conditions: [],
    progress: { last_ring_new_entities: null, rings_completed: 0 },
    judgements: null
  };
  return refreshPlan(plan);
}

function refreshPlan(plan) {
  const next = clone(plan);
  next.canonical_terms = buildCanonicalTerms(next);
  const quota = summarizeQuota(next);
  next.required_evidence_roles = (next.required_evidence_roles || []).map((role) => ({
    ...role, satisfied_count: quota.byRole[role.role]?.independent || 0
  }));
  next.stop_conditions = evaluateStopConditions({ ...next, quotaSummary: quota });
  next.judgements = assessJudgements(next);
  return next;
}

export function buildCanonicalTerms(plan) {
  const bySurface = new Map();
  for (const candidate of plan.ambiguity_candidates || []) {
    if (!bySurface.has(candidate.surface_form)) bySurface.set(candidate.surface_form, []);
    bySurface.get(candidate.surface_form).push(candidate);
  }
  const terms = [];
  for (const [surface, candidates] of bySurface) {
    const confirmed = candidates.filter((candidate) => candidate.status === 'confirmed');
    if (confirmed.length !== 1) continue;
    terms.push({
      concept_id: confirmed[0].concept_id,
      surface_form: surface,
      term: confirmed[0].expansion,
      kind: confirmed[0].kind,
      domain: confirmed[0].domain,
      time_range: confirmed[0].time_range,
      evidence_refs: confirmed[0].evidence_refs
    });
  }
  return terms;
}

export function confirmAmbiguity(plan, conceptId, { evidenceRefs = [], humanConfirmed = false } = {}) {
  const next = clone(plan);
  const target = (next.ambiguity_candidates || [])
    .find((candidate) => candidate.concept_id === conceptId || candidate.surface_form === conceptId);
  if (!target) throw new Error(`unknown ambiguity candidate: ${conceptId}`);
  const refs = [...new Set([...(target.evidence_refs || []), ...evidenceRefs.filter(Boolean)])];
  if (!refs.length || !target.expansion) {
    target.status = 'ambiguous';
    return refreshPlan(next);
  }
  if (target.auto_confirmable === false && !humanConfirmed) {
    target.status = 'ambiguous';
    target.requires_human = true;
    return refreshPlan(next);
  }
  target.evidence_refs = refs;
  target.status = 'confirmed';
  const siblings = next.ambiguity_candidates
    .filter((candidate) => candidate.surface_form === target.surface_form && candidate.concept_id !== target.concept_id);
  if (siblings.some((candidate) => candidate.status === 'confirmed')) {
    for (const candidate of [target, ...siblings]) candidate.status = 'ambiguous';
  }
  return refreshPlan(next);
}

export function addRingEvidence(plan, ringNumber, entries = []) {
  const next = clone(plan);
  const ring = (next.rings || []).find((item) => item.ring === ringNumber);
  if (!ring) throw new Error(`unknown ring: ${ringNumber}`);
  if (ring.status === 'blocked') throw new Error(`ring ${ringNumber} is blocked`);
  let newEntities = 0;
  for (const entry of entries) {
    const term = String(entry.term || '').trim();
    if (term && !ring.terms.includes(term)) {
      ring.terms.push(term);
      newEntities += 1;
    }
    const source = {
      source_id: entry.source_id || null,
      publisher: entry.publisher || null,
      source_role: entry.source_role || SOURCE_ROLES.METADATA_INDEX,
      access_kind: entry.access_kind || 'web',
      url: entry.url || null,
      identifier: entry.identifier || null,
      dataset_id: entry.dataset_id || null,
      derived_from_paper: entry.derived_from_paper || null,
      independence_group: entry.independence_group || null,
      evidence_scope: entry.evidence_scope || 'literature',
      license: entry.license || null,
      url_stability: entry.url_stability || 'unknown',
      status: entry.status === 'verified' ? 'verified' : 'proposed',
      ring: ringNumber,
      term: term || null,
      last_checked_at: entry.last_checked_at || null
    };
    source.independence_key = independenceKey(source);
    next.sources.push(source);
    ring.entries.push({
      term: term || null,
      source_id: source.source_id,
      source_role: source.source_role,
      evidence_scope: source.evidence_scope,
      independence_key: source.independence_key
    });
  }
  ring.new_entities += newEntities;
  if (entries.length && ring.status === 'open') ring.status = 'in_progress';
  next.progress = {
    ...next.progress,
    last_ring_new_entities: newEntities,
    rings_completed: next.rings.filter((item) => ringEntries(next, item.ring).length > 0).length
  };
  return refreshPlan(next);
}

export function summarizeQuota(plan) {
  const quota = plan.source_quota || DEFAULT_SOURCE_QUOTA;
  const byRole = {};
  for (const bucket of Object.keys(quota)) byRole[bucket] = { independent: 0, keys: [] };
  const seen = new Set();
  for (const source of plan.sources || []) {
    const bucket = quotaRoleFor(source.source_role);
    if (!bucket || !byRole[bucket]) continue;
    const key = source.independence_key || independenceKey(source);
    const composite = `${bucket}|${key}`;
    if (seen.has(composite)) continue;
    seen.add(composite);
    byRole[bucket].keys.push(key);
  }
  for (const bucket of Object.keys(byRole)) byRole[bucket].independent = byRole[bucket].keys.length;
  const missing = Object.keys(quota).filter((bucket) => byRole[bucket].independent < quota[bucket]);
  return { byRole, missing, satisfied: missing.length === 0 };
}

export function evaluateStopConditions(plan) {
  const quota = plan.quotaSummary || summarizeQuota(plan);
  const bySurface = new Map();
  for (const candidate of plan.ambiguity_candidates || []) {
    if (!bySurface.has(candidate.surface_form)) bySurface.set(candidate.surface_form, []);
    bySurface.get(candidate.surface_form).push(candidate);
  }
  const unresolved = [];
  for (const [surface, candidates] of bySurface) {
    const confirmed = candidates.filter((candidate) => candidate.status === 'confirmed');
    if (confirmed.length > 1) unresolved.push({ surface, reason: 'multiple_confirmed_expansions' });
    else if (!confirmed.length && candidates.some((candidate) => candidate.auto_confirmable === false)) {
      unresolved.push({ surface, reason: 'requires_human_disambiguation' });
    }
  }
  const ring3Mapped = ringEntries(plan, 3).some((entry) => entry.evidence_scope === 'engineering_mapping');
  const innerEvidence = ringEntries(plan, 1).length + ringEntries(plan, 2).length > 0;
  const budget = plan.budget || DEFAULT_BUDGET;
  const budgetSpent = Number(budget.used_urls || 0) >= Number(budget.max_urls ?? DEFAULT_BUDGET.max_urls)
    || Number(budget.used_llm_calls || 0) >= Number(budget.max_llm_calls ?? DEFAULT_BUDGET.max_llm_calls);
  return [
    {
      id: 'no_new_entities',
      met: plan.progress?.last_ring_new_entities === 0,
      halt: true,
      detail: '上一环没有新增 canonical term、机制、方法或反证实体'
    },
    {
      id: 'quota_satisfied',
      met: quota.satisfied,
      halt: true,
      detail: `缺口角色: ${quota.missing.join(', ') || 'none'}`
    },
    {
      id: 'budget_exhausted',
      met: budgetSpent,
      halt: true,
      detail: `urls ${budget.used_urls || 0}/${budget.max_urls}, llm ${budget.used_llm_calls || 0}/${budget.max_llm_calls}`
    },
    {
      id: 'ambiguity_unresolved',
      met: unresolved.length > 0,
      halt: true,
      requires_human: true,
      detail: unresolved
    },
    {
      id: 'analogy_only',
      met: innerEvidence && !ring3Mapped,
      halt: true,
      detail: '只有机制/方法证据，没有可验证的工程映射；只能输出类比'
    }
  ];
}

/**
 * The final report keeps four judgements apart: concept borrowability, mechanism
 * evidence, engineering mapping and analogy. Without Ring 4 the whole plan can
 * only be evidence_insufficient.
 */
export function assessJudgements(plan) {
  const ring0 = (plan.canonical_terms || []).length > 0;
  const ring1 = ringEntries(plan, 1).length > 0;
  const ring2 = ringEntries(plan, 2).length > 0;
  const ring3 = ringEntries(plan, 3).some((entry) => entry.evidence_scope === 'engineering_mapping');
  const ring4 = ringEntries(plan, 4).length > 0;
  return {
    schema_version: 'p3.judgement.v1',
    evidence_status: ring4 ? 'reviewed_scope' : 'evidence_insufficient',
    concept: ring0
      ? { status: 'supported', claim: '概念可作为框架语言使用，须同时给出消歧依据' }
      : { status: 'evidence_insufficient', claim: '缩写或术语尚未消歧，不得直接展开' },
    mechanism: ring4 && ring1 && ring2
      ? { status: 'supported', claim: '文献层面对机制、测量与限制有可复核证据' }
      : { status: ring4 ? 'partial' : 'evidence_insufficient', claim: ring1 ? '机制仅有初步文献，缺方法或反证完整性' : '机制证据不足' },
    engineering_mapping: ring3 && ring4
      ? { status: 'partial', claim: '仅代理指标可映射，必须标注代理性质与误差' }
      : { status: 'unsupported', claim: '尚无可验证的工程映射' },
    analogy: {
      status: ring1 || ring2 ? 'analogy_only' : 'unsupported',
      claim: '只能作为类比使用，不得写成已证明的等同关系'
    },
    synchrony_claim: describeSynchronyClaim(plan)
  };
}

export function describeSynchronyClaim() {
  return {
    allowed: 'analogy',
    forbidden_claim: '两个主体的精神状态已经同步',
    supported_claim: '特定任务下相关脑活动或网络指标存在统计关联',
    required_evidence: 'mental_state_synchrony 级证据；当前 source registry 没有任何来源提供该证据类别',
    status: 'analogy_only'
  };
}

export function nextRing(plan) {
  const stop = (plan.stop_conditions || []).find((condition) => condition.met && condition.halt);
  if (stop) return { ring: null, reason: stop.id };
  const ring = (plan.rings || []).find((item) => item.status === 'open' || item.status === 'in_progress');
  return ring ? { ring: ring.ring, reason: null } : { ring: null, reason: 'all_rings_complete' };
}

export function serializePlan(plan) { return JSON.stringify(plan); }

export function parsePlan(text) {
  const value = JSON.parse(String(text));
  if (!value || value.schema_version !== PLAN_SCHEMA) throw new Error('not a p3 query plan');
  return value;
}
