// Data + progress. The guide data is read once from ./data/*.json and
// normalised so the views never have to worry about missing fields.

export const KEYS = {
  progress: 'ss.progress.v1',
  area: 'ss.area',
  act: 'ss.act',
  banner: 'ss.bannerSeen',
  seeded: 'ss.seeded',
};

// Every kind of thing in the guide. `group` is the key inside collectibles.json.
export const TYPES = {
  boss:            { label: 'Boss',          plural: 'Bosses',          glyph: 'boss',           doneWord: 'Beaten' },
  area:            { label: 'Area',          plural: 'Areas',           glyph: 'area' },
  bench:           { label: 'Bench',         plural: 'Benches',         glyph: 'bench',          doneWord: 'Found it' },
  vendor:          { label: 'Shop',          plural: 'Shops',           glyph: 'vendor',         doneWord: 'Found it' },
  station:         { label: 'Fast travel',   plural: 'Fast travel',     glyph: 'station',        doneWord: 'Found it' },
  quest:           { label: 'Wish',          plural: 'Wishes (quests)', glyph: 'quest',          doneWord: 'Done' },
  'mask-shard':    { label: 'Mask Shard',    plural: 'Mask Shards',     glyph: 'mask-shard',     group: 'maskShards' },
  'spool-fragment':{ label: 'Spool Fragment',plural: 'Spool Fragments', glyph: 'spool-fragment', group: 'spoolFragments' },
  crest:           { label: 'Crest',         plural: 'Crests',          glyph: 'crest',          group: 'crests' },
  tool:            { label: 'Tool',          plural: 'Tools',           glyph: 'tool',           group: 'tools' },
  'silk-skill':    { label: 'Silk Skill',    plural: 'Silk Skills',     glyph: 'silk-skill',     group: 'silkSkills' },
  ability:         { label: 'Ability',       plural: 'Abilities',       glyph: 'ability',        group: 'abilities' },
  'silk-heart':    { label: 'Silk Heart',    plural: 'Silk Hearts',     glyph: 'silk-heart',     group: 'silkHearts' },
  upgrade:         { label: 'Upgrade',       plural: 'Upgrades',        glyph: 'upgrade',        group: 'upgrades' },
  flea:            { label: 'Flea',          plural: 'Fleas',           glyph: 'flea',           group: 'fleas',  doneWord: 'Saved' },
  'memory-locket': { label: 'Memory Locket', plural: 'Memory Lockets',  glyph: 'memory-locket',  group: 'memoryLockets' },
  step:            { label: 'Guide step',    plural: 'Walkthrough',     glyph: 'step',           doneWord: 'Done' },
};

// Sections of the 100% list, in the order the spec asks for.
export const HUNDRED = ['mask-shard', 'spool-fragment', 'crest', 'tool', 'silk-skill', 'ability',
  'silk-heart', 'upgrade', 'flea', 'memory-locket', 'quest', 'boss'];

// Order used when listing everything inside an area.
export const AREA_ORDER = ['boss', 'bench', 'station', 'vendor', 'quest', 'mask-shard', 'spool-fragment',
  'flea', 'crest', 'tool', 'silk-skill', 'ability', 'silk-heart', 'upgrade', 'memory-locket', 'step'];

export const doneWord = (type) => (TYPES[type] && TYPES[type].doneWord) || 'Got it';
export const isTickable = (type) => type !== 'area' && !!TYPES[type];

// ---------- safe storage ----------
const mem = {};
export const storage = {
  get(k) { try { return localStorage.getItem(k); } catch { return mem[k] ?? null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { mem[k] = v; } },
  del(k) { try { localStorage.removeItem(k); } catch { delete mem[k]; } },
  json(k, fallback) {
    const raw = this.get(k);
    if (raw == null) return fallback;
    try { const v = JSON.parse(raw); return v == null ? fallback : v; } catch { return fallback; }
  },
};

// ---------- normalising ----------
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v));
const arr = (v) => (Array.isArray(v) ? v : []);
const actOf = (v) => { const n = Number(v); return n === 1 || n === 2 || n === 3 ? n : null; };
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const idOf = (v) => str(v).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');

