import { sha256 } from '../util.js';

export const PROMPT_VERSION = (rubricText) => sha256(`blind-template-v2\n${rubricText}`).slice(0, 10);

/** Deliberately constructs a new object: source metadata and old scores cannot leak into scoring. */
export function buildBlindInput(candidate) {
  return {
    published_at: candidate.published_at || null,
    title: String(candidate.page_title || candidate.title || '').trim(),
    summary: String(candidate.summary || candidate.body || '').trim()
  };
}

export function buildBlindPrompt(candidate, rubricText) {
  const input = buildBlindInput(candidate);
  return [
    'You are a strict five-axis research signal scorer.',
    'Return JSON only, exactly {"score": N}; N is an integer from 0 to 100.',
    'Do not return reasons, labels, tags, markdown, or any other key.',
    'The rubric is authoritative:', rubricText.trim(),
    'Blind material (the only candidate material you may use):', JSON.stringify(input)
  ].join('\n');
}
