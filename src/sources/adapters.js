import { fetchPublic, createRequestBudget } from './fetch.js';
import { normalizeSignal } from './normalize.js';

export class SourceAdapter {
  constructor(definition) { this.definition = definition; }
  async collect(_options = {}) { return []; }
}

function contextFrom(options = {}) {
  const fetchOptions = { ...(options.fetchOptions || {}) };
  for (const key of ['max_urls', 'maxUrls', 'concurrency', 'per_url_timeout_ms', 'timeoutMs', 'max_bytes', 'maxBytes', 'max_redirects', 'maxRedirects']) {
    if (options[key] !== undefined && fetchOptions[key] === undefined) fetchOptions[key] = options[key];
  }
  if (options.signal && !fetchOptions.signal) fetchOptions.signal = options.signal;
  const requestBudget = options.requestBudget || fetchOptions.requestBudget || createRequestBudget(fetchOptions);
  fetchOptions.requestBudget = requestBudget;
  return { fetchOptions, requestBudget, signal: fetchOptions.signal };
}

async function fetchReserved(url, context, extra = {}) {
  if (context.signal?.aborted) return fetchPublic(url, { ...context.fetchOptions, ...extra });
  let reserved;
  try { reserved = context.requestBudget.reserve(context.signal); }
  catch (error) {
    if (error.code === 'CANCELLED') return fetchPublic(url, { ...context.fetchOptions, ...extra });
    throw error;
  }
  if (!reserved) return null;
  return fetchPublic(url, { ...context.fetchOptions, ...extra, requestBudget: context.requestBudget, __urlReserved: true });
}

async function collectMany(urls, context, collectOne, fetchExtra = () => ({})) {
  const results = new Array(urls.length);
  let cursor = 0;
  const worker = async () => {
    while (true) {
      const index = cursor++;
      if (index >= urls.length || context.signal?.aborted) return;
      const signal = await fetchReserved(urls[index], context, fetchExtra(urls[index], index));
      if (signal === null) return;
      results[index] = collectOne(signal, index);
    }
  };
  const workers = Math.min(context.requestBudget.concurrency, urls.length);
  await Promise.all(Array.from({ length: workers }, worker));
  return results.filter(Boolean).flat();
}

function sourceFetchOptions(context, adapter, type, publisher = adapter.definition.publisher) {
  return {
    ...context.fetchOptions,
    source_type: type,
    source_id: adapter.definition.id,
    publisher,
    source_rating: adapter.definition.source_rating
  };
}

export class ArxivAdapter extends SourceAdapter {
  async collect(options = {}) {
    const context = contextFrom(options);
    if (!this.definition.endpoint) return [];
    const url = new URL(this.definition.endpoint);
    const configuredQuery = (this.definition.categories || []).map((category) => `cat:${category}`).join(' OR ');
    url.searchParams.set('search_query', options.query || this.definition.query || configuredQuery || 'all:"on-device"');
    url.searchParams.set('start', '0'); url.searchParams.set('max_results', String(Math.min(8, context.fetchOptions.maxResults || 8)));
    const item = await fetchReserved(url.href, context, sourceFetchOptions(context, this, 'paper'));
    if (item === null) return [];
    return item.fetch_status === 'failed' ? [item] : parseAtomLike(item, 'paper');
  }
}

export class BiorxivAdapter extends SourceAdapter {
  async collect(options = {}) {
    const context = contextFrom(options);
    const end = context.fetchOptions.asOf ? new Date(context.fetchOptions.asOf) : new Date();
    const start = new Date(end.getTime() - 14 * 86400000);
    const fmt = (date) => date.toISOString().slice(0, 10);
    const endpoint = `${this.definition.endpoint.replace(/\/$/, '')}/${fmt(start)}/${fmt(end)}`;
    const signal = await fetchReserved(endpoint, context, sourceFetchOptions(context, this, 'paper'));
    if (signal === null) return [];
    if (signal.fetch_status === 'failed') return [signal];
    return parseBiorxiv(signal);
  }
}

