import * as S from '../store.js';
import { esc, thumb, row, typeGlyph, glyph, divider, toast } from '../ui.js';

export default function areaView({ id }) {
  const a = S.area(id);
  const groups = S.itemsInArea(id);
  const steps = groups.step || [];
  delete groups.step;
  const types = Object.keys(groups);
  const hereBtn = () => (S.currentArea() === id
    ? '<span class="here-tag">You are here</span>'
    : '<button type="button" class="btn btn-ghost" id="setHere">I\'m here now</button>');

  const html = `<div class="page detail">
    ${a ? `<figure class="hero-pic frame">${thumb(a, 'pic', 640)}</figure>` : ''}
    <div class="detail-head">
      <span class="badge">${typeGlyph('area')}<span>Area</span></span>
      <h1 class="h1">${esc(S.areaName(id))}</h1>
      ${a && a.act ? `<p class="detail-where"><span class="act-tag">First reached in Act ${a.act}</span></p>` : ''}
    </div>
    ${a && a.summary ? `<p class="summary">${esc(a.summary)}</p>` : ''}
    ${!a ? '<p class="note frame">I don\'t have notes on this place yet, but here is what the guide lists for it.</p>' : ''}
    <div class="actions">
      ${a ? `<a class="btn" href="#/map?area=${encodeURIComponent(id)}">${glyph('pin')}<span>Show on map</span></a>` : ''}
      <span id="hereSlot">${a ? hereBtn() : ''}</span>
      ${a && a.wiki ? `<a class="btn btn-ghost" href="${esc(a.wiki)}" target="_blank" rel="noopener noreferrer">${glyph('link')}<span>Open wiki page</span></a>` : ''}
    </div>
    ${a && a.connects.length ? `<h2 class="h2">Leads to</h2>
      <div class="chips">${a.connects.map((c) => `<a class="chip" href="#/area/${encodeURIComponent(c)}"><span class="chip-dia" aria-hidden="true"></span>${esc(S.areaName(c))}</a>`).join('')}</div>` : ''}
    ${divider()}
    ${types.length ? types.map((t) => `<section class="block">
        <h2 class="group-h">${typeGlyph(t)}<span>${esc(S.TYPES[t].plural)}</span><span class="group-n">${groups[t].length}</span></h2>
        <ul class="rows">${groups[t].map((it) => row(it, { showArea: false, sub: it.where })).join('')}</ul>
      </section>`).join('') : '<p class="empty">Nothing listed in this area yet.</p>'}
    ${steps.length ? `<section class="block"><h2 class="group-h">${typeGlyph('step')}<span>Walkthrough steps here</span></h2>
      <ul class="rows">${steps.map((s) => row(s, { showArea: false, sub: `Act ${s.act}` })).join('')}</ul></section>` : ''}
  </div>`;
  return {
    title: a ? 'Area' : 'Unknown area',
    html,
    mount(root) {
      root.addEventListener('click', (e) => {
        if (e.target.closest('#setHere')) {
          S.setPlace(id, null);
          root.querySelector('#hereSlot').innerHTML = hereBtn();
          toast(`You are in ${S.areaName(id)} now`);
        }
      });
      return {};
    },
  };
}
