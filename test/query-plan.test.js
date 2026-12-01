import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createQueryPlan,
  confirmAmbiguity,
  addRingEvidence,
  summarizeQuota,
  evaluateStopConditions,
  assessJudgements,
  describeSynchronyClaim,
  serializePlan,
  parsePlan,
  PLAN_SCHEMA
} from '../src/query/plan.js';
import { SOURCE_REGISTRY, independenceKey, approveSource } from '../src/query/source-roles.js';

// Test-only fixture: abbreviations are injected by the caller, not hardcoded
// into the production query planner.
const EXAMPLE_HINTS = {
  DMN: [{ expansion: 'Default Mode Network', domain: 'cognitive neuroscience', auto_confirmable: true }],
  AMN: [{ expansion: 'Autobiographical Memory Network', domain: 'memory research', auto_confirmable: false }]
};

test('ring 0 keeps DMN as a candidate and never auto-expands AMN', () => {
  const plan = createQueryPlan('DMN 与 AMN 的神经同步', { abbreviations: ['DMN', 'AMN'], hints: EXAMPLE_HINTS });
  const dmn = plan.ambiguity_candidates.filter((candidate) => candidate.surface_form === 'DMN');
  const amn = plan.ambiguity_candidates.filter((candidate) => candidate.surface_form === 'AMN');
  assert.equal(dmn.length, 1);
  assert.equal(dmn[0].expansion, 'Default Mode Network');
  assert.equal(dmn[0].status, 'proposed');
  assert.ok(amn.length >= 1);
  assert.ok(amn.every((candidate) => candidate.status !== 'confirmed'));
  assert.equal(plan.canonical_terms.length, 0);
});

test('DMN confirms with evidence while AMN needs human confirmation', () => {
  const plan = createQueryPlan('DMN 与 AMN', { abbreviations: ['DMN', 'AMN'], hints: EXAMPLE_HINTS });
  const withDmn = confirmAmbiguity(plan, 'DMN:default-mode-network', { evidenceRefs: ['pubmed:123'] });
  assert.equal(withDmn.canonical_terms.length, 1);
  assert.equal(withDmn.canonical_terms[0].term, 'Default Mode Network');
  const amnAttempt = confirmAmbiguity(withDmn, 'AMN:autobiographical-memory-network', { evidenceRefs: ['pubmed:9'] });
  assert.equal(amnAttempt.canonical_terms.filter((term) => term.surface_form === 'AMN').length, 0);
  assert.ok(evaluateStopConditions(amnAttempt).some((condition) => condition.id === 'ambiguity_unresolved' && condition.met));
  const amnHuman = confirmAmbiguity(withDmn, 'AMN:autobiographical-memory-network', { evidenceRefs: ['pubmed:9'], humanConfirmed: true });
  assert.equal(amnHuman.canonical_terms.filter((term) => term.surface_form === 'AMN').length, 1);
});

test('conflicting confirmed expansions stay ambiguous', () => {
  const plan = createQueryPlan('AMN', { abbreviations: ['AMN'], hints: EXAMPLE_HINTS });
  const expanded = {
    ...plan,
    ambiguity_candidates: [
      ...plan.ambiguity_candidates,
      { concept_id: 'AMN:alternative-network', surface_form: 'AMN', kind: 'abbreviation', expansion: 'Alternative Network', domain: 'unknown', time_range: null, status: 'proposed', auto_confirmable: true, evidence_refs: [] }
    ]
  };
  const first = confirmAmbiguity(expanded, 'AMN:alternative-network', { evidenceRefs: ['doi:1'], humanConfirmed: true });
  const second = confirmAmbiguity(first, 'AMN:autobiographical-memory-network', { evidenceRefs: ['doi:2'], humanConfirmed: true });
  assert.equal(second.canonical_terms.filter((term) => term.surface_form === 'AMN').length, 0);
  assert.ok(evaluateStopConditions(second).some((condition) => condition.id === 'ambiguity_unresolved' && condition.met));
});

test('quota counts independent sources only once per publisher or dataset', () => {
  const plan = createQueryPlan('DMN', { abbreviations: ['DMN'], hints: EXAMPLE_HINTS });
  const withSources = addRingEvidence(plan, 1, [
    { term: 'default mode network', source_role: 'primary_research', publisher: 'Elsevier', url: 'https://a.example/1' },
    { term: 'default mode network', source_role: 'primary_research', publisher: 'Elsevier', url: 'https://a.example/2' },
    { term: 'self-referential processing', source_role: 'review', publisher: 'Springer', url: 'https://b.example/1' }
  ]);
  const quota = summarizeQuota(withSources);
  assert.equal(quota.byRole.primary_or_review.independent, 2);
  assert.equal(quota.byRole.definition.independent, 0);
  assert.ok(quota.missing.includes('definition'));
  assert.equal(quota.satisfied, false);
});

