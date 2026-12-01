import { PROMPT_VERSION, buildBlindInput, buildBlindPrompt } from './prompt.js';

export { PROMPT_VERSION, buildBlindInput, buildBlindPrompt };

export function rubricVersion(rubricText) { return PROMPT_VERSION(rubricText); }
