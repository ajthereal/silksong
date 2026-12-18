// Small, typo-tolerant search over everything in the guide.
import { db, TYPES, areaName } from './store.js';

export const norm = (s) => String(s || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim();

// Edit distance with an early exit once it passes `max`.
export function lev(a, b, max = 2) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let prev2 = null;
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[b.length];
}

let index = null;
let indexFor = null;

function build() {
  index = [];
  for (const [type, list] of Object.entries(db.byType)) {
    if (!TYPES[type]) continue;
    for (const it of list) {
      const name = norm(it.name);
      const place = type === 'area' ? '' : norm(areaName(it.area));
      const label = norm(`${TYPES[type].label} ${TYPES[type].plural}`);
      const extra = norm([it.where, it.tips, it.reward, it.effect, it.summary, it.text, it.sells, it.giver, it.unlocks, it.kind].filter(Boolean).join(' '));
      index.push({
        it, name, nameWords: name.split(' ').filter(Boolean), compact: name.replace(/ /g, ''),
        place, label, labelWords: label.split(' '),
        extraWords: [...new Set(extra.split(' ').filter((w) => w.length > 2))],
      });
    }
  }
  indexFor = db;
}

function tokenScore(tok, e) {
  // Name matters most, then the type word ("bench"), then the place, then text.
  if (e.name === tok) return 100;
  if (e.name.startsWith(tok)) return 80;
  let best = 0;
  for (const w of e.nameWords) {
    if (w === tok) best = Math.max(best, 70);
    else if (w.startsWith(tok)) best = Math.max(best, 60);
    else if (tok.length >= 4 && w.includes(tok)) best = Math.max(best, 45);
  }
  if (best) return best;
  for (const w of e.labelWords) {
    if (w === tok || (tok.length >= 3 && w.startsWith(tok))) return 50;
  }
  if (e.place && (` ${e.place}`).includes(` ${tok}`)) return 30;
  const maxTypos = tok.length >= 7 ? 2 : tok.length >= 4 ? 1 : 0;
  if (maxTypos) {
    // Typos must keep the first letter, so "moss" never turns into "boss".
    for (const w of e.nameWords) {
      if (w[0] !== tok[0]) continue;
      const cmp = w.length > tok.length + 1 ? w.slice(0, tok.length) : w; // typo in a prefix
      if (lev(tok, cmp, maxTypos) <= maxTypos) return 40;
    }
    for (const w of e.labelWords) if (w[0] === tok[0] && lev(tok, w, maxTypos) <= maxTypos) return 35;
    // Words typed together, like "mossmother".
    if (tok.length >= 6 && e.compact[0] === tok[0] && lev(tok, e.compact.slice(0, tok.length), maxTypos) <= maxTypos) return 38;
  }
  for (const w of e.extraWords) {
    if (w === tok || (tok.length >= 4 && w.startsWith(tok))) return 15;
  }
  return 0;
}

// Returns [{ type, items: [{ it, score }] }] in a stable type order.
export function search(q, { limitPerType = 50 } = {}) {
  const toks = norm(q).split(' ').filter(Boolean);
  if (!toks.length) return [];
  if (indexFor !== db || !index) build();
  const hits = [];
  for (const e of index) {
    let total = 0;
    let ok = true;
    for (const t of toks) {
      const s = tokenScore(t, e);
      if (!s) { ok = false; break; }
      total += s;
    }
    if (ok) hits.push({ it: e.it, score: total });
  }
  hits.sort((a, b) => b.score - a.score || a.it.name.localeCompare(b.it.name));
  const groups = new Map();
  for (const h of hits) {
    if (!groups.has(h.it.type)) groups.set(h.it.type, { type: h.it.type, best: h.score, items: [] });
    const g = groups.get(h.it.type);
    if (g.items.length < limitPerType) g.items.push(h);
  }
  return [...groups.values()].sort((a, b) => b.best - a.best);
}