test('missing ring 4 keeps the plan at evidence_insufficient', () => {
  const plan = createQueryPlan('DMN', { abbreviations: ['DMN'], hints: EXAMPLE_HINTS });
  const confirmed = confirmAmbiguity(plan, 'DMN:default-mode-network', { evidenceRefs: ['pubmed:1'] });
  const ring1 = addRingEvidence(confirmed, 1, [{ term: 'mentalizing', source_role: 'primary_research', publisher: 'Elsevier', url: 'https://a.example/1' }]);
  const ring2 = addRingEvidence(ring1, 2, [{ term: 'resting-state connectivity', source_role: 'method_data', publisher: 'OpenNeuro', dataset_id: 'ds000001' }]);
  const judgements = assessJudgements(ring2);
  assert.equal(judgements.evidence_status, 'evidence_insufficient');
  assert.notEqual(judgements.mechanism.status, 'supported');
  const withRing4 = addRingEvidence(ring2, 4, [{ term: 'negative replication', source_role: 'counterevidence', publisher: 'multi-index', url: 'https://c.example/1' }]);
  assert.equal(assessJudgements(withRing4).evidence_status, 'reviewed_scope');
});

test('stop conditions cover entity saturation, quota, budget, ambiguity and analogy', () => {
  const plan = createQueryPlan('DMN', { abbreviations: ['DMN'], budget: { max_urls: 1, used_urls: 1 } });
  const conditions = evaluateStopConditions(plan);
  const ids = conditions.map((condition) => condition.id);
  for (const id of ['no_new_entities', 'quota_satisfied', 'budget_exhausted', 'ambiguity_unresolved', 'analogy_only']) {
    assert.ok(ids.includes(id), id);
  }
  assert.equal(conditions.find((condition) => condition.id === 'budget_exhausted').met, true);
  const ring1 = addRingEvidence(plan, 1, [{ term: 'mentalizing', source_role: 'primary_research', publisher: 'Elsevier', url: 'https://a.example/1' }]);
  assert.equal(evaluateStopConditions(ring1).find((condition) => condition.id === 'analogy_only').met, true);
});

test('synchrony claims stay at analogy level', () => {
  const claim = describeSynchronyClaim();
  assert.equal(claim.allowed, 'analogy');
  assert.equal(claim.status, 'analogy_only');
  assert.match(claim.required_evidence, /mental_state_synchrony/);
});

test('registry candidates are proposed until verification evidence exists', () => {
  assert.ok(SOURCE_REGISTRY.length >= 10);
  assert.ok(SOURCE_REGISTRY.every((entry) => entry.status === 'proposed'));
  const ids = SOURCE_REGISTRY.map((entry) => entry.source_id);
  for (const id of ['pubmed', 'europe-pmc', 'crossref', 'openalex', 'nih-nimh-brain', 'hcp', 'allen-brain-atlas', 'openneuro', 'neurovault', 'zenodo', 'counterevidence-search']) {
    assert.ok(ids.includes(id), id);
  }
  assert.throws(() => approveSource(SOURCE_REGISTRY, 'pubmed', { verifiedBy: 'lead' }), (error) => error.code === 'SOURCE_VERIFICATION_REQUIRED');
  const approved = approveSource(SOURCE_REGISTRY, 'pubmed', { verifiedBy: 'lead', verifiedAt: '2026-11-28T00:00:00Z', evidenceRefs: ['review:1'] });
  assert.equal(approved.find((entry) => entry.source_id === 'pubmed').status, 'approved');
});

test('independence key collapses publisher and dataset duplicates', () => {
  assert.equal(
    independenceKey({ publisher: 'Elsevier', url: 'https://a.example/1' }),
    independenceKey({ publisher: 'Elsevier', url: 'https://a.example/2' })
  );
  assert.equal(independenceKey({ dataset_id: 'ds000001' }), independenceKey({ dataset_id: 'DS000001' }));
  assert.notEqual(independenceKey({ publisher: 'Elsevier' }), independenceKey({ publisher: 'Springer' }));
});

test('plan round-trips through serialization', () => {
  const plan = createQueryPlan('DMN', { abbreviations: ['DMN'], hints: EXAMPLE_HINTS });
  const restored = parsePlan(serializePlan(plan));
  assert.equal(restored.schema_version, PLAN_SCHEMA);
  assert.deepEqual(restored.ambiguity_candidates, plan.ambiguity_candidates);
  assert.throws(() => parsePlan('{}'), (error) => /not a p3 query plan/.test(error.message));
});
