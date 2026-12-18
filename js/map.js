// Original schematic map of Pharloom, drawn from world.json, plus pinch/drag/zoom.
import { db, all, area as getArea, isDone } from './store.js';
import { esc } from './ui.js';

export const VB_W = 1000;
export const VB_H = 1500;

// Filter chips. Each chip is one pin per area.
export const PIN_KINDS = [
  { id: 'boss',   label: 'Bosses',     glyph: 'boss',           types: ['boss'] },
  { id: 'bench',  label: 'Benches',    glyph: 'bench',          types: ['bench'] },
  { id: 'travel', label: 'Fast travel',glyph: 'station',        types: ['station'] },
  { id: 'shop',   label: 'Shops',      glyph: 'vendor',         types: ['vendor'] },
  { id: 'mask',   label: 'Mask Shards',glyph: 'mask-shard',     types: ['mask-shard'] },
  { id: 'spool',  label: 'Spool',      glyph: 'spool-fragment', types: ['spool-fragment'] },
  { id: 'flea',   label: 'Fleas',      glyph: 'flea',           types: ['flea'] },
  { id: 'wish',   label: 'Wishes',     glyph: 'quest',          types: ['quest'] },
  { id: 'more',   label: 'Other items',glyph: 'crest',          types: ['crest', 'tool', 'silk-skill', 'ability', 'silk-heart', 'upgrade', 'memory-locket'] },
];

// ---------- seeded randomness so each blob keeps its shape ----------
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = seed || 1;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const r1 = (n) => Math.round(n * 10) / 10;

function blobPath(cx, cy, rx, ry, seed) {
  const rand = rng(seed);
  const N = 11;
  const pts = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const k = 0.84 + rand() * 0.26;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  // Closed Catmull-Rom spline -> cubic Béziers.
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < N; i++) {
    const p0 = pts[(i - 1 + N) % N], p1 = pts[i], p2 = pts[(i + 1) % N], p3 = pts[(i + 2) % N];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${r1(c1[0])} ${r1(c1[1])} ${r1(c2[0])} ${r1(c2[1])} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return d + 'Z';
}

// ---------- layout ----------
const RX = 62, RY = 40;

export function layout() {
  const areas = db.areas;
  const pos = new Map();
  const toPx = (x, y) => [70 + (Math.min(100, Math.max(0, x)) / 100) * (VB_W - 140), 80 + (Math.min(100, Math.max(0, y)) / 100) * (VB_H - 170)];
  for (const a of areas) if (a.x != null && a.y != null) pos.set(a.id, toPx(a.x, a.y));
  // Areas with no position: next to a placed neighbour, or along the bottom edge.
  let spare = 0;
  for (const a of areas) {
    if (pos.has(a.id)) continue;
    const near = a.connects.map((c) => pos.get(c)).filter(Boolean);
    if (near.length) {
      const ang = (hash(a.id) % 360) * Math.PI / 180;
      const cx = near.reduce((s, p) => s + p[0], 0) / near.length;
      const cy = near.reduce((s, p) => s + p[1], 0) / near.length;
      pos.set(a.id, [cx + Math.cos(ang) * 150, cy + Math.sin(ang) * 100]);
    } else {
      pos.set(a.id, [120 + (spare % 5) * 190, VB_H - 70 - Math.floor(spare / 5) * 110]);
      spare++;
    }
  }
  // Gently push overlapping plates apart.
  const ids = [...pos.keys()];
  for (let iter = 0; iter < 80; iter++) {
    let moved = false;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = pos.get(ids[i]), b = pos.get(ids[j]);
      const dx = (b[0] - a[0]) / 150, dy = (b[1] - a[1]) / 108;
      const d = Math.hypot(dx, dy);
      if (d < 1) {
        const push = (1 - d) / 2 + 0.01;
        const ux = d ? dx / d : 1, uy = d ? dy / d : 0;
        a[0] -= ux * push * 150; a[1] -= uy * push * 108;
        b[0] += ux * push * 150; b[1] += uy * push * 108;
        moved = true;
      }
    }
    if (!moved) break;
  }
  for (const p of pos.values()) {
    p[0] = Math.min(VB_W - 75, Math.max(75, p[0]));
    p[1] = Math.min(VB_H - 60, Math.max(60, p[1]));
  }
  return pos;
}

function splitLabel(name) {
  if (name.length <= 12) return [name];
  const words = name.split(' ');
  if (words.length === 1) return [name];
  let best = [name], bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const diff = Math.abs(a.length - b.length);
    if (diff < bestDiff) { bestDiff = diff; best = [a, b]; }
  }
  return best;
}

// Items per area per pin kind.
export function pinsFor(areaId, kinds) {
  const out = [];
  for (const k of PIN_KINDS) {
    if (!kinds.has(k.id)) continue;
    const items = k.types.flatMap((t) => all(t).filter((x) => x.area === areaId));
    if (items.length) out.push({ kind: k, items, allDone: items.every((x) => isDone(x.key)) });
  }
  return out;
}

