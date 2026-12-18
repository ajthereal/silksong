// Google Sheet sync through an Apps Script web app.
// Local progress is the working copy; the sheet is a backup + history.
import { storage, progressSnapshot, replaceProgress, onlySeeded, hasSavedProgress } from './store.js';

const K = {
  url: 'ss.syncUrl',
  queue: 'ss.queue.v1',
  last: 'ss.lastSync',
  status: 'ss.syncStatus',
};
const DEVICE = 'Jayden iPhone';
const TIMEOUT_MS = 15000;

const listeners = new Set();
export const onStatus = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => { for (const fn of listeners) fn(statusText()); };

export function syncUrl() {
  const own = (storage.get(K.url) || '').trim();
  if (own) return own;
  const cfg = (typeof window !== 'undefined' && window.SS_CONFIG && window.SS_CONFIG.syncUrl) || '';
  return String(cfg).trim();
}
export function setSyncUrl(url) {
  const v = String(url || '').trim();
  if (v) storage.set(K.url, v); else storage.del(K.url);
  storage.del(K.status);
  emit();
}

export const queue = () => { const q = storage.json(K.queue, []); return Array.isArray(q) ? q : []; };
const saveQueue = (q) => storage.set(K.queue, JSON.stringify(q));

export function enqueue(item, done) {
  const q = queue();
  q.push({ t: new Date().toISOString(), key: item.key, name: item.name, cat: item.type, done: !!done });
  saveQueue(q);
  scheduleFlush();
}

function setStatus(state, msg = '') {
  storage.set(K.status, JSON.stringify({ state, msg, at: Date.now() }));
  emit();
}

// ---------- plain-words status ----------
export function ago(ms) {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? '1 hour ago' : `${h} hours ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

// Returns { tone: 'ok'|'warn'|'off', text }
export function statusText() {
  if (!syncUrl()) return { tone: 'off', text: 'Not synced yet: no sync link is set' };
  const st = storage.json(K.status, null);
  const last = Number(storage.get(K.last)) || 0;
  const waiting = queue().length;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { tone: 'warn', text: "Not synced: no internet. I'll try again when you're online." };
  }
  if (st && st.state === 'error') return { tone: 'warn', text: `Not synced: Google Sheet replied with an error: ${st.msg || 'no details'}` };
  if (st && st.state === 'timeout') return { tone: 'warn', text: "Not synced: the sync link didn't answer" };
  if (st && st.state === 'offline') return { tone: 'warn', text: "Not synced: no internet. I'll try again when you're online." };
  if (st && st.state === 'syncing') return { tone: 'off', text: 'Syncing…' };
  if (last) {
    const base = `Synced ${ago(last)}`;
    return { tone: 'ok', text: waiting ? `${base}. ${waiting} new tick${waiting === 1 ? '' : 's'} waiting.` : base };
  }
  return { tone: 'off', text: 'Not synced yet: waiting for the first sync' };
}

// ---------- network ----------
async function call(url, opts) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl && ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl ? ctrl.signal : undefined, redirect: 'follow', cache: 'no-store' });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    if (!res.ok) return { error: (json && (json.error || json.message)) || `HTTP ${res.status}` };
    if (!json) return { error: 'the answer was not JSON (check the link is the web app /exec link)' };
    if (json.ok !== true) return { error: json.error || json.message || 'it said ok: false' };
    return { json };
  } catch (e) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { offline: true };
    if (e && e.name === 'AbortError') return { timeout: true };
    return { timeout: true };
  } finally {
    clearTimeout(timer);
  }
}

function fail(r) {
  if (r.offline) setStatus('offline');
  else if (r.timeout) setStatus('timeout');
  else setStatus('error', r.error);
}

let flushing = null;
export async function flush() {
  const url = syncUrl();
  if (!url) { emit(); return false; }
  if (flushing) return flushing;
  flushing = (async () => {
    const events = queue();
    if (!events.length) {
      // Nothing to send: still check the link works so the status is honest.
      const r = await call(sep(url) + 'action=state', { method: 'GET' });
      if (r.json) { storage.set(K.last, String(Date.now())); setStatus('ok'); return true; }
      fail(r); return false;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { setStatus('offline'); return false; }
    setStatus('syncing');
    const r = await call(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ device: DEVICE, events }),
    });
    if (r.json) {
      // Only drop what we actually sent; new ticks may have arrived meanwhile.
      const sent = new Set(events.map((e) => e.t + e.key));
      saveQueue(queue().filter((e) => !sent.has(e.t + e.key)));
      storage.set(K.last, String(Date.now()));
      setStatus('ok');
      return true;
    }
    fail(r);
    return false;
  })();
  try { return await flushing; } finally { flushing = null; }
}

const sep = (url) => (url.includes('?') ? url + '&' : url + '?');

let timer = null;
export function scheduleFlush(ms = 2000) {
  clearTimeout(timer);
  timer = setTimeout(() => { flush(); }, ms);
}

// On start: if this device has nothing of its own yet, adopt the sheet's copy.
export async function restoreThenFlush() {
  const url = syncUrl();
  if (!url) { emit(); return; }
  const local = progressSnapshot();
  // Restore only when this phone has nothing of its own (only first-run pre-ticks, and no unsent changes).
  const localEmpty = onlySeeded() || ((!hasSavedProgress() || Object.keys(local).length === 0) && queue().length === 0);
  if (localEmpty) {
    const r = await call(sep(url) + 'action=state', { method: 'GET' });
    if (r.json && r.json.state && typeof r.json.state === 'object' && Object.values(r.json.state).some((v) => v === true)) {
      replaceProgress(r.json.state);
      storage.set('ss.bannerSeen', 'seen'); // the pre-tick note no longer applies
      saveQueue([]); // the sheet already knows
      storage.set(K.last, String(Date.now()));
      setStatus('ok');
      return 'restored';
    }
    if (!r.json) { fail(r); return; }
  }
  await flush();
}

export function startSync() {
  if (typeof window === 'undefined') return;
  window.addEventListener('online', () => { storage.del(K.status); flush(); });
  window.addEventListener('offline', () => emit());
  return restoreThenFlush();
}
