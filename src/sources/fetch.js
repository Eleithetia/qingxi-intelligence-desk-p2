import { TextDecoder } from 'node:util';
import { Readable } from 'node:stream';
import http from 'node:http';
import https from 'node:https';
import { assertSafeUrl, resolveSafeUrl } from '../security/url.js';
import { normalizeSignal } from './normalize.js';
import { sha256, isoNow } from '../util.js';

const FAILURE_CODES = new Set(['FETCH_TIMEOUT', 'HTTP_ERROR', 'AUTH_REQUIRED', 'RATE_LIMITED', 'DECODE_FAILED', 'EXTRACT_EMPTY', 'CONTENT_TRUNCATED', 'BLOCKED_URL', 'CANCELLED']);
const TRANSPORT_ERROR_CODES = new Set(['ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_SOCKET']);

function cancellationError(signal) {
  const reason = signal?.reason;
  if (reason instanceof Error) return reason;
  const error = new Error(reason == null ? 'fetch cancelled' : String(reason));
  error.name = 'AbortError';
  error.code = 'CANCELLED';
  return error;
}

function maxUrlsError() {
  const error = new Error('maximum URL request limit exceeded');
  error.code = 'MAX_URLS_EXCEEDED';
  return error;
}

/**
 * Shared per-batch request accounting. `reserve()` counts a network URL
 * attempt (including redirects); `acquire()` enforces the active request cap.
 * Adapters may reserve the first URL before calling fetchPublic so a worker
 * pool can avoid starting work after max_urls has been reached.
 */
export function createRequestBudget(options = {}) {
  const rawMax = options.max_urls ?? options.maxUrls;
  const rawConcurrency = options.concurrency;
  const maxUrls = rawMax == null ? Number.POSITIVE_INFINITY : Number(rawMax);
  const concurrency = rawConcurrency == null ? 1 : Number(rawConcurrency);
  if (maxUrls !== Number.POSITIVE_INFINITY && (!Number.isInteger(maxUrls) || maxUrls < 0)) throw Object.assign(new Error('max_urls must be a non-negative integer'), { code: 'CONFIG_MAX_URLS' });
  if (!Number.isInteger(concurrency) || concurrency < 1) throw Object.assign(new Error('concurrency must be a positive integer'), { code: 'CONFIG_CONCURRENCY' });
  const waiters = [];
  const budget = {
    maxUrls, concurrency, used: 0, active: 0,
    get remaining() { return Math.max(0, maxUrls - budget.used); },
    reserve(signal) {
      if (signal?.aborted) throw cancellationError(signal);
      if (budget.used >= maxUrls) return false;
      budget.used += 1;
      return true;
    },
    acquire(signal) {
      if (signal?.aborted) return Promise.reject(cancellationError(signal));
      return new Promise((resolve, reject) => {
        let settled = false;
        let released = false;
        const waiter = { grant: null };
        const cleanup = () => signal?.removeEventListener('abort', onAbort);
        const release = () => {
          if (released) return;
          released = true;
          if (budget.active > 0) budget.active -= 1;
          drain();
        };
        const grant = () => {
          if (settled) return;
          if (signal?.aborted) { settled = true; cleanup(); reject(cancellationError(signal)); return; }
          settled = true; cleanup(); budget.active += 1; resolve(release);
        };
        const onAbort = () => {
          if (settled) return;
          settled = true;
          const index = waiters.indexOf(waiter);
          if (index >= 0) waiters.splice(index, 1);
          cleanup(); reject(cancellationError(signal));
        };
        waiter.grant = grant;
        signal?.addEventListener('abort', onAbort, { once: true });
        if (budget.active < concurrency) grant();
        else waiters.push(waiter);
      });
    }
  };
  function drain() {
    while (budget.active < concurrency && waiters.length) waiters.shift().grant();
  }
  return budget;
}

