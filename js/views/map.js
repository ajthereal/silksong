import * as S from '../store.js';
import { buildSvg, attachPanZoom, PIN_KINDS } from '../map.js';
import { esc, glyph, row, openSheet, typeGlyph, empty } from '../ui.js';

const FKEY = 'ss.mapFilters';
const loadKinds = () => {
  const saved = S.storage.json(FKEY, null);
  return new Set(Array.isArray(saved) ? saved : PIN_KINDS.map((k) => k.id));
};

export function areaSheetHtml(id, focusKind) {
  const a = S.area(id);
  const groups = S.itemsInArea(id);
  delete groups.step;
  const types = Object.keys(groups);
  const focusTypes = focusKind ? (PIN_KINDS.find((k) => k.id === focusKind)?.types || []) : [];
  return `
    <h2 class="sheet-title">${esc(S.areaName(id))}</h2>
    ${a && a.summary ? `<p class="sheet-sub">${esc(a.summary)}</p>` : ''}
    <div class="sheet-actions">
      <a class="btn btn-small" href="#/area/${encodeURIComponent(id)}">Open area page</a>
      ${id !== S.currentArea() ? `<button type="button" class="btn btn-small btn-ghost" data-set-here="${esc(id)}">I'm here</button>` : '<span class="here-tag">You are here</span>'}
    </div>
    ${types.length ? types.map((t) => `
      <section class="sheet-group${focusTypes.includes(t) ? ' is-focus' : ''}" data-type="${t}">
        <h3 class="group-h">${typeGlyph(t)}<span>${esc(S.TYPES[t].plural)}</span><span class="group-n">${groups[t].length}</span></h3>
        <ul class="rows">${groups[t].map((it) => row(it, { showArea: false, sub: it.where })).join('')}</ul>
      </section>`).join('') : empty("I don't have anything listed for this area yet.")}
  `;
}

export default function mapView({ query }) {
  const kinds = loadKinds();
  const focusArea = query.area && S.area(query.area) ? query.area : null;
  const html = `<div class="map-page">
    <div class="map-chips map-ui" role="group" aria-label="Show pins">
      ${PIN_KINDS.map((k) => `<button type="button" class="chip chip-pin${kinds.has(k.id) ? ' is-on' : ''}" data-kind="${k.id}" aria-pressed="${kinds.has(k.id)}">${glyph(k.glyph)}<span>${esc(k.label)}</span></button>`).join('')}
    </div>
    <div class="map-stage" id="stage">
      <div class="map-canvas" id="canvas"></div>
      <div class="map-zoom map-ui">
        <button type="button" class="zbtn" data-z="in" aria-label="Zoom in">+</button>
        <button type="button" class="zbtn" data-z="out" aria-label="Zoom out">−</button>
        <button type="button" class="zbtn" data-z="here" aria-label="Go to where I am">${glyph('pin')}</button>
      </div>
      <p class="map-note map-ui">Pins are placed by area, not at exact spots.</p>
      ${S.db.areas.length ? '' : '<p class="map-empty map-ui">No areas in the guide data yet.</p>'}
    </div>
  </div>`;

  return {
    title: 'Map',
    html,
    mount(root) {
      const stage = root.querySelector('#stage');
      const canvas = root.querySelector('#canvas');
      let pos = null;
      const draw = () => {
        const out = buildSvg({ current: S.currentArea(), kinds });
        canvas.innerHTML = out.svg;
        pos = out.pos;
      };
      const openArea = (id, kind) => {
        const sheet = openSheet(areaSheetHtml(id, kind), { label: S.areaName(id) });
        sheet.addEventListener('click', (e) => {
          const b = e.target.closest('[data-set-here]');
          if (b) {
            S.setPlace(b.dataset.setHere, null);
            b.outerHTML = '<span class="here-tag">You are here</span>';
          }
        });
        const focus = sheet.querySelector('.sheet-group.is-focus');
        if (focus) setTimeout(() => focus.scrollIntoView({ block: 'start', behavior: 'smooth' }), 280);
      };
      draw();
      const pz = attachPanZoom(stage, canvas, { onTap: openArea });
      const goTo = (id, s = 2.2, now = false) => {
        const p = pos && pos.get(id);
        if (!p) { pz.refit(); return; }
        (now ? pz.centreNow : pz.centreOn)(p[0], p[1], s);
      };
      requestAnimationFrame(() => {
        goTo(focusArea || S.currentArea(), 2.2, true);
        if (focusArea) setTimeout(() => openArea(focusArea), 150);
      });
      root.querySelector('.map-zoom').addEventListener('click', (e) => {
        const b = e.target.closest('[data-z]');
        if (!b) return;
        if (b.dataset.z === 'in') pz.zoomBy(1.45);
        else if (b.dataset.z === 'out') pz.zoomBy(1 / 1.45);
        else goTo(S.currentArea(), Math.max(pz.state.s, 2.2));
      });
      root.querySelector('.map-chips').addEventListener('click', (e) => {
        const c = e.target.closest('[data-kind]');
        if (!c) return;
        const k = c.dataset.kind;
        if (kinds.has(k)) kinds.delete(k); else kinds.add(k);
        c.classList.toggle('is-on', kinds.has(k));
        c.setAttribute('aria-pressed', String(kinds.has(k)));
        S.storage.set(FKEY, JSON.stringify([...kinds]));
        draw();
      });
      const onResize = () => pz.refit();
      window.addEventListener('resize', onResize);
      return {
        update() { draw(); },
        destroy() { window.removeEventListener('resize', onResize); },
      };
    },
  };
}
