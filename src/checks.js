export const CHECKS_VERSION = 'p2-checks-v1';

const CHECK_DEFINITIONS = [
  {
    id: 'concept_history',
    label: '概念史核读',
    pattern: /概念史|术语|定义|哲学|社会科学|社科|政策|话语|artificial intelligence|machine learning|deep learning|large language model|\bai\b|\bllm\b|人工智能|机器学习|深度学习|大模型/i,
    reason: '命中术语、政策话语或 AI/社科主题；核对同一词在不同时期是否换义。',
    prompt: '请核对 term、definition_at_time、period、source_context，并回答：同一词是否换了意义？'
  },
  {
    id: 'counterfactual',
    label: '反事实核读',
    pattern: /反事实|因果|机制|干预|实验|对照|causal|counterfactual|mechanism|intervention|randomized|difference-in-differences/i,
    reason: '命中因果、机制、干预或实验研究表达；要求检查其他机制是否也能解释结果。',
    prompt: '请核对研究设计、替代机制与反事实：有无别的机制可解释观察结果？'
  },
  {
    id: 'setting_audit',
    label: '设定审计',
    pattern: /设定审计|历史推演|创作素材|架空|世界观|历史模拟|worldbuilding|fiction|alternate history|historical simulation/i,
    reason: '命中历史推演、创作素材或设定表达；核对时间、资源与制度逻辑。',
    prompt: '请核对时间、资源、制度与技术可得性，标出设定中不自洽的跳步。'
  }
];

export function detectChecks(candidate = {}) {
  const titleSummaryCorpus = [candidate.page_title, candidate.title, candidate.summary].filter(Boolean).join('\n');
  const fullCorpus = [candidate.page_title, candidate.title, candidate.summary, candidate.body, candidate.metadata?.topic, candidate.metadata?.categories].filter(Boolean).join('\n');
  return CHECK_DEFINITIONS.filter((definition) => definition.pattern.test(definition.id === 'concept_history' ? titleSummaryCorpus : fullCorpus)).map((definition) => ({
    check_id: definition.id,
    label: definition.label,
    triggered: true,
    trigger_reason: definition.reason,
    template_version: CHECKS_VERSION,
    prompt_template: definition.prompt,
    status: 'pending_human_review',
    result: null
  }));
}

export function attachChecks(candidate) {
  const checks = detectChecks(candidate);
  const verification = { ...(candidate.verification || { status: 'unverified' }), checks };
  return { ...candidate, checks, verification };
}

export function checkSummary(checks = []) {
  return { version: CHECKS_VERSION, triggered: checks.length, ids: checks.map((check) => check.check_id) };
}
