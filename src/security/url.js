import dns from 'node:dns/promises';
import { sha256 } from '../util.js';

const BLOCKED_HOSTS = new Set(['localhost', 'localhost.localdomain', '0.0.0.0', '::', '[::']);

function ipv4Number(host) {
  if (/^0x[0-9a-f]+$/i.test(host)) return Number.parseInt(host, 16);
  if (/^\d+$/.test(host) && !host.includes('.')) return Number(host);
  const parts = host.split('.');
  if (parts.length !== 4 || parts.some((part) => !/^\d+$/.test(part) || Number(part) > 255)) return null;
  return parts.reduce((total, part) => total * 256 + Number(part), 0);
}

function isPrivateIPv4(number) {
  if (number === null || !Number.isSafeInteger(number) || number < 0 || number > 0xffffffff) return false;
  const a = number >>> 24;
  const b = (number >>> 16) & 255;
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) || (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) || a >= 224;
}

function expandIPv6(host) {
  const value = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (!value.includes(':')) return null;
  const halves = value.split('::');
  if (halves.length > 2) return null;
  const parsePart = (part) => part ? part.split(':').filter(Boolean) : [];
  let left = parsePart(halves[0]);
  let right = halves.length === 2 ? parsePart(halves[1]) : [];
  // A dotted IPv4 tail occupies two IPv6 groups.
  const tail = [...left, ...right].at(-1);
  if (tail?.includes('.')) {
    const ipv4 = ipv4Number(tail);
    if (!isPrivateIPv4(ipv4) && (ipv4 === null || ipv4 > 0xffffffff)) return null;
    const dotted = tail.split('.').map(Number);
    const replacement = [(dotted[0] << 8 | dotted[1]).toString(16), (dotted[2] << 8 | dotted[3]).toString(16)];
    if (left.at(-1) === tail) left = [...left.slice(0, -1), ...replacement];
    else right = [...right.slice(0, -1), ...replacement];
  }
  const total = left.length + right.length;
  if (halves.length === 1 && total !== 8) return null;
  if (halves.length === 2 && total >= 8) return null;
  const zeros = halves.length === 2 ? 8 - total : 0;
  const groups = [...left, ...Array.from({ length: zeros }, () => '0'), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  return groups.map((group) => Number.parseInt(group, 16));
}

function embeddedIPv4(groups) {
  return groups[6] * 0x10000 + groups[7];
}

function isPrivateIPv6(host) {
  const groups = expandIPv6(host);
  if (!groups) return false;
  const tail = embeddedIPv4(groups);
  const mapped = groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff;
  if (mapped) return isPrivateIPv4(tail);

  // IPv4-compatible (::/96) addresses are deprecated, but must not provide a
  // way to spell a private IPv4 destination as an IPv6 literal.
  const compatible = groups.slice(0, 6).every((group) => group === 0);
  if (compatible) return isPrivateIPv4(tail);

  // 6to4 embeds the IPv4 destination in groups 1-2.
  if (groups[0] === 0x2002) {
    const sixToFour = groups[1] * 0x10000 + groups[2];
    if (isPrivateIPv4(sixToFour)) return true;
  }

  // Teredo embeds the obfuscated IPv4 destination in the final 32 bits.
  if (groups[0] === 0x2001 && groups[1] === 0) {
    const teredo = (~tail) >>> 0;
    if (isPrivateIPv4(teredo)) return true;
  }

  // loopback, unspecified, unique-local, link-local, site-local/ULA,
  // multicast, documentation/benchmark/ORCHID ranges, discard-only space,
  // and the well-known IPv4 translation prefix are not public destinations.
  // Embedded IPv4 forms were handled above.
  const documentation = groups[0] === 0x2001 && groups[1] === 0x0db8; // 2001:db8::/32
  const orchid = groups[0] === 0x2001 && ((groups[1] & 0xfff0) === 0x0010 || (groups[1] & 0xfff0) === 0x0020); // 2001:10::/28, 2001:20::/28
  const benchmark = groups[0] === 0x2001 && groups[1] === 0x0002 && groups[2] === 0;
  const discardOnly = groups[0] === 0x0100 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0;
  const nat64 = groups[0] === 0x0064 && groups[1] === 0xff9b && groups.slice(2, 6).every((group) => group === 0) && isPrivateIPv4(tail);
  return (groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1) ||
    groups.every((group) => group === 0) || (groups[0] & 0xfe00) === 0xfc00 ||
    (groups[0] & 0xffc0) === 0xfe80 || (groups[0] & 0xffc0) === 0xfec0 ||
    (groups[0] & 0xff00) === 0xff00 || documentation || orchid || benchmark ||
    discardOnly || nat64;
}

export function assertSafeUrl(input, { allowCredentials = false } = {}) {
  let url;
  try { url = input instanceof URL ? new URL(input.href) : new URL(String(input)); }
  catch { throw blocked(input, 'invalid URL'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw blocked(url.href, 'only http(s) is allowed');
  if (!allowCredentials && (url.username || url.password)) throw blocked(url.href, 'credentials are not allowed');
  const host = url.hostname.toLowerCase().replace(/\.+$/, '');
  if (BLOCKED_HOSTS.has(host) || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw blocked(url.href, 'local hostname is not allowed');
  }
  if (isPrivateIPv4(ipv4Number(host)) || (host.includes(':') && isPrivateIPv6(host))) {
    throw blocked(url.href, 'private or special IP address is not allowed');
  }
  return url;
}

function blocked(url, reason) {
  const error = new Error(`Blocked URL (${reason}): ${url}`);
  error.code = 'BLOCKED_URL';
  error.reason = reason;
  return error;
}

function dnsCancelled(signal) {
  const error = new Error('DNS resolution cancelled');
  error.name = 'AbortError';
  error.code = 'CANCELLED';
  error.cause = signal?.reason;
  return error;
}

function dnsTimedOut() {
  const error = new Error('DNS resolution deadline exceeded');
  error.name = 'TimeoutError';
  error.code = 'FETCH_TIMEOUT';
  return error;
}

async function lookupWithDeadline(host, lookup, { signal, timeoutMs } = {}) {
  if (signal?.aborted) throw dnsCancelled(signal);
  const controller = new AbortController();
  let timer;
  let onAbort;
  let rejectAbort;
  const abortPromise = new Promise((_, reject) => { rejectAbort = reject; });
  const lookupPromise = Promise.resolve().then(() => lookup(host, { all: true, verbatim: true, signal: controller.signal }));
  onAbort = () => {
    const error = dnsCancelled(signal);
    try { controller.abort(error); } catch {}
    rejectAbort(error);
  };
  signal?.addEventListener('abort', onAbort, { once: true });
  if (Number.isFinite(timeoutMs)) {
    timer = setTimeout(() => {
      const error = dnsTimedOut();
      try { controller.abort(error); } catch {}
      rejectAbort(error);
    }, Math.max(0, timeoutMs));
  }
  lookupPromise.catch(() => {});
  try { return await Promise.race([lookupPromise, abortPromise]); }
  finally {
    if (timer) clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    try { controller.abort(); } catch {}
  }
}

/**
 * Resolve and validate every DNS answer before a caller opens a connection.
 *
 * This is deliberately a preflight, not transport pinning: the global fetch
 * client may resolve the hostname again. Callers that cannot supply a pinned
 * dispatcher must treat this as a conservative SSRF gate with a residual
 * DNS-rebinding/TOCTOU risk, not as proof that the eventual peer is safe.
 */
export async function resolveSafeUrl(input, { lookup = dns.lookup, signal, timeoutMs } = {}) {
  const url = assertSafeUrl(input);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (ipv4Number(host) !== null || host.includes(':')) return { url, addresses: [host] };
  let addresses;
  try { addresses = await lookupWithDeadline(host, lookup, { signal, timeoutMs }); }
  catch (error) {
    if (error.code === 'CANCELLED' || error.code === 'FETCH_TIMEOUT') throw error;
    const wrapped = new Error(`DNS resolution failed for ${host}: ${error.message}`);
    wrapped.code = 'DNS_RESOLUTION_FAILED'; wrapped.cause = error; throw wrapped;
  }
  if (!Array.isArray(addresses) || addresses.length === 0) {
    const error = new Error(`DNS resolution returned no addresses for ${host}`);
    error.code = 'DNS_RESOLUTION_FAILED'; throw error;
  }
  const normalized = [];
  for (const entry of addresses) {
    const address = typeof entry === 'string' ? entry : entry?.address;
    const family = typeof entry === 'object' && entry !== null ? entry.family : undefined;
    const cleanAddress = typeof address === 'string' ? address.trim().replace(/^\[|\]$/g, '') : '';
    const isV4 = /^\d+\.\d+\.\d+\.\d+$/.test(cleanAddress) && ipv4Number(cleanAddress) !== null;
    const isV6 = cleanAddress.includes(':') && Boolean(expandIPv6(cleanAddress));
    if ((!isV4 && !isV6) || (family !== undefined && family !== 4 && family !== 6) || (family === 4 && !isV4) || (family === 6 && !isV6)) {
      const error = new Error(`DNS resolution returned an invalid address for ${host}`);
      error.code = 'DNS_RESOLUTION_FAILED'; throw error;
    }
    const checked = new URL(url.href);
    checked.hostname = isV6 ? `[${cleanAddress}]` : cleanAddress;
    // Every answer must pass the same literal-address gate. A single private
    // or special answer rejects the hostname; never pick a public answer.
    assertSafeUrl(checked);
    normalized.push(cleanAddress);
  }
  return { url, addresses: normalized };
}

export async function assertSafeUrlResolved(input, options = {}) {
  const { url } = await resolveSafeUrl(input, options);
  return url;
}

export function canonicalizeUrl(input) {
  const url = assertSafeUrl(input);
  url.hash = '';
  url.hostname = url.hostname.toLowerCase();
  if ((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443')) url.port = '';
  const tracking = /^(utm_.*|fbclid|gclid|mc_cid|mc_eid|ref|ref_src|source)$/i;
  const params = [...url.searchParams.entries()]
    .filter(([key]) => !tracking.test(key))
    .sort(([a], [b]) => a.localeCompare(b));
  url.search = '';
  for (const [key, value] of params) url.searchParams.append(key, value);
  return url.toString();
}

export function canonicalKey(input) {
  return sha256(canonicalizeUrl(input));
}

export function checkRedirectChain(urls, { maxRedirects = 3 } = {}) {
  if (!Array.isArray(urls) || urls.length === 0) throw new Error('redirect chain cannot be empty');
  if (urls.length - 1 > maxRedirects) {
    const error = new Error(`Too many redirects: ${urls.length - 1} > ${maxRedirects}`); error.code = 'BLOCKED_URL'; throw error;
  }
  return urls.map(assertSafeUrl);
}
