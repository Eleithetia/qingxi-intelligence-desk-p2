import path from 'node:path';
import { promises as fs } from 'node:fs';
import { atomicWrite, atomicWriteJson, ensureDir, isoNow, randomId, sha256, readJson, safeFileId } from './util.js';

export const DATA_DIRS = ['raw', 'candidates', 'evidence', 'reviews', 'publications'];

export async function initStore(root) {
  for (const dir of DATA_DIRS) await ensureDir(path.join(root, 'data', dir));
  await ensureDir(path.join(root, 'reports'));
  return path.join(root, 'data');
}

function dataPath(root, bucket, name) {
  if (!DATA_DIRS.includes(bucket)) throw new Error(`Unknown data bucket: ${bucket}`);
  return path.join(root, 'data', bucket, name);
}

/** Raw material is append-only: a repeated source URL gets a new immutable record. */
export async function appendRaw(root, record, body = '') {
  await initStore(root);
  const fetchedAt = record.fetched_at || isoNow();
  const rawBody = String(record.raw_body ?? body ?? '');
  const textBody = String(record.text_body ?? record.body ?? body ?? '');
  const failed = record.fetch_status && record.fetch_status !== 'ok';
  const digest = failed ? null : sha256(rawBody);
  const failureFingerprint = failed ? sha256(`${record.source_url || ''}|${record.skip_reason || 'FETCH_FAILED'}|${fetchedAt}`) : null;
  const textDigest = sha256(textBody);
  const id = safeFileId(record.raw_id || `${fetchedAt.replace(/[-:.TZ]/g, '')}_${(digest || failureFingerprint).slice(0, 12)}_${randomId('raw').slice(-10)}`);
  const rawName = `${id}.txt`;
  const textName = `${id}.text.txt`;
  const metaName = `${id}.json`;
  const rawRef = dataPath(root, 'raw', rawName);
  const separateTextRef = dataPath(root, 'raw', textName);
  const textRef = textBody === rawBody ? rawRef : separateTextRef;
  const metaRef = dataPath(root, 'raw', metaName);
  // Each artifact is immutable. Raw and extracted text are separate when
  // extraction changed the response; identical fixture text reuses one file.
  await atomicWrite(rawRef, rawBody, { overwrite: false });
  if (textRef !== rawRef) await atomicWrite(textRef, textBody, { overwrite: false });
  const provenance = { ...(record.source_provenance || {}), raw_ref: rawRef, text_ref: textRef, content_hash: digest, text_hash: textDigest, failure_fingerprint: failureFingerprint };
  const legacy = { ...(record.provenance || {}), raw_ref: rawRef, text_ref: textRef, content_hash: digest, text_hash: textDigest, failure_fingerprint: failureFingerprint };
  const stored = {
    ...record, raw_id: id, content_hash: digest, failure_fingerprint: failureFingerprint, text_hash: textDigest, raw_ref: rawRef, text_ref: textRef,
    source_provenance: provenance, provenance: legacy, stored_at: isoNow()
  };
  await atomicWriteJson(metaRef, stored, { overwrite: false });
  return stored;
}

export async function appendJson(root, bucket, record, prefix = bucket) {
  await initStore(root);
  if (!DATA_DIRS.includes(bucket)) throw new Error(`Unknown data bucket: ${bucket}`);
  const id = safeFileId(record.storage_id || record.id || record.candidate_id || record.review_id || record.evidence_id || randomId(prefix));
  const file = dataPath(root, bucket, `${id}.json`);
  const stored = { ...record, id, storage_id: id, stored_at: record.stored_at || isoNow() };
  await atomicWriteJson(file, stored, { overwrite: false });
  return { ...stored, file };
}

export async function listJson(root, bucket) {
  const dir = path.join(root, 'data', bucket);
  await ensureDir(dir);
  const names = (await fs.readdir(dir)).filter((name) => name.endsWith('.json')).sort();
  return Promise.all(names.map((name) => readJson(path.join(dir, name))));
}

export async function writeRunManifest(root, manifest, { overwrite = true } = {}) {
  await initStore(root);
  if (typeof manifest?.run_id !== 'string' || !manifest.run_id) throw new TypeError('writeRunManifest requires a string manifest.run_id');
  const runId = safeFileId(manifest.run_id);
  const file = dataPath(root, 'candidates', `run-${runId}.manifest.json`);
  let previous = null;
  try { previous = await readJson(file, null); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const statusHistory = Array.isArray(previous?.status_history) ? [...previous.status_history] : [];
  if (!previous || previous.status !== manifest.status) {
    statusHistory.push({ from: previous?.status || null, to: manifest.status || null, at: manifest.finished_at || manifest.started_at || isoNow() });
  }
  await atomicWriteJson(file, { ...manifest, status_history: statusHistory }, { overwrite });
  return file;
}
