import path from 'node:path';
import { promises as fs } from 'node:fs';
import { atomicWriteJson, readJson, ensureDir, isoNow, randomId } from '../util.js';

const queues = new Map();
const LOCK_WAIT_MS = 10_000;
const LOCK_STALE_MS = 5_000;
const LOCK_HEARTBEAT_MS = 1_000;
// A lock with no owner marker is treated more conservatively than one whose
// owner process is demonstrably dead. This protects a newly-created lock while
// its metadata is being published, even if the event loop is briefly delayed.
const LOCK_ORPHAN_RECLAIM_MS = 30_000;

function enqueue(key, operation) {
  const previous = queues.get(key) || Promise.resolve();
  const next = previous.then(operation, operation);
  // Keep the internal queue bookkeeping promise resolved on failure. Returning
  // a rejecting `finally()` promise here would create an unhandled rejection
  // whenever the public operation is correctly caught by its caller.
  const tracked = next.then(
    (value) => { if (queues.get(key) === tracked) queues.delete(key); return value; },
    () => { if (queues.get(key) === tracked) queues.delete(key); return undefined; }
  );
  queues.set(key, tracked);
  return next;
}

function dateKey() { return new Date().toISOString().slice(0, 10); }
function budgetFile(root) { return path.join(root, 'budget.json'); }
function budgetLockDir(root) { return `${budgetFile(root)}.lock`; }

function lockOwnerFile(lock) { return path.join(lock, 'owner.json'); }

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code === 'EPERM'; }
}

