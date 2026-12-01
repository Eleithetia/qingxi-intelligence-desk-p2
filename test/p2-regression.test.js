import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../src/util.js';
import { llmConfig } from '../src/scoring/score.js';
import { ArxivAdapter, BiorxivAdapter, GithubAdapter, RssAdapter } from '../src/sources/adapters.js';
import { runOnce, collectWithDeadline } from '../src/index.js';
import { assertSafeUrlResolved } from '../src/security/url.js';
import { fetchPublic } from '../src/sources/fetch.js';
import { readCurrentSnapshot } from '../src/snapshot.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function tempProject() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qx-p2-'));
  await fs.cp(path.join(projectRoot, 'config'), path.join(root, 'config'), { recursive: true });
  return root;
}

function response(body, contentType = 'application/xml', status = 200) {
  return new Response(body, { status, headers: { 'content-type': contentType } });
}

test('LLM config exposes missing, misconfigured, and available states', () => {
  assert.equal(llmConfig({}).state, 'missing');
  assert.equal(llmConfig({ QX_LLM_API_KEY: 'probe', QX_LLM_ENDPOINT: 'not-a-url' }).state, 'misconfigured');
  assert.equal(llmConfig({ QX_LLM_API_KEY: 'probe', QX_LLM_ENDPOINT: 'https://api.deepseek.com/chat/completions' }).state, 'available');
});

test('DNS rebinding to a private address is blocked before transport', async () => {
  await assert.rejects(
    assertSafeUrlResolved('https://public.example/feed', { lookup: async () => [{ address: '127.0.0.1', family: 4 }] }),
    (error) => error.code === 'BLOCKED_URL'
  );
  await assert.doesNotReject(assertSafeUrlResolved('https://public.example/feed', { lookup: async () => [{ address: '2001:4860:4860::8888', family: 6 }] }));
});