function charsetFrom(headers, bytes) {
  const header = headers.get('content-type')?.match(/charset\s*=\s*["']?([^;"'\s]+)/i)?.[1];
  if (header) return { charset: header.toLowerCase() === 'gb2312' ? 'gbk' : header.toLowerCase(), source: 'header' };
  const meta = new TextDecoder('latin1').decode(bytes.slice(0, 2048)).match(/charset\s*=\s*["']?([^;"'\s/>]+)/i)?.[1];
  if (meta) return { charset: meta.toLowerCase() === 'gb2312' ? 'gbk' : meta.toLowerCase(), source: 'meta' };
  return { charset: 'utf-8', source: 'default' };
}

function decode(bytes, charset) {
  try { return new TextDecoder(charset === 'gbk' ? 'gb18030' : charset, { fatal: false }).decode(bytes); }
  catch (error) { const wrapped = new Error(`decode failed: ${error.message}`); wrapped.code = 'DECODE_FAILED'; throw wrapped; }
}

function cleanHtml(text) {
  return String(text)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();
}

function safeHeaders(headers) {
  const result = {};
  for (const name of ['content-type', 'content-length', 'location', 'etag', 'last-modified']) {
    const value = headers.get(name);
    if (value !== null) result[name] = value;
  }
  return result;
}

function cleanHost(hostname) { return String(hostname).replace(/^\[|\]$/g, ''); }

/**
 * Make one request through the address selected by resolveSafeUrl. The URL
 * hostname remains the TLS SNI/Host name; only the socket lookup is pinned.
 * This closes the DNS preflight-to-connect TOCTOU window without trusting a
 * caller-controlled dispatcher.
 */
export function fetchPinned(input, { address, signal, headers = {}, method = 'GET', body } = {}) {
  const url = new URL(input);
  if (!address) throw Object.assign(new Error('fetchPinned requires a resolved address'), { code: 'DNS_RESOLUTION_FAILED' });
  const hostname = cleanHost(url.hostname);
  const pinnedAddress = cleanHost(address);
  const family = pinnedAddress.includes(':') ? 6 : 4;
  const transport = url.protocol === 'https:' ? https : http;
  if (!['http:', 'https:'].includes(url.protocol)) throw Object.assign(new Error(`Unsupported transport: ${url.protocol}`), { code: 'BLOCKED_URL' });
  return new Promise((resolve, reject) => {
    let settled = false;
    let request;
    const cleanup = () => signal?.removeEventListener('abort', onAbort);
    const onAbort = () => {
      const error = cancellationError(signal);
      request?.destroy(error);
      if (!settled) { settled = true; cleanup(); reject(error); }
    };
    const requestOptions = {
      protocol: url.protocol,
      hostname,
      port: url.port || undefined,
      path: `${url.pathname || '/'}${url.search}`,
      method,
      headers,
      lookup: (_host, options, callback) => {
        if (options?.all) callback(null, [{ address: pinnedAddress, family }]);
        else callback(null, pinnedAddress, family);
      }
    };
    if (url.protocol === 'https:') requestOptions.servername = hostname;
    request = transport.request(requestOptions, (response) => {
      if (settled) { response.resume(); return; }
      settled = true;
      cleanup();
      const responseHeaders = new Headers();
      for (const [name, value] of Object.entries(response.headers)) {
        if (Array.isArray(value)) for (const item of value) responseHeaders.append(name, item);
        else if (value != null) responseHeaders.set(name, value);
      }
      resolve(new Response(Readable.toWeb(response), {
        status: response.statusCode || 502,
        statusText: response.statusMessage || '',
        headers: responseHeaders
      }));
    });
    request.once('error', (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    });
    if (signal?.aborted) onAbort();
    else signal?.addEventListener('abort', onAbort, { once: true });
    request.end(body);
  });
}

function failure(input, code, error, extra = {}) {
  if (!FAILURE_CODES.has(code)) throw error || new Error(`Unknown fetch failure ${code}`);
  const message = error?.message || String(error || code);
  return normalizeSignal({
    source_url: input,
    final_url: extra.final_url || input,
    ...extra,
    fetched_at: extra.fetched_at || isoNow(),
    fetch_status: 'failed',
    skip_reason: code,
    fetch_error: message,
    body: '', raw_body: '', text_body: '',
    content_hash: null, extractor_version: 'p2-fetch-v2'
  });
}

async function readLimitedBody(response, maxBytes, signal) {
  if (!response.body) return { buffer: Buffer.alloc(0), truncated: false };
  const chunks = []; let total = 0; let truncated = false;
  const cancelBody = () => { try { return response.body.cancel(signal?.reason); } catch {} };
  if (signal?.aborted) throw cancellationError(signal);
  signal?.addEventListener('abort', cancelBody, { once: true });
  try {
    for await (const chunk of response.body) {
      if (signal?.aborted) throw cancellationError(signal);
      const part = Buffer.from(chunk);
      const remaining = maxBytes - total;
      if (remaining <= 0) { truncated = true; break; }
      if (part.length > remaining) { chunks.push(part.subarray(0, remaining)); total += remaining; truncated = true; break; }
      chunks.push(part); total += part.length;
    }
  } finally {
    signal?.removeEventListener('abort', cancelBody);
  }
  if (truncated) { try { await response.body.cancel(); } catch {} }
  return { buffer: Buffer.concat(chunks, total), truncated };
}

export async function fetchPublic(input, options = {}) {
  const initial = typeof input === 'string' ? input : input.url;
  const sourceType = typeof input === 'string' ? (options.source_type || 'unknown') : (input.source_type || 'unknown');
  const sourceExtra = {
    source_type: sourceType,
    source_id: options.source_id || null,
    publisher: options.publisher || null,
    source_rating: options.source_rating || null
  };
  const externalSignal = options.signal;
  if (externalSignal?.aborted) return failure(initial, 'CANCELLED', cancellationError(externalSignal), sourceExtra);
  const maxBytes = options.maxBytes ?? options.max_bytes ?? 2_000_000;
  const timeoutMs = options.timeoutMs ?? options.per_url_timeout_ms ?? 20_000;
  const maxRedirects = options.maxRedirects ?? options.max_redirects ?? 3;
  const resolveDns = options.resolveDns !== false;
  const dnsLookup = options.lookup;
  const requestBudget = options.requestBudget || createRequestBudget(options);
  let current;
  try { current = assertSafeUrl(initial); }
  catch (error) { if (error.code === 'BLOCKED_URL') throw error; throw error; }
  const redirectChain = [current.href];
  const deadline = Date.now() + timeoutMs;
  let hops = 0;
  let firstReserved = options.__urlReserved === true;
  // Cross-origin redirect hardening: headers carrying credentials must not
  // follow a redirect to a different origin (scheme/host/port), even when the
  // caller passes them via options.headers. Work on a private copy so the
  // caller's object is never mutated.
  const SENSITIVE_HEADER_NAMES = new Set(['authorization', 'cookie', 'proxy-authorization', 'x-api-key']);
  const effectiveHeaders = options.headers && typeof options.headers === 'object' ? { ...options.headers } : {};
  while (true) {
    if (externalSignal?.aborted) return failure(initial, 'CANCELLED', cancellationError(externalSignal), { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
    const remaining = deadline - Date.now();
    if (remaining <= 0) return failure(initial, 'FETCH_TIMEOUT', new Error('request deadline exceeded'), { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
    const controller = new AbortController();
    let abortSource = 'timeout';
    let onExternalAbort;
    if (externalSignal) {
      onExternalAbort = () => { abortSource = 'external'; controller.abort(externalSignal.reason || cancellationError(externalSignal)); };
      if (externalSignal.aborted) onExternalAbort();
      else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer = setTimeout(() => { abortSource = 'timeout'; controller.abort(new DOMException('request timed out', 'TimeoutError')); }, remaining);
    let release;
    try {
      if (!firstReserved && !requestBudget.reserve(controller.signal)) throw maxUrlsError();
      firstReserved = false;
      let resolvedAddresses = null;
      if (resolveDns) {
        try {
          const resolved = await resolveSafeUrl(current, { signal: controller.signal, timeoutMs: remaining, lookup: dnsLookup });
          resolvedAddresses = resolved.addresses;
        }
        catch (error) {
          if (error.code === 'BLOCKED_URL') throw error;
          if (error.code === 'DNS_RESOLUTION_FAILED') return failure(initial, 'HTTP_ERROR', error, { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
          throw error;
        }
      }
      release = await requestBudget.acquire(controller.signal);
      const requestHeaders = { accept: 'text/html,application/atom+xml,application/rss+xml,application/json;q=0.9,*/*;q=0.1', 'user-agent': 'qingxi-intel-p2/0.1', ...effectiveHeaders };
      const response = resolveDns
        ? await fetchPinned(current.href, { address: resolvedAddresses?.[0], signal: controller.signal, headers: requestHeaders })
        : await fetch(current, { redirect: 'manual', signal: controller.signal, headers: requestHeaders });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        try { await response.body?.cancel(); } catch {}
        if (!location || ++hops > maxRedirects) throw Object.assign(new Error('Blocked URL (redirect limit exceeded): ' + current.href), { code: 'BLOCKED_URL', reason: 'redirect limit exceeded' });
        const redirectUrl = new URL(location, current);
        if (redirectUrl.origin !== current.origin) {
          for (const name of Object.keys(effectiveHeaders)) {
            if (SENSITIVE_HEADER_NAMES.has(name.toLowerCase())) delete effectiveHeaders[name];
          }
        }
        current = assertSafeUrl(redirectUrl);
        redirectChain.push(current.href);
        continue;
      }
      if (response.status === 401 || response.status === 403) { try { await response.body?.cancel(); } catch {} return failure(initial, 'AUTH_REQUIRED', new Error(`HTTP ${response.status}`), { ...sourceExtra, final_url: current.href, http_status: response.status, response_headers: safeHeaders(response.headers), redirect_chain: redirectChain }); }
      if (response.status === 429) { try { await response.body?.cancel(); } catch {} return failure(initial, 'RATE_LIMITED', new Error('HTTP 429'), { ...sourceExtra, final_url: current.href, http_status: response.status, response_headers: safeHeaders(response.headers), redirect_chain: redirectChain }); }
      if (!response.ok) { try { await response.body?.cancel(); } catch {} return failure(initial, 'HTTP_ERROR', new Error(`HTTP ${response.status}`), { ...sourceExtra, final_url: current.href, http_status: response.status, response_headers: safeHeaders(response.headers), redirect_chain: redirectChain }); }
      const { buffer, truncated } = await readLimitedBody(response, maxBytes, controller.signal);
      const { charset, source } = charsetFrom(response.headers, buffer);
      const rawBody = decode(buffer, charset);
      if (!rawBody.trim()) return failure(initial, 'EXTRACT_EMPTY', new Error('empty response'), { ...sourceExtra, final_url: current.href, http_status: response.status, content_type: response.headers.get('content-type') || 'application/octet-stream', charset_used: charset, charset_source: source, response_headers: safeHeaders(response.headers), redirect_chain: redirectChain });
      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      const htmlLike = /text\/html|application\/xhtml/i.test(contentType) || /<html\b|<body\b/i.test(rawBody);
      const textBody = htmlLike ? cleanHtml(rawBody) : rawBody;
      const title = rawBody.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || rawBody.match(/<title[^>]*>([^\n]{1,200})/i)?.[1] || '';
      const completedAt = isoNow();
      return normalizeSignal({
        source_url: initial, final_url: current.href, ...sourceExtra,
        fetched_at: completedAt, http_status: response.status, content_type: contentType,
        charset_used: charset, charset_source: source, page_title: cleanHtml(title),
        raw_body: rawBody, body: rawBody, text_body: textBody,
        summary: textBody.slice(0, 4000), truncated,
        original_chars: rawBody.length, fetch_status: truncated ? 'partial' : 'ok',
        skip_reason: truncated ? 'CONTENT_TRUNCATED' : null,
        content_hash: sha256(rawBody), extractor_version: 'p2-fetch-v2',
        redirect_chain: redirectChain, response_headers: safeHeaders(response.headers),
        metadata: { response_url: current.href, source_id: sourceExtra.source_id, publisher: sourceExtra.publisher }
      });
    } catch (error) {
      if (externalSignal?.aborted || abortSource === 'external') return failure(initial, 'CANCELLED', cancellationError(externalSignal), { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
      if (controller.signal.aborted || error.name === 'AbortError' || error.name === 'TimeoutError') return failure(initial, 'FETCH_TIMEOUT', error, { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
      if (error.code === 'DECODE_FAILED') return failure(initial, 'DECODE_FAILED', error, { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
      const transportCode = error.code || error.cause?.code;
      if (TRANSPORT_ERROR_CODES.has(transportCode)) return failure(initial, 'HTTP_ERROR', error, { ...sourceExtra, final_url: current.href, redirect_chain: redirectChain });
      throw error;
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
      release?.();
    }
  }
}

export { FAILURE_CODES };