export function buildSvg({ current, kinds }) {
  const pos = layout();
  const parts = [];
  // Threads between areas (each pair once).
  const seen = new Set();
  const threads = [];
  for (const a of db.areas) for (const c of a.connects) {
    const key = [a.id, c].sort().join('|');
    if (seen.has(key) || !pos.has(c)) continue;
    seen.add(key);
    const [x1, y1] = pos.get(a.id), [x2, y2] = pos.get(c);
    const rand = rng(hash(key));
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const bend = (rand() - 0.5) * 0.35 * len;
    const qx = mx + (-(y2 - y1) / len) * bend, qy = my + ((x2 - x1) / len) * bend;
    const d = `M${r1(x1)} ${r1(y1)}Q${r1(qx)} ${r1(qy)} ${r1(x2)} ${r1(y2)}`;
    threads.push(`<path class="m-thread-shadow" d="${d}"/><path class="m-thread" d="${d}"/>`);
  }

  const plates = [];
  const pins = [];
  for (const a of db.areas) {
    const p = pos.get(a.id);
    if (!p) continue;
    const [cx, cy] = p;
    const here = a.id === current;
    const d = blobPath(cx, cy, RX, RY, hash(a.id));
    const lines = splitLabel(a.name);
    const lh = 22;
    const ty = cy - ((lines.length - 1) * lh) / 2;
    plates.push(`<g class="m-area${here ? ' is-here' : ''}" data-area="${esc(a.id)}" tabindex="0" role="button" aria-label="${esc(a.name)}">
      ${here ? `<path class="m-here-ring" d="${blobPath(cx, cy, RX + 12, RY + 10, hash(a.id) + 7)}"/>` : ''}
      <path class="m-plate" d="${d}"/>
      <path class="m-stitch" d="${blobPath(cx, cy, RX - 7, RY - 6, hash(a.id))}"/>
      <text class="m-label" x="${r1(cx)}" y="${r1(ty)}">${lines.map((l, i) => `<tspan x="${r1(cx)}" dy="${i ? lh : 0}">${esc(l)}</tspan>`).join('')}</text>
      ${a.act ? `<text class="m-act" x="${r1(cx)}" y="${r1(cy + RY - 6)}">Act ${a.act}</text>` : ''}
    </g>`);
    if (here) {
      plates.push(`<g class="m-you" transform="translate(${r1(cx)} ${r1(cy - RY - 30)})" aria-hidden="true">
        <path d="M0 22 -9 4a10 10 0 1 1 18 0z" class="m-you-pin"/><path d="M0 -6 5 0 0 6 -5 0z" class="m-you-dia"/>
        <text class="m-you-text" y="-20">You are here</text></g>`);
    }
    const ps = pinsFor(a.id, kinds);
    ps.forEach((pin, i) => {
      // Spread pins along the lower rim of the plate, then the upper rim.
      const n = ps.length;
      const t = n === 1 ? 0.5 : i / (n - 1);
      const ang = n <= 5 ? (Math.PI * (0.15 + 0.7 * t)) : (-Math.PI * 0.55 + Math.PI * 2 * (i / n));
      const px = cx + Math.cos(ang) * (RX + 6);
      const py = cy + Math.sin(ang) * (RY + 14);
      pins.push(`<g class="m-pin${pin.allDone ? ' is-done' : ''}" data-area="${esc(a.id)}" data-kind="${pin.kind.id}" transform="translate(${r1(px)} ${r1(py)})">
        <path class="m-pin-bg" d="M0 -17 17 0 0 17 -17 0z"/>
        <use href="#g-${pin.kind.glyph}" x="-10" y="-10" width="20" height="20" class="m-pin-ico"/>
        ${pin.items.length > 1 ? `<circle class="m-pin-count-bg" cx="14" cy="-13" r="9"/><text class="m-pin-count" x="14" y="-13">${pin.items.length}</text>` : ''}
      </g>`);
    });
  }

  parts.push(`<svg class="map-svg" viewBox="0 0 ${VB_W} ${VB_H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Map of Pharloom">
    <defs>
      <pattern id="mgrid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" class="m-grid"/></pattern>
      <radialGradient id="mvig" cx="50%" cy="45%" r="75%"><stop offset="60%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".55"/></radialGradient>
    </defs>
    <rect width="${VB_W}" height="${VB_H}" class="m-paper"/>
    <rect width="${VB_W}" height="${VB_H}" fill="url(#mgrid)"/>
    <rect x="14" y="14" width="${VB_W - 28}" height="${VB_H - 28}" class="m-border"/>
    <rect x="24" y="24" width="${VB_W - 48}" height="${VB_H - 48}" class="m-border2"/>
    ${compass(VB_W - 110, 120)}
    <g class="m-cartouche" transform="translate(70 70)"><text class="m-title" x="0" y="24">Pharloom</text><path class="m-title-rule" d="M0 40h150M160 40l6-6 6 6-6 6z"/><text class="m-sub" x="0" y="66">The Citadel is up high. Moss Grotto is at the bottom.</text></g>
    <g class="m-threads">${threads.join('')}</g>
    <g class="m-plates">${plates.join('')}</g>
    <g class="m-pins">${pins.join('')}</g>
    <rect width="${VB_W}" height="${VB_H}" fill="url(#mvig)" pointer-events="none"/>
  </svg>`);
  return { svg: parts.join(''), pos };
}