export function prettyId(id) {
  return str(id).split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') || 'Unknown place';
}

function normItem(raw, type) {
  if (!raw || typeof raw !== 'object') return null;
  const id = idOf(raw.id) || idOf(raw.name);
  if (!id) return null;
  return {
    ...raw,
    id,
    type,
    key: `${type}:${id}`,
    name: str(raw.name) || str(raw.title) || prettyId(id),
    area: idOf(raw.area),
    act: actOf(raw.act),
    where: str(raw.where),
    tips: str(raw.tips),
    reward: str(raw.reward),
    effect: str(raw.effect),
    note: str(raw.note),
    wiki: safeUrl(raw.wiki),
    guide: safeUrl(raw.guide),
    img: safeUrl(raw.img),
    imgFile: str(raw.imgFile),
  };
}

export function safeUrl(u) {
  const s = str(u);
  return /^https?:\/\//i.test(s) ? s : '';
}

function uniq(list) {
  const seen = new Set();
  return list.filter((x) => x && !seen.has(x.id) && seen.add(x.id));
}

export function normalise(raw) {
  const bosses = arr(raw.bosses);
  const walk = arr(raw.walkthrough);
  const col = raw.collectibles && typeof raw.collectibles === 'object' ? raw.collectibles : {};
  const world = raw.world && typeof raw.world === 'object' ? raw.world : {};

  const db = { byType: {}, byKey: new Map(), areas: [], areaById: new Map(), completionNotes: [] };

  const areas = uniq(arr(world.areas).map((a) => {
    const n = normItem(a, 'area');
    if (!n) return null;
    n.summary = str(a.summary);
    n.connects = arr(a.connects).map(idOf).filter((c) => c && c !== n.id);
    n.x = num(a.x); n.y = num(a.y);
    return n;
  }));
  // Make connections two-way so the map and "near you" agree.
  const byId = new Map(areas.map((a) => [a.id, a]));
  for (const a of areas) for (const c of a.connects) {
    const b = byId.get(c);
    if (b && !b.connects.includes(a.id)) b.connects.push(a.id);
  }
  db.areas = areas;
  db.areaById = byId;
  db.byType.area = areas;

  db.byType.boss = uniq(bosses.map((b) => {
    const n = normItem(b, 'boss');
    if (!n) return null;
    n.required = b.required === true;
    n.beforeBlastedSteps = b.beforeBlastedSteps === true;
    return n;
  }));

  const simple = (list, type, extra) => uniq(arr(list).map((x) => {
    const n = normItem(x, type);
    if (n && extra) extra(n, x);
    return n;
  }));
  db.byType.bench = simple(world.benches, 'bench');
  db.byType.vendor = simple(world.vendors, 'vendor', (n, x) => { n.sells = str(x.sells); });
  db.byType.quest = simple(world.quests, 'quest', (n, x) => { n.giver = str(x.giver); });
  db.byType.station = simple(world.stations, 'station', (n, x) => { n.kind = str(x.kind); });

  for (const [type, t] of Object.entries(TYPES)) {
    if (!t.group) continue;
    db.byType[type] = simple(col[t.group], type, (n, x) => {
      n.color = str(x.color).toLowerCase();
      n.cost = str(x.cost);
      n.kind = str(x.kind);
    });
  }

  db.byType.step = uniq(walk.map((w, i) => {
    const n = normItem({ ...w, name: w && (w.title || w.name) }, 'step');
    if (!n) return null;
    n.title = n.name;
    n.text = str(w.text);
    n.order = num(w.order) ?? i + 1;
    n.act = n.act || 1;
    n.bosses = arr(w.bosses).map(idOf).filter(Boolean);
    n.unlocks = str(w.unlocks);
    return n;
  })).sort((a, b) => (a.act - b.act) || (a.order - b.order));

  db.completionNotes = arr(col.completionNotes).map(str).filter(Boolean);

  for (const list of Object.values(db.byType)) for (const it of list) db.byKey.set(it.key, it);
  return db;
}