export class GithubAdapter extends SourceAdapter {
  async collect(options = {}) {
    const context = contextFrom(options);
    const repos = (this.definition.repositories || []).slice(0, 8);
    const base = this.definition.endpoint.replace(/\/$/, '');
    return collectMany(repos.map((repo) => `${base}/repos/${repo}/releases?per_page=3`), context, (signal, index) => {
      const repo = repos[index];
      if (signal.fetch_status === 'failed') return [signal];
      const entries = parseGithub(signal, repo);
      // 同仓库多 release 去重：默认只保留最新一条（按发布时间）。旧版本不是"新情报"，
      // 且同仓库多 release 独立评分会浪费 LLM 预算、污染榜单（dedupe_latest: false 关闭）。
      if (this.definition.dedupe_latest !== false && entries.length > 1) {
        return [entries[0]];
      }
      return entries;
    }, (_url) => {
      const fetchOptions = sourceFetchOptions(context, this, 'code');
      // GitHub API 匿名限流（60 req/h/IP），凭 GITHUB_TOKEN 走 5000 req/h 认证额度。
      if (process.env.GITHUB_TOKEN) fetchOptions.headers = { ...(fetchOptions.headers || {}), authorization: `Bearer ${process.env.GITHUB_TOKEN}` };
      return fetchOptions;
    });
  }
}

export class RssAdapter extends SourceAdapter {
  async collect(options = {}) {
    const context = contextFrom(options);
    const feeds = (this.definition.feeds || []).slice(0, 8);
    const publisherFor = (index) => {
      let publisher = this.definition.publisher || null;
      try { publisher ||= new URL(feeds[index]).hostname; } catch {}
      return publisher;
    };
    return collectMany(feeds, context, (signal) => {
      if (signal.fetch_status === 'failed') return [signal];
      return parseAtomLike(signal, 'official');
    }, (_url, index) => sourceFetchOptions(context, this, 'official', publisherFor(index)));
  }
}

export class CommunityAdapter extends SourceAdapter {
  async collect() {
    return [normalizeSignal({ source_url: 'about:community-disabled', final_url: 'about:community-disabled', synthetic_url: true, url_kind: 'synthetic', source_id: this.definition.id, source_type: 'community', source_rating: this.definition.source_rating || 'C', fetch_status: 'failed', skip_reason: 'CANCELLED', body: '' })];
  }
}

function entryBase(signal, overrides = {}) {
  const { source_provenance: _sourceProvenance, provenance: _provenance, raw_ref: _rawRef, text_ref: _textRef, text_hash: _textHash, content_hash: _contentHash, entry_hash: _entryHash, candidate_hash: _candidateHash, signal_id: _signalId, body: _body, text_body: _textBody, raw_body: parentRaw, ...base } = signal;
  return {
    ...base,
    signal_id: undefined,
    raw_ref: null,
    text_ref: null,
    content_hash: undefined,
    text_hash: undefined,
    raw_body: parentRaw || signal.body || '',
    source_provenance: undefined,
    provenance: undefined,
    ...overrides
  };
}