test('external batch abort waits for adapters and cancels transport', async () => {
  const originalFetch = globalThis.fetch;
  let transportAborted = false;
  globalThis.fetch = async (_url, { signal } = {}) => new Promise((resolve, reject) => {
    const onAbort = () => {
      transportAborted = true;
      reject(Object.assign(new Error('transport aborted'), { name: 'AbortError' }));
    };
    if (signal?.aborted) onAbort();
    else signal?.addEventListener('abort', onAbort, { once: true });
  });
  const controller = new AbortController();
  const batch = collectWithDeadline([
    { id: 'official-test', type: 'official', feeds: ['https://example.org/feed.xml'], publisher: 'Test', source_rating: 'B' }
  ], { limits: { max_urls: 2, concurrency: 1, resolveDns: false, per_url_timeout_ms: 1000, batch_deadline_ms: 500 } }, { signal: controller.signal });
  setTimeout(() => controller.abort(), 10);
  try {
    await assert.rejects(batch, { code: 'CANCELLED' });
    assert.equal(transportAborted, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('HTML extraction preserves footnotes and code text while dropping scripts', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => response('<html><head><title>Article</title><script>secret()</script></head><body><p>正文。</p><pre>const answer = 42;</pre><p class="footnote">[1] footnote evidence</p></body></html>', 'text/html');
  try {
    const item = await fetchPublic('https://example.org/article', { source_type: 'official', source_id: 'official-rss', resolveDns: false });
    assert.equal(item.fetch_status, 'ok');
    assert.match(item.text_body, /正文/);
    assert.match(item.text_body, /const answer = 42;/);
    assert.match(item.text_body, /footnote evidence/);
    assert.doesNotMatch(item.text_body, /secret\(\)/);
    assert.match(item.raw_body, /<pre>/);
    assert.notEqual(item.content_hash, item.text_hash);
  } finally { globalThis.fetch = originalFetch; }
});

test('all four adapters replay raw responses and rebuild entry provenance', async () => {
  const originalFetch = globalThis.fetch;
  const atom = '<feed><entry><id>http://arxiv.org/abs/2501.12345v2</id><title>AI term</title><summary>abstract</summary><published>2026-11-27</published></entry></feed>';
  const bio = JSON.stringify({ collection: [{ doi: '10.1101/2026.01.01.123456', title: 'Bio title', abstract: 'Bio abstract', date: '2026-11-27' }] });
  const github = JSON.stringify([{ name: 'Release', tag_name: 'v1.2.0', target_commitish: 'a'.repeat(40), body: 'release body', html_url: 'https://github.com/acme/repo/releases/tag/v1.2.0', published_at: '2026-11-27T00:00:00Z' }]);
  const rss = '<rss><channel><item><title>News</title><link>https://example.org/news/1</link><description>News body</description><pubDate>Thu, 27 Nov 2026 00:00:00 GMT</pubDate></item></channel></rss>';
  globalThis.fetch = async (url) => {
    const value = String(url);
    if (value.includes('arxiv')) return response(atom);
    if (value.includes('biorxiv')) return response(bio, 'application/json');
    if (value.includes('github')) return response(github, 'application/json');
    return response(rss);
  };
  try {
    const [arxiv] = await new ArxivAdapter({ id: 'arxiv', endpoint: 'https://export.arxiv.org/api/query', categories: ['cs.AI'], source_rating: 'C' }).collect({ fetchOptions: { resolveDns: false } });
    const [biorxiv] = await new BiorxivAdapter({ id: 'biorxiv', endpoint: 'https://api.biorxiv.org/details/biorxiv/', source_rating: 'C' }).collect({ fetchOptions: { asOf: '2026-11-28T00:00:00Z', resolveDns: false } });
    const [githubItem] = await new GithubAdapter({ id: 'github', endpoint: 'https://api.github.com', repositories: ['acme/repo'], source_rating: 'S' }).collect({ fetchOptions: { resolveDns: false } });
    const [rssItem] = await new RssAdapter({ id: 'official-rss', feeds: ['https://example.org/feed.xml'], source_rating: 'S' }).collect({ fetchOptions: { resolveDns: false } });
    assert.equal(arxiv.source_provenance.identifier, 'arXiv:2501.12345');
    assert.equal(arxiv.source_provenance.version, 'v2');
    assert.equal(arxiv.source_provenance.raw_ref, null);
    assert.equal(arxiv.source_provenance.content_hash, sha256(atom));
    assert.equal(biorxiv.source_provenance.identifier, 'doi:10.1101/2026.01.01.123456');
    assert.equal(biorxiv.source_provenance.publisher, 'bioRxiv');
    assert.equal(githubItem.source_provenance.identifier, 'acme/repo');
    assert.equal(githubItem.source_provenance.version, 'v1.2.0');
    assert.equal(githubItem.metadata.commit, 'a'.repeat(40));
    assert.equal(rssItem.source_provenance.publisher, 'example.org');
    for (const item of [arxiv, biorxiv, githubItem, rssItem]) {
      assert.equal(item.fetch_status, 'ok');
      assert.ok(item.raw_body.length > 0);
      assert.equal(item.content_hash, item.source_provenance.content_hash);
    }
  } finally { globalThis.fetch = originalFetch; }
});

test('RSS adapter isolates one failed feed and preserves failure diagnostics', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => String(url).includes('bad') ? response('denied', 'text/plain', 503) : response('<rss><channel><item><title>Good</title><link>https://example.org/good</link><description>body</description></item></channel></rss>');
  try {
    const items = await new RssAdapter({ id: 'official-rss', feeds: ['https://bad.example/feed', 'https://good.example/feed'], source_rating: 'S' }).collect({ fetchOptions: { resolveDns: false } });
    assert.equal(items.length, 2);
    const failed = items.find((item) => item.fetch_status === 'failed');
    const good = items.find((item) => item.fetch_status === 'ok');
    assert.equal(failed.skip_reason, 'HTTP_ERROR');
    assert.equal(failed.http_status, 503);
    assert.ok(failed.response_headers);
    assert.deepEqual(failed.redirect_chain, ['https://bad.example/feed']);
    assert.equal(good.page_title, 'Good');
  } finally { globalThis.fetch = originalFetch; }
});

test('fixture runs are run-scoped, failed signals never publish, G6 checks attach, and old reviews cannot authorize a new run', async () => {
  const root = await tempProject();
  const fixture = path.join(root, 'fixture.json');
  const signals = [
    { signal_id: 'fixture-causal', source_url: 'https://arxiv.org/abs/2501.12345v1', final_url: 'https://arxiv.org/abs/2501.12345v1', source_type: 'paper', source_id: 'arxiv', identifier: 'arXiv:2501.12345', version: 'v1', page_title: 'Counterfactual intervention study', summary: 'A causal mechanism and counterfactual analysis on mobile AI.', body: 'A causal mechanism and counterfactual analysis on mobile AI.', published_at: '2026-11-27T08:00:00Z' },
    { signal_id: 'fixture-failed', source_url: 'https://example.org/fail', final_url: 'https://example.org/fail', source_type: 'official', source_id: 'official-rss', fetch_status: 'failed', skip_reason: 'HTTP_ERROR', body: '' }
  ];
  await fs.writeFile(fixture, JSON.stringify({ signals }));
  const savedEnv = { key: process.env.QX_LLM_API_KEY, endpoint: process.env.QX_LLM_ENDPOINT, model: process.env.QX_LLM_MODEL };
  delete process.env.QX_LLM_API_KEY; delete process.env.QX_LLM_ENDPOINT; delete process.env.QX_LLM_MODEL;
  try {
    const first = await runOnce({ root, fixture: 'fixture.json', approve: ['all'] });
    assert.equal(first.counts.signals, 2);
    assert.equal(first.counts.fetch_failed, 1);
    assert.equal(first.counts.checks_triggered, 2);
    const candidateFiles = (await fs.readdir(path.join(root, 'data', 'candidates'))).filter((name) => name.includes(first.run_id) && name.endsWith('.json'));
    const causalCandidate = JSON.parse(await fs.readFile(path.join(root, 'data', 'candidates', candidateFiles.find((name) => name.includes('fixture-causal'))), 'utf8'));
    assert.equal(causalCandidate.source_provenance.identifier, 'arXiv:2501.12345');
    assert.equal(causalCandidate.source_provenance.version, 'v1');
    assert.equal(causalCandidate.skip_reason, 'LLM_KEY_MISSING');
    assert.equal(causalCandidate.score_skip_reason, 'LLM_KEY_MISSING');
    assert.equal(first.publication.status, 'NO_PUBLISHED_SNAPSHOT');
    const firstSnapshot = await readCurrentSnapshot(root);
    assert.equal(firstSnapshot, null);
    const candidateChecks = JSON.parse(await fs.readFile(path.join(root, 'data', 'candidates', candidateFiles.find((name) => name.includes('fixture-causal'))), 'utf8')).checks;
    assert.deepEqual(candidateChecks.map((check) => check.check_id), ['concept_history', 'counterfactual']);

    const second = await runOnce({ root, fixture: 'fixture.json', approve: [] });
    assert.notEqual(first.run_id, second.run_id);
    assert.equal(second.publication.status, 'NO_PUBLISHED_SNAPSHOT');
    const stillEmpty = await readCurrentSnapshot(root);
    assert.equal(stillEmpty, null);

    const third = await runOnce({ root, fixture: 'fixture.json', approve: ['all'] });
    assert.notEqual(first.run_id, third.run_id);
    assert.equal(third.publication.status, 'NO_PUBLISHED_SNAPSHOT');
    const latest = await readCurrentSnapshot(root);
    assert.equal(latest, null);
  } finally {
    if (savedEnv.key === undefined) delete process.env.QX_LLM_API_KEY; else process.env.QX_LLM_API_KEY = savedEnv.key;
    if (savedEnv.endpoint === undefined) delete process.env.QX_LLM_ENDPOINT; else process.env.QX_LLM_ENDPOINT = savedEnv.endpoint;
    if (savedEnv.model === undefined) delete process.env.QX_LLM_MODEL; else process.env.QX_LLM_MODEL = savedEnv.model;
  }
});