async function readLockOwner(lock) {
  try { return JSON.parse(await fs.readFile(lockOwnerFile(lock), 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError || error.name === 'SyntaxError') return null;
    throw error;
  }
}

async function publishLockOwner(lock, owner) {
  owner.heartbeat_at = isoNow();
  await atomicWriteJson(lockOwnerFile(lock), owner);
  // Directory mtime is a cheap secondary heartbeat for tools that cannot read
  // owner.json. Failure here is not itself ownership loss; PID checks remain a
  // safe fallback for stale-lock reclamation.
  try { await fs.utimes(lock, new Date(), new Date()); }
  catch (error) { if (!['ENOENT', 'EPERM', 'EACCES'].includes(error.code)) throw error; }
}

async function reclaimStaleLock(lock, staleMs) {
  let stat;
  try { stat = await fs.stat(lock); }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  const now = Date.now();
  const owner = await readLockOwner(lock);
  const heartbeat = Date.parse(owner?.heartbeat_at || '');
  const lastActivity = Number.isFinite(heartbeat) ? Math.max(stat.mtimeMs, heartbeat) : stat.mtimeMs;
  if (now - lastActivity <= staleMs) return false;
  // Never reclaim a lock whose owner process is alive. A delayed heartbeat or
  // long synchronous operation must cause a bounded wait, not data corruption.
  if (processAlive(owner?.pid)) return false;
  // Missing/corrupt metadata gets an extra grace period: it may be a lock
  // between mkdir and owner publication rather than a crashed process.
  if (!owner && now - stat.mtimeMs <= LOCK_ORPHAN_RECLAIM_MS) return false;
  const quarantine = `${lock}.reclaim-${randomId('lock')}`;
  try { await fs.rename(lock, quarantine); }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  await fs.rm(quarantine, { recursive: true, force: true });
  return true;
}

async function releaseBudgetFileLock(lock, owner) {
  let current;
  try { current = await readLockOwner(lock); }
  catch { return; }
  // Ownership is checked before removal. If a stale-lock reclaimer or another
  // process has replaced this lock, never remove the new owner's lock.
  if (!current || current.token !== owner.token) return;
  await fs.rm(lock, { recursive: true, force: true });
}

async function withBudgetFileLock(root, operation, options = {}) {
  await ensureDir(root);
  const lock = budgetLockDir(root);
  const waitMs = Number.isFinite(options.lockWaitMs) ? Math.max(1, options.lockWaitMs) : LOCK_WAIT_MS;
  const staleMs = Number.isFinite(options.lockStaleMs) ? Math.max(1, options.lockStaleMs) : LOCK_STALE_MS;
  const started = Date.now();
  while (true) {
    try { await fs.mkdir(lock); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      await reclaimStaleLock(lock, staleMs);
      if (Date.now() - started > waitMs) { const timeout = new Error('budget file lock timeout'); timeout.code = 'BUDGET_LOCK_TIMEOUT'; throw timeout; }
      await new Promise((resolve) => setTimeout(resolve, 10));
      continue;
    }

    const owner = { token: randomId('budget-lock'), pid: process.pid, started_at: isoNow(), heartbeat_at: isoNow() };
    let published = false;
    let heartbeatPending = Promise.resolve();
    let heartbeatTimer;
    try {
      await publishLockOwner(lock, owner);
      published = true;
      heartbeatTimer = setInterval(() => {
        heartbeatPending = publishLockOwner(lock, owner).catch(() => {});
      }, LOCK_HEARTBEAT_MS);
      heartbeatTimer.unref?.();
      return await operation();
    } finally {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      await heartbeatPending;
      if (published) await releaseBudgetFileLock(lock, owner);
      else await fs.rm(lock, { recursive: true, force: true });
    }
  }
}

export async function readBudget(root, { limit = 100 } = {}) {
  await ensureDir(root);
  const file = budgetFile(root);
  let state;
  try { state = await readJson(file); } catch (error) { if (error.code === 'ENOENT') state = null; else throw error; }
  const today = dateKey();
  if (!state) {
    state = { schema_version: 'p2.budget.v1', date: today, limit, reserved: 0, consumed: 0, available: limit, reservations: {}, events: [] };
  } else if (state.date !== today) {
    // Preserve in-flight reservations across midnight so their later settle
    // cannot fail with "Unknown budget reservation". They do not consume the
    // new day's quota; only reservations made today contribute to `reserved`.
    const openReservations = Object.fromEntries(Object.entries(state.reservations || {}).filter(([, reservation]) => reservation.status === 'reserved'));
    state = {
      schema_version: state.schema_version || 'p2.budget.v1', date: today, limit,
      reserved: 0, consumed: 0, available: limit, reservations: openReservations,
      events: [{ type: 'rollover', from: state.date, at: isoNow(), open_reservations: Object.keys(openReservations).length }]
    };
  }
  state.reservations ||= {};
  if (state.limit !== limit && Number.isFinite(limit)) state.limit = limit;
  state.available = Math.max(0, state.limit - state.reserved);
  return state;
}

export async function reserveBudget(root, count = 1, options = {}) {
  if (!Number.isInteger(count) || count < 1) throw new Error('budget reservation count must be a positive integer');
  return enqueue(budgetFile(root), () => withBudgetFileLock(root, async () => {
    const state = await readBudget(root, options);
    if (state.reserved + count > state.limit) return { ok: false, reason: 'BUDGET_EXHAUSTED', state };
    const token = randomId('reservation');
    state.reserved += count;
    state.available = Math.max(0, state.limit - state.reserved);
    state.reservations[token] = { count, reserved_at: isoNow(), reservation_date: state.date, status: 'reserved' };
    state.events.push({ type: 'reserve', token, count, at: isoNow() });
    await atomicWriteJson(budgetFile(root), state);
    return { ok: true, token, count, state };
  }, options));
}

/** Reservations are charged before transport; settle only records outcome, never refunds the quota. */
export async function settleBudget(root, token, result = 'completed', options = {}) {
  return enqueue(budgetFile(root), () => withBudgetFileLock(root, async () => {
    const state = await readBudget(root, options);
    const reservation = state.reservations[token];
    if (!reservation) throw new Error(`Unknown budget reservation: ${token}`);
    if (reservation.status === 'settled') return state;
    reservation.status = 'settled'; reservation.result = result; reservation.settled_at = isoNow();
    const reservationDate = reservation.reservation_date || reservation.reserved_at?.slice(0, 10) || state.date;
    if (reservationDate === state.date) state.consumed += reservation.count;
    state.events.push({ type: 'settle', token, result, at: reservation.settled_at, reservation_date: reservationDate });
    await atomicWriteJson(budgetFile(root), state);
    return state;
  }, options));
}

export async function budgetStatus(root, options = {}) { return readBudget(root, options); }
