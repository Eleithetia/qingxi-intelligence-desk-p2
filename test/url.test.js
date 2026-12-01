import test from 'node:test';
import assert from 'node:assert/strict';
import { assertSafeUrl, assertSafeUrlResolved, resolveSafeUrl, canonicalizeUrl, canonicalKey, checkRedirectChain } from '../src/security/url.js';

test('canonicalizeUrl removes tracking params, hash, and sorts params', () => {
  assert.equal(canonicalizeUrl('HTTPS://Example.COM/a?utm_source=x&b=2&a=1#frag'), 'https://example.com/a?a=1&b=2');
  assert.equal(canonicalizeUrl('https://example.com/a?b=2&a=1&utm_campaign=x'), 'https://example.com/a?a=1&b=2');
  assert.match(canonicalKey('https://example.com/a?utm_source=x'), /^[a-f0-9]{64}$/);
});

test('SSRF gate rejects local, private, credentials, and non-http URLs', () => {
  for (const value of ['http://localhost/a', 'http://127.0.0.1/', 'http://10.0.0.1/', 'http://192.168.1.1/', 'file:///etc/passwd', 'https://user:pass@example.com']) {
    assert.throws(() => assertSafeUrl(value), { code: 'BLOCKED_URL' });
  }
  assert.doesNotThrow(() => assertSafeUrl('https://example.com/public'));
});

test('redirect chains re-check every URL and enforce hop limit', () => {
  assert.throws(() => checkRedirectChain(['https://example.com', 'http://127.0.0.1']), { code: 'BLOCKED_URL' });
  assert.throws(() => checkRedirectChain(['https://example.com', 'https://example.org', 'https://example.net'], { maxRedirects: 1 }), { code: 'BLOCKED_URL' });
});

test('IPv6 embedded private IPv4 and special forms are blocked', () => {
  for (const value of [
    'http://[::127.0.0.1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[2002:7f00:1::]/',
    'http://[2001:0:0:0:0:1234:80ff:fffe]/',
    'http://[64:ff9b::7f00:1]/',
    'http://[ff02::1]/',
     'http://[2001:db8::1]/',
     'http://[2001:10::1]/',
     'http://[2001:20::1]/',
     'http://[2001:2::1]/',
     'http://[100::1]/'
  ]) assert.throws(() => assertSafeUrl(value), { code: 'BLOCKED_URL' });
  assert.doesNotThrow(() => assertSafeUrl('http://[2002:0808:0808::]/'));
});

test('DNS resolution is fail-closed for malformed, empty, and mixed answers', async () => {
  await assert.rejects(
    assertSafeUrlResolved('https://public.example/feed', { lookup: async () => [] }),
    { code: 'DNS_RESOLUTION_FAILED' }
  );
  await assert.rejects(
    assertSafeUrlResolved('https://public.example/feed', { lookup: async () => [{ address: 'not-an-ip', family: 4 }] }),
    { code: 'DNS_RESOLUTION_FAILED' }
  );
  await assert.rejects(
    assertSafeUrlResolved('https://public.example/feed', { lookup: async () => [{ address: '93.184.216.34', family: 9 }] }),
    { code: 'DNS_RESOLUTION_FAILED' }
  );
  await assert.rejects(
    assertSafeUrlResolved('https://public.example/feed', { lookup: async () => [{ address: '2001:db8::1', family: 6 }, { address: '192.168.1.1', family: 4 }] }),
    { code: 'BLOCKED_URL' }
  );
});

test('safe DNS resolution exposes validated answers but does not claim transport pinning', async () => {
  let options;
  const resolved = await resolveSafeUrl('https://public.example/feed', {
    lookup: async (_host, passedOptions) => { options = passedOptions; return [{ address: '93.184.216.34', family: 4 }]; }
  });
  assert.deepEqual(resolved.addresses, ['93.184.216.34']);
  assert.equal(options.all, true);
  assert.equal(options.verbatim, true);
  assert.equal(options.signal instanceof AbortSignal, true);
});

test('DNS lookup honors external cancellation and remaining deadline', async () => {
  const controller = new AbortController();
  const cancelled = assertSafeUrlResolved('https://public.example/feed', {
    signal: controller.signal,
    lookup: async () => new Promise(() => {})
  });
  setTimeout(() => controller.abort(), 5);
  await assert.rejects(cancelled, { code: 'CANCELLED' });

  await assert.rejects(
    assertSafeUrlResolved('https://public.example/feed', { timeoutMs: 5, lookup: async () => new Promise(() => {}) }),
    { code: 'FETCH_TIMEOUT' }
  );
});
