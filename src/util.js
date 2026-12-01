import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function safeFileId(value) {
  const id = String(value);
  if (!/^[A-Za-z0-9._-]+$/.test(id) || id === '.' || id === '..') {
    const error = new Error(`Unsafe storage id: ${id}`);
    error.code = 'PATH_ESCAPE';
    throw error;
  }
  return id;
}

export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
}

export function hashObject(value) {
  return sha256(stableStringify(value));
}

export async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

export async function readText(file, fallback = undefined) {
  try { return await fs.readFile(file, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT' && fallback !== undefined) return fallback; throw error; }
}

export async function readJson(file, fallback = undefined) {
  const text = await readText(file, fallback === undefined ? undefined : null);
  if (text === null) return fallback;
  try { return JSON.parse(text); }
  catch (error) { error.message = `Invalid JSON at ${file}: ${error.message}`; throw error; }
}

/** Write atomically in the same directory. Immutable writes use link(2), not rename(2), so concurrent writers cannot replace a winner. */
export async function atomicWrite(file, data, { overwrite = true } = {}) {
  const dir = path.dirname(file);
  await ensureDir(dir);
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`);
  const content = Buffer.isBuffer(data) ? data : String(data);
  let linked = false;
  try {
    const handle = await fs.open(tmp, 'w');
    try {
      await handle.writeFile(content);
      await handle.sync();
    } finally { await handle.close(); }
    if (overwrite) {
      await fs.rename(tmp, file);
    } else {
      try {
        await fs.link(tmp, file);
        linked = true;
      } catch (error) {
        if (error.code === 'EEXIST') {
          const immutable = new Error(`Refusing to overwrite immutable file: ${file}`);
          immutable.code = 'IMMUTABLE_EXISTS';
          throw immutable;
        }
        throw error;
      }
    }
    await fsyncDirectory(dir);
    return file;
  } finally {
    if (!linked || overwrite) {
      try { await fs.unlink(tmp); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    } else {
      // link() leaves the temporary directory entry in place; remove only the alias.
      try { await fs.unlink(tmp); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
  }
}

async function fsyncDirectory(dir) {
  try {
    const handle = await fs.open(dir, 'r');
    try { await handle.sync(); } finally { await handle.close(); }
  } catch (error) {
    // Some filesystems/proot mounts do not permit opening directories. The file
    // itself is still fsynced; do not turn a portability limitation into data loss.
    if (!['EISDIR', 'EINVAL', 'ENOTSUP', 'EPERM'].includes(error.code)) throw error;
  }
}

export async function atomicWriteJson(file, value, options = {}) {
  return atomicWrite(file, `${JSON.stringify(value, null, 2)}\n`, options);
}

export function isoNow() { return new Date().toISOString(); }

export function randomId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
}

export function truncate(text, maxChars) {
  const value = String(text ?? '');
  return value.length > maxChars ? `${value.slice(0, maxChars)}\n[…truncated]` : value;
}

export function normalizeWhitespace(text) { return String(text ?? '').replace(/\s+/g, ' ').trim(); }

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
