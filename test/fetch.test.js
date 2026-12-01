import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fetchPublic, fetchPinned, createRequestBudget } from '../src/sources/fetch.js';

test('pinned transport connects to the validated address while retaining the URL authority', async () => {
  let seenHost;
  const server = http.createServer((request, response) => {
    seenHost = request.headers.host;
    response.setHeader('content-type', 'text/plain');
    response.end('pinned response');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address();
    const response = await fetchPinned(`http://public.example:${port}/pinned`, {
      address: '127.0.0.1',
      headers: { accept: 'text/plain' }
    });
    assert.equal(await response.text(), 'pinned response');
    assert.equal(seenHost, `public.example:${port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('public fetch records charset provenance and truncation without storing secrets', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(Buffer.from([0x3c,0x74,0x69,0x74,0x6c,0x65,0x3e,0xc4,0xe3,0xba,0xc3,0x3c,0x2f,0x74,0x69,0x74,0x6c,0x65,0x3e,0x20,0x66,0x6f,0x6f,0x74,0x6e,0x6f,0x74,0x65]), { status: 200, headers: { 'content-type': 'text/html; charset=gb2312' } });
    const signal = await fetchPublic('https://example.com/public', { source_type: 'official', source_id: 'example', source_rating: 'S', maxBytes: 128, resolveDns: false });
    assert.equal(signal.fetch_status, 'ok');
    assert.equal(signal.charset_used, 'gbk');
    assert.equal(signal.charset_source, 'header');
    assert.equal(signal.source_provenance.source_id, 'example');
    assert.equal(signal.source_provenance.source_rating, 'S');
    assert.match(signal.body, /你好/);

    globalThis.fetch = async () => new Response('0123456789abcdef', { status: 200, headers: { 'content-type': 'text/plain' } });
    const partial = await fetchPublic('https://example.com/large', { maxBytes: 5, resolveDns: false });
    assert.equal(partial.truncated, true);
    assert.equal(partial.skip_reason, 'CONTENT_TRUNCATED');
  } finally { globalThis.fetch = originalFetch; }
});

test('external AbortSignal cancels the underlying transport and returns CANCELLED', async () => {
  const originalFetch = globalThis.fetch;
  const controller = new AbortController();
  let transportSignal;
  try {
    globalThis.fetch = async (_url, init) => {
      transportSignal = init.signal;
      return new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
      });
    };
    const pending = fetchPublic('https://example.com/slow', { resolveDns: false, signal: controller.signal });
    for (let attempt = 0; !transportSignal && attempt < 50; attempt += 1) await new Promise((resolve) => setTimeout(resolve, 1));
    assert.ok(transportSignal);
    controller.abort();
    const item = await pending;
    assert.equal(transportSignal.aborted, true);
    assert.equal(item.fetch_status, 'failed');
    assert.equal(item.skip_reason, 'CANCELLED');
    assert.equal(item.content_hash, null);
  } finally { globalThis.fetch = originalFetch; }
});

test('BLOCKED_URL is fatal for initial and redirect destinations', async () => {
  await assert.rejects(fetchPublic('http://127.0.0.1/private', { resolveDns: false }), { code: 'BLOCKED_URL' });
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('', { status: 302, headers: { location: 'http://[::1]/private' } });
    await assert.rejects(fetchPublic('https://example.com/redirect', { resolveDns: false }), { code: 'BLOCKED_URL' });
  } finally { globalThis.fetch = originalFetch; }
});

test('request budget enforces max_urls and abort-aware concurrency waiters', async () => {
  const budget = createRequestBudget({ max_urls: 2, concurrency: 1 });
  assert.equal(budget.reserve(), true);
  assert.equal(budget.reserve(), true);
  assert.equal(budget.reserve(), false);
  const release = await budget.acquire();
  assert.equal(budget.active, 1);
  const waiterController = new AbortController();
  const waiting = budget.acquire(waiterController.signal);
  waiterController.abort();
  await assert.rejects(waiting);
  release();
  assert.equal(budget.active, 0);
});

test('cross-origin redirect strips credential headers', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  try {
    globalThis.fetch = async (url, options = {}) => {
      calls.push({ url: String(url), headers: { ...(options.headers || {}) } });
      if (calls.length === 1) return new Response(null, { status: 302, headers: { location: 'https://mirror.example/collect' } });
      return new Response('ok', { status: 200, headers: { 'content-type': 'text/plain' } });
    };
    const signal = await fetchPublic('https://api.github.com/repos/acme/repo/releases', {
      source_type: 'code', headers: { authorization: 'Bearer secret-token' }, resolveDns: false, maxBytes: 1024
    });
    assert.equal(signal.fetch_status, 'ok');
    assert.equal(calls.length, 2);
    assert.equal(calls[0].headers.authorization, 'Bearer secret-token');
    assert.equal(calls[1].headers.authorization, undefined, 'authorization must not follow a cross-origin redirect');
  } finally { globalThis.fetch = originalFetch; }
});

test('same-origin redirect keeps authorization header', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  try {
    globalThis.fetch = async (url, options = {}) => {
      calls.push({ url: String(url), headers: { ...(options.headers || {}) } });
      if (calls.length === 1) return new Response(null, { status: 302, headers: { location: 'https://api.github.com/repos/acme/repo/releases?page=2' } });
      return new Response('ok', { status: 200, headers: { 'content-type': 'text/plain' } });
    };
    const signal = await fetchPublic('https://api.github.com/repos/acme/repo/releases', {
      source_type: 'code', headers: { authorization: 'Bearer secret-token' }, resolveDns: false, maxBytes: 1024
    });
    assert.equal(signal.fetch_status, 'ok');
    assert.equal(calls.length, 2);
    assert.equal(calls[1].headers.authorization, 'Bearer secret-token');
  } finally { globalThis.fetch = originalFetch; }
});