// ---------- loading ----------
export let db = normalise({});
export let loadErrors = [];

export async function loadData() {
  const files = ['bosses', 'collectibles', 'world', 'walkthrough'];
  loadErrors = [];
  const results = await Promise.all(files.map(async (f) => {
    try {
      const res = await fetch(`./data/${f}.json`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      loadErrors.push(`${f}.json (${e.message || e})`);
      return null;
    }
  }));
  const raw = {};
  files.forEach((f, i) => { raw[f] = results[i]; });
  db = normalise(raw);
  return db;
}

// ---------- lookups ----------
export const all = (type) => db.byType[type] || [];
export const get = (type, id) => db.byKey.get(`${type}:${id}`) || null;
export const area = (id) => db.areaById.get(id) || null;
export const areaName = (id) => (id ? (area(id)?.name || prettyId(id)) : 'Unknown place');

export function itemsInArea(id) {
  const out = {};
  for (const type of AREA_ORDER) {
    const list = all(type).filter((x) => x.area === id);
    if (list.length) out[type] = list;
  }
  return out;
}

// ---------- progress ----------
let progress = storage.json(KEYS.progress, null);
const listeners = new Set();

export const hasSavedProgress = () => progress !== null;
export const isDone = (key) => !!(progress && progress[key]);
export const progressSnapshot = () => ({ ...(progress || {}) });
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

function save() { storage.set(KEYS.progress, JSON.stringify(progress || {})); }

export function setDone(key, done, { silent = false } = {}) {
  if (!progress) progress = {};
  if (done) progress[key] = true; else delete progress[key];
  save();
  storage.del(KEYS.seeded);
  if (!silent) for (const fn of listeners) fn(key, done);
}

export function replaceProgress(state) {
  progress = {};
  for (const [k, v] of Object.entries(state || {})) if (v === true) progress[k] = true;
  save();
  for (const fn of listeners) fn(null, null);
}

export function resetProgress() {
  progress = {};
  save();
  for (const fn of listeners) fn(null, null);
}

export function countDone(list) {
  let n = 0;
  for (const it of list) if (isDone(it.key)) n++;
  return n;
}

export function hundredItems() {
  return HUNDRED.flatMap((t) => all(t));
}

// First run: tick the bosses beaten before Blasted Steps. Returns the ticked items.
export function seedFirstRun() {
  if (progress !== null) return [];
  progress = {};
  const seeded = all('boss').filter((b) => b.beforeBlastedSteps);
  for (const b of seeded) progress[b.key] = true;
  // Also tick Act 1 walkthrough steps before Blasted Steps, when all their bosses were ticked above.
  const steps = all('step').filter((s) => Number(s.act) === 1);
  const firstBS = Math.min(...steps.filter((s) => s.area === 'blasted-steps').map((s) => Number(s.order) || 0));
  const beaten = new Set(seeded.map((b) => b.id));
  for (const s of steps) {
    const optional = /^optional/i.test(s.name || s.title || '');
    const bosses = Array.isArray(s.bosses) ? s.bosses : [];
    if (Number(s.order) < firstBS && !optional && bosses.every((id) => beaten.has(id))) progress[s.key] = true;
  }
  save();
  storage.set(KEYS.seeded, '1');
  if (!storage.get(KEYS.area)) storage.set(KEYS.area, 'blasted-steps');
  if (!storage.get(KEYS.act)) storage.set(KEYS.act, '1');
  storage.set(KEYS.banner, 'pending');
  return seeded;
}

export const onlySeeded = () => storage.get(KEYS.seeded) === '1';

// ---------- where the player is ----------
export function currentArea() {
  const id = storage.get(KEYS.area) || 'blasted-steps';
  return id;
}
export function currentAct() { return actOf(storage.get(KEYS.act)) || 1; }
export function setPlace(areaId, act) {
  if (areaId) storage.set(KEYS.area, areaId);
  if (act) storage.set(KEYS.act, String(act));
  for (const fn of listeners) fn(null, null);
}
