import path from 'node:path';
import { readJson, readText, sha256, hashObject, ROOT } from './util.js';
import { PROMPT_VERSION } from './scoring/prompt.js';

/** 评分预算档位（哥 2026-12-01 拍板）：100/300/500/1000，500 及以上需额外评估与复核程序。 */
export const BUDGET_TIERS = [100, 300, 500, 1000];
export const REVIEW_REQUIRED_TIERS = [500, 1000];

export function resolveBudgetTier(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 100;
  return BUDGET_TIERS.includes(parsed) ? parsed : 100;
}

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
  const budgetTier = resolveBudgetTier(process.env.QX_BUDGET_LIMIT);
  return {
    root,
    configDir,
    profile,
    rules,
    sources,
    methodology,
    rubric,
    configHash,
    budgetLimit: budgetTier,
    reviewRequired: REVIEW_REQUIRED_TIERS.includes(budgetTier),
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
    budget_limit: options.budgetLimit ?? resolveBudgetTier(process.env.QX_BUDGET_LIMIT),
    limits: { max_urls: 20, concurrency: 3, per_url_timeout_ms: 20_000, batch_deadline_ms: 120_000, max_redirects: 3, max_bytes: 2_000_000 },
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