function compass(x, y) {
  return `<g class="m-compass" transform="translate(${x} ${y})" aria-hidden="true">
    <circle r="46" class="m-c-ring"/><circle r="38" class="m-c-ring2"/>
    <path d="M0 -60 9 0 0 60 -9 0z" class="m-c-needle"/><path d="M0 -60 9 0 -9 0z" class="m-c-north"/>
    <path d="M-60 0 0 7 60 0 0 -7z" class="m-c-needle2"/>
    <text y="-68" class="m-c-n">N</text></g>`;
}

// ---------- pan / zoom ----------
export function attachPanZoom(stage, canvas, { onTap, minScale = 0.9, maxScale = 6 } = {}) {
  const st = { s: 1, x: 0, y: 0 };
  const size = () => ({ w: stage.clientWidth, h: stage.clientHeight, cw: canvas.offsetWidth, ch: canvas.offsetHeight });

  function clamp() {
    const { w, h, cw, ch } = size();
    const W = cw * st.s, H = ch * st.s;
    const slack = 60;
    st.x = W + slack * 2 <= w ? (w - W) / 2 : Math.min(slack, Math.max(w - W - slack, st.x));
    st.y = H + slack * 2 <= h ? (h - H) / 2 : Math.min(slack, Math.max(h - H - slack, st.y));
  }
  function apply() { clamp(); canvas.style.transform = `translate3d(${st.x}px, ${st.y}px, 0) scale(${st.s})`; }
  function zoomAt(px, py, f) {
    const s2 = Math.min(maxScale, Math.max(minScale, st.s * f));
    const k = s2 / st.s;
    st.x = px - (px - st.x) * k;
    st.y = py - (py - st.y) * k;
    st.s = s2;
    apply();
  }
  // Centre on a point given in viewBox units.
  function centreOn(vx, vy, s = st.s) {
    const { w, h, cw } = size();
    const unit = cw / VB_W;
    st.s = Math.min(maxScale, Math.max(minScale, s));
    st.x = w / 2 - vx * unit * st.s;
    st.y = h / 2 - vy * unit * st.s;
    apply();
  }
  function animateTo(fn) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { fn(); return; }
    canvas.style.transition = 'transform .28s cubic-bezier(.2,.7,.2,1)';
    fn();
    setTimeout(() => { canvas.style.transition = ''; }, 300);
  }

  const pts = new Map();
  let down = null; let moved = 0; let last = null;
  const local = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.map-ui')) return;
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, local(e));
    if (pts.size === 1) { down = { t: Date.now(), target: e.target }; moved = 0; }
    last = null;
  });
  stage.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId);
    const cur = local(e);
    pts.set(e.pointerId, cur);
    if (pts.size === 1) {
      st.x += cur[0] - prev[0]; st.y += cur[1] - prev[1];
      moved += Math.abs(cur[0] - prev[0]) + Math.abs(cur[1] - prev[1]);
      apply();
    } else if (pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (last) {
        st.x += mid[0] - last.mid[0]; st.y += mid[1] - last.mid[1];
        if (last.dist > 0) zoomAt(mid[0], mid[1], dist / last.dist); else apply();
      }
      last = { mid, dist };
      moved += 100; // a pinch is never a tap
    }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    last = null;
    if (pts.size === 0 && down) {
      if (moved < 10 && Date.now() - down.t < 600 && e.type === 'pointerup') {
        const hit = down.target.closest && down.target.closest('[data-area]');
        if (hit && onTap) onTap(hit.dataset.area, hit.dataset.kind || null);
      }
      down = null;
    }
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [px, py] = local(e);
    zoomAt(px, py, Math.exp(-e.deltaY * 0.0022));
  }, { passive: false });
  // Stop iOS Safari zooming the whole page during a pinch.
  stage.addEventListener('gesturestart', (e) => e.preventDefault());
  // Keyboard: Enter on a focused area.
  stage.addEventListener('keydown', (e) => {
    const hit = e.target.closest && e.target.closest('[data-area]');
    if (hit && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onTap && onTap(hit.dataset.area, null); }
  });

  return {
    state: st,
    zoomBy(f) { const { w, h } = size(); animateTo(() => zoomAt(w / 2, h / 2, f)); },
    centreOn(vx, vy, s) { animateTo(() => centreOn(vx, vy, s)); },
    centreNow: centreOn,
    refit() { apply(); },
  };
}

export const areaExists = (id) => !!getArea(id);