function parseAtomLike(signal, type) {
  const text = String(signal.raw_body || signal.body || '');
  const chunks = [...text.matchAll(/<(entry|item)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((match) => match[2]);
  if (!chunks.length) return [normalizeSignal({ ...entryBase(signal, { source_type: type, body: '', text_body: '', summary: '' }), fetch_status: 'failed', skip_reason: 'EXTRACT_EMPTY', parser_error: 'no Atom/RSS entry or item elements' })];
  return chunks.slice(0, 8).map((chunk, index) => {
    const title = clean(tag(chunk, 'title')) || `untitled-${index}`;
    const atomId = clean(tag(chunk, 'id'));
    const href = /^https?:/i.test(atomId) ? atomId : (extractLink(chunk) || signal.final_url);
    const arxivId = href.match(/(?:arxiv(?:\.org\/(?:abs|pdf)\/|:))([0-9]{4}\.\d{4,5})(v\d+)?/i);
    const identifier = arxivId ? `arXiv:${arxivId[1]}` : undefined;
    const version = arxivId?.[2] || undefined;
    const summary = clean(tag(chunk, 'summary') || tag(chunk, 'description') || tag(chunk, 'content') || '');
    const publisher = signal.source_provenance?.publisher || signal.metadata?.publisher || null;
    return normalizeSignal(entryBase(signal, {
      source_url: href, final_url: href, source_type: type,
      page_title: title, author: clean(tag(chunk, 'name') || tag(chunk, 'author')),
      published_at: tag(chunk, 'published') || tag(chunk, 'updated') || tag(chunk, 'pubDate'),
      summary: summary.slice(0, 4000), body: summary, text_body: summary,
      publisher, identifier, version,
      metadata: { ...(signal.metadata || {}), publisher, identifier, version, entry_index: index, feed_url: signal.final_url }
    }));
  });
}

function parseBiorxiv(signal) {
  try {
    const payload = JSON.parse(signal.raw_body || signal.body);
    const collection = Array.isArray(payload.collection) ? payload.collection : [];
    if (!collection.length) return [normalizeSignal({ ...entryBase(signal, { body: '', text_body: '', summary: '' }), fetch_status: 'failed', skip_reason: 'EXTRACT_EMPTY', parser_error: 'bioRxiv collection is empty' })];
    return collection.slice(0, 8).map((entry, index) => {
      const identifier = entry.doi ? `doi:${String(entry.doi).toLowerCase()}` : null;
      const body = String(entry.abstract || '');
      return normalizeSignal(entryBase(signal, {
        source_url: entry.doi_url || entry.url || signal.final_url, final_url: entry.doi_url || entry.url || signal.final_url,
        source_type: 'paper', publisher: signal.source_provenance?.publisher || 'bioRxiv',
        page_title: entry.title || '', author: entry.authors || '', published_at: entry.date || entry.date_published || null,
        summary: body, body, text_body: body, identifier, version: entry.version || null,
        metadata: { ...(signal.metadata || {}), publisher: signal.source_provenance?.publisher || 'bioRxiv', identifier, version: entry.version || null, entry_index: index, feed_url: signal.final_url }
      }));
    });
  } catch (error) {
    return [normalizeSignal({ ...entryBase(signal, { body: '', text_body: '', summary: '' }), fetch_status: 'failed', skip_reason: 'EXTRACT_EMPTY', parser_error: `bioRxiv JSON parse failed: ${error.message}` })];
  }
}

function parseGithub(signal, repo) {
  try {
    const releases = JSON.parse(signal.raw_body || signal.body);
    if (!Array.isArray(releases)) return [normalizeSignal({ ...entryBase(signal, { body: '', text_body: '', summary: '' }), fetch_status: 'failed', skip_reason: 'EXTRACT_EMPTY', parser_error: 'GitHub releases response is not an array' })];
    const ordered = releases.slice(0, 8).sort((a, b) => new Date(b.published_at || b.created_at || 0) - new Date(a.published_at || a.created_at || 0));
    return ordered.map((release, index) => {
      const body = String(release.body || '');
      const tag = release.tag_name || null;
      const commitRef = release.target_commitish || null;
      const commit = /^[0-9a-f]{40}$/i.test(commitRef || '') ? commitRef : null;
      return normalizeSignal(entryBase(signal, {
        source_url: release.html_url || signal.final_url, final_url: release.html_url || signal.final_url,
        source_type: 'code', publisher: signal.source_provenance?.publisher || 'GitHub',
        page_title: `${repo} ${release.name || tag || ''}`.trim(), published_at: release.published_at || release.created_at,
        summary: body, body, text_body: body, identifier: repo, version: tag,
        metadata: { ...(signal.metadata || {}), publisher: signal.source_provenance?.publisher || 'GitHub', repo, tag, commit, commit_ref: commitRef, entry_index: index, feed_url: signal.final_url }
      }));
    });
  } catch (error) {
    return [normalizeSignal({ ...entryBase(signal, { body: '', text_body: '', summary: '' }), fetch_status: 'failed', skip_reason: 'EXTRACT_EMPTY', parser_error: `GitHub JSON parse failed: ${error.message}` })];
  }
}

function tag(text, name) { return text.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i'))?.[1] || ''; }
function extractLink(text) {
  const match = text.match(/<link\b[^>]*?(?:href=["']([^"']+)["'][^>]*)?(?:>([\s\S]*?)<\/link>)?/i);
  return match ? (match[1] || clean(match[2] || '')) : '';
}
function clean(text) { return String(text || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim(); }

export function adaptersForSources(sources) {
  return sources.map((definition) => {
    if (definition.type === 'paper' && definition.id === 'biorxiv') return new BiorxivAdapter(definition);
    if (definition.type === 'paper') return new ArxivAdapter(definition);
    if (definition.type === 'code') return new GithubAdapter(definition);
    if (definition.type === 'official') return new RssAdapter(definition);
    return new CommunityAdapter(definition);
  });
}

export { parseAtomLike, parseBiorxiv, parseGithub };
