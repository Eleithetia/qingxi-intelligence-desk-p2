import { buildBlindInput, buildBlindPrompt, PROMPT_VERSION } from './prompt.js';
import { reserveBudget, settleBudget } from './budget.js';
import { assertSafeUrl, resolveSafeUrl } from '../security/url.js';
import { fetchPinned } from '../sources/fetch.js';
import { assertEntryHash } from '../hashing.js';

export function parseScoreResponse(raw) {
  if (typeof raw !== 'string') throw new Error('score response must be text');
  let text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = text.indexOf('{'); const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('score response does not contain a JSON object');
  text = text.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1');
  let value;
  try { value = JSON.parse(text); } catch (error) { throw new Error(`invalid score JSON: ${error.message}`); }
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 1 || !Object.hasOwn(value, 'score')) throw new Error('score JSON must contain only score');
  if (!Number.isInteger(value.score) || value.score < 0 || value.score > 100) throw new Error('score must be integer 0..100');
  return value.score;
}

export function llmConfig(env = process.env) {
  const key = env.QX_LLM_API_KEY || env.DEEPSEEK_API_KEY || '';
  const endpoint = env.QX_LLM_ENDPOINT || 'https://api.deepseek.com/chat/completions';
  const model = env.QX_LLM_MODEL || 'deepseek-flash';
  if (!key) return { state: 'missing', key: '', endpoint, model };
  try { assertSafeUrl(endpoint); } catch { return { state: 'misconfigured', key, endpoint, model, reason: 'invalid HTTP(S) endpoint' }; }
  return { state: 'available', key, endpoint, model };
}

export function createLlmClient(env = process.env) {
  const config = llmConfig(env);
  return {
    state: config.state,
    config: { endpoint: config.endpoint, model: config.model },
    async score(input, prompt) {
      if (config.state !== 'available') {
        const error = new Error(config.state === 'missing' ? 'LLM API key is missing' : (config.reason || 'LLM is misconfigured'));
        error.code = config.state === 'missing' ? 'LLM_KEY_MISSING' : 'LLM_MISCONFIGURED';
        throw error;
      }
      let response;
      let timedOut = false;
      const timeoutMs = Number(env.QX_LLM_TIMEOUT_MS || 90_000);
      const controller = new AbortController();
      const timer = setTimeout(() => { timedOut = true; controller.abort(); }, Math.max(0, timeoutMs));
      try {
        const resolved = await resolveSafeUrl(config.endpoint, { signal: controller.signal, timeoutMs });
        response = await fetchPinned(resolved.url.href, {
          address: resolved.addresses[0],
          signal: controller.signal,
          method: 'POST',
          headers: { authorization: `Bearer ${config.key}`, 'content-type': 'application/json' },
          body: JSON.stringify({ model: config.model, temperature: 0, messages: [{ role: 'system', content: prompt }, { role: 'user', content: JSON.stringify(input) }] })
        });
      } catch (error) {
        const code = (timedOut || error.code === 'FETCH_TIMEOUT' || error.name === 'TimeoutError' || error.name === 'AbortError') ? 'LLM_TIMEOUT' : 'LLM_TRANSPORT_FAILED';
        try { error.code = code; } catch { Object.defineProperty(error, 'code', { value: code, writable: true, configurable: true }); }
        throw error;
      } finally { clearTimeout(timer); }
      if (!response.ok) { const error = new Error(`LLM HTTP ${response.status}`); error.code = 'LLM_TRANSPORT_FAILED'; throw error; }
      const payload = await response.json();
      const content = payload?.choices?.[0]?.message?.content ?? payload?.output?.text ?? '';
      return parseScoreResponse(String(content));
    }
  };
}

/** Score twice with a reservation for both calls; one failed sample invalidates the candidate this round. */
export async function scoreCandidate(candidate, { root, rubricText, client, budgetLimit = 100, promptVersion = PROMPT_VERSION(rubricText), promptTemplateVersion = PROMPT_VERSION(rubricText) } = {}) {
  if (!root) throw new Error('scoreCandidate requires root for budget ledger');
  const scorer = client || createLlmClient();
  const entryHash = assertEntryHash(candidate);
  const base = {
    candidate_id: candidate.candidate_id || candidate.signal_id,
    entry_hash: entryHash,
    candidate_hash: entryHash,
    prompt_version: promptVersion,
    prompt_template_version: promptTemplateVersion,
    score_kind: 'blind_rubric',
    llm_state: scorer.state || 'available',
    score_failed: false,
    score_skipped: false,
    score_skip_reason: null,
    unscored: false,
    unscored_reason: null,
    blind_input: buildBlindInput(candidate),
    fact_confidence: candidate.fact_confidence || { level: 'unknown', confidence_basis: [], verification_level: 'unverified', independence_group: candidate.independence_group || null, evidence_refs: [] },
    news_importance: candidate.news_importance || { level: 'unknown', score: null, basis: [] },
    interest_score: candidate.interest_score ?? null
  };
  if (scorer.state === 'missing') return { ...base, score_skipped: true, score_skip_reason: 'LLM_KEY_MISSING', skip_reason: 'LLM_KEY_MISSING', unscored: true, unscored_reason: 'LLM_KEY_MISSING' };
  if (scorer.state === 'misconfigured') return { ...base, score_skipped: true, score_skip_reason: 'LLM_MISCONFIGURED', skip_reason: 'LLM_MISCONFIGURED', unscored: true, unscored_reason: 'LLM_MISCONFIGURED' };
  const reservation = await reserveBudget(root, 2, { limit: budgetLimit });
  if (!reservation.ok) return { ...base, llm_state: 'available', score_skipped: true, score_skip_reason: 'BUDGET_EXHAUSTED', skip_reason: 'BUDGET_EXHAUSTED', unscored: true, unscored_reason: 'BUDGET_EXHAUSTED' };
  const prompt = buildBlindPrompt(candidate, rubricText);
  const scores = [];
  try {
    for (let index = 0; index < 2; index += 1) scores.push(await scorer.score(base.blind_input, prompt));
    await settleBudget(root, reservation.token, 'completed', { limit: budgetLimit });
  } catch (error) {
    await settleBudget(root, reservation.token, error.code || 'failed', { limit: budgetLimit });
    return { ...base, llm_state: ['LLM_TRANSPORT_FAILED', 'LLM_TIMEOUT'].includes(error.code) ? 'misconfigured' : base.llm_state, score_failed: true, score_skip_reason: null, skip_reason: 'score_failed', unscored: true, unscored_reason: 'score_failed', score_error: error.message, score_error_code: error.code || 'SCORE_FAILED' };
  }
  const rawScore = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
  return { ...base, llm_state: 'available', raw_score: rawScore, sample_scores: scores, score: rawScore, is_s_tier: rawScore >= 90, skip_reason: null, score_skip_reason: null };
}
