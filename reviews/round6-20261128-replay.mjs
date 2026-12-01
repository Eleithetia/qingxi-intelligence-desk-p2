import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runOnce } from '../src/index.js';
import { readCurrentSnapshot } from '../src/snapshot.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-round6-'));
await fs.cp(path.join(projectRoot, 'config'), path.join(root, 'config'), { recursive: true });
const fixture = path.join(root, 'round6-known-causal.json');
await fs.writeFile(fixture, JSON.stringify({ signals: [
  {
    signal_id: 'round6-causal-paper', source_url: 'https://arxiv.org/abs/2501.12345', final_url: 'https://arxiv.org/abs/2501.12345',
    source_type: 'paper', source_ref: 'https://arxiv.org/abs/2501.12345', source_id: 'arxiv', publisher: 'Example Lab',
    identifier: 'arXiv:2501.12345', version: 'v1', published_at: '2026-11-28T08:00:00Z',
    page_title: 'Artificial intelligence mechanism study', summary: 'A causal intervention tests a counterfactual mechanism.', body: 'A causal intervention tests a counterfactual mechanism.'
  },
  {
    signal_id: 'round6-causal-code', source_url: 'https://github.com/example/router/releases/tag/v1.0.0', final_url: 'https://github.com/example/router/releases/tag/v1.0.0',
    source_type: 'code', source_ref: 'https://github.com/example/router/commit/abc123', source_id: 'github', publisher: 'Example',
    identifier: 'example/router', version: 'v1.0.0', published_at: '2026-11-28T09:00:00Z',
    page_title: 'Machine learning mechanism release', summary: 'The counterfactual experiment documents an intervention.', body: 'The counterfactual experiment documents an intervention.'
  }
] }, null, 2));

async function filesUnder(dir) {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await filesUnder(full));
    else out.push(full);
  }
  return out;
}

const runs = [];
for (let i = 0; i < 2; i += 1) {
  runs.push(await runOnce({ root, fixture, approve: ['all'] }));
}
const files = await filesUnder(path.join(root, 'data'));
const byDir = (name) => files.filter((file) => file.includes(`${path.sep}${name}${path.sep}`));
const candidateFiles = byDir('candidates').filter((file) => !file.endsWith('.manifest.json'));
const candidates = await Promise.all(candidateFiles.map(async (file) => JSON.parse(await fs.readFile(file, 'utf8'))));
const manifests = byDir('candidates').filter((file) => file.endsWith('.manifest.json'));
const readManifests = await Promise.all(manifests.map(async (file) => JSON.parse(await fs.readFile(file, 'utf8'))));
const current = await readCurrentSnapshot(root);
const evidence = {
  root,
  fixture,
  runs,
  current_snapshot: current ? { run_id: current.run_id, item_count: current.items.length } : null,
  known_causal: candidates.map((candidate) => ({
    run_id: candidate.run_id,
    candidate_id: candidate.candidate_id,
    skip_reason: candidate.skip_reason || null,
    score_skip_reason: candidate.score_skip_reason || null,
    checks: (candidate.checks || []).map((check) => check.check_id)
  })),
  files: {
    raw_json: byDir('raw').length,
    candidate_json: byDir('candidates').length,
    candidate_manifests: manifests.length,
    evidence_json: byDir('evidence').length,
    review_json: byDir('reviews').length,
    publication_json: byDir('publications').length
  },
  manifests: readManifests.map((manifest) => ({
    run_id: manifest.run_id,
    status: manifest.status,
    status_history: manifest.status_history || [],
    counts: manifest.counts || null
  }))
};
await fs.writeFile('/tmp/qx-round6-validation.json', JSON.stringify(evidence, null, 2));
console.log(JSON.stringify(evidence, null, 2));
