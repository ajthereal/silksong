import { search } from '../search.js';
import { TYPES, areaName } from '../store.js';
import { esc, thumb, typeGlyph, itemHref, tickBox, glyph, empty } from '../ui.js';
import { isDone } from '../store.js';

function hit(it) {
  const t = TYPES[it.type];
  const place = it.type === 'area' ? (it.act ? `Act ${it.act}` : '') : areaName(it.area);
  return `<li class="row${isDone(it.key) ? ' row-done' : ''}" data-row>
    <a class="row-link" href="${itemHref(it)}">
      ${thumb(it)}
      <span class="row-text">
        <span class="row-name">${esc(it.name)}</span>
        <span class="row-meta"><span class="mini-badge">${typeGlyph(it.type)}${esc(t.label)}</span>${place ? `<span>${esc(place)}</span>` : ''}</span>
      </span>
    </a>
    ${tickBox(it)}
  </li>`;
}

export function resultsHtml(q, { perType = 50, more = false } = {}) {
  const groups = search(q);
  if (!groups.length) return empty(`Nothing found for "${q}". Try a shorter word, like "moss" or "bench".`);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return `<p class="result-count">${total} result${total === 1 ? '' : 's'}</p>
    ${groups.map((g) => {
      const shown = g.items.slice(0, perType);
      return `<section class="result-group">
        <h2 class="group-h">${typeGlyph(g.type)}<span>${esc(TYPES[g.type].plural)}</span><span class="group-n">${g.items.length}</span></h2>
        <ul class="rows">${shown.map((h) => hit(h.it)).join('')}</ul>
      </section>`;
    }).join('')}
    ${more ? `<a class="btn btn-wide" href="#/search?q=${encodeURIComponent(q)}">See all results</a>` : ''}`;
}

export default function searchView({ query }) {
  const q = query.q || '';
  const html = `<div class="page">
    <form class="searchbox" id="searchForm" role="search">
      ${glyph('search')}
      <input id="q" type="search" value="${esc(q)}" placeholder="Type a name, like moss or flea" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="Search the guide">
    </form>
    <div id="results" class="results">${q ? resultsHtml(q) : hints()}</div>
  </div>`;
  return {
    title: 'Search',
    html,
    mount(root) {
      const input = root.querySelector('#q');
      const out = root.querySelector('#results');
      let t = null;
      input.addEventListener('input', () => {
        clearTimeout(t);
        t = setTimeout(() => {
          const v = input.value.trim();
          out.innerHTML = v ? resultsHtml(v) : hints();
          history.replaceState(null, '', v ? `#/search?q=${encodeURIComponent(v)}` : '#/search');
        }, 60);
      });
      root.querySelector('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); input.blur(); });
      root.addEventListener('click', (e) => {
        const h = e.target.closest('[data-hint]');
        if (h) { input.value = h.dataset.hint; input.dispatchEvent(new Event('input')); }
      });
      if (!q) setTimeout(() => input.focus({ preventScroll: true }), 30);
      return {};
    },
  };
}

function hints() {
  const words = ['bench', 'moss', 'flea', 'mask shard', 'bellway', 'crest'];
  return `<div class="hints">
    <p class="lede">Search looks through every boss, area, bench, shop, wish, item and walkthrough step. Small typos are fine.</p>
    <div class="chips">${words.map((w) => `<button type="button" class="chip" data-hint="${esc(w)}">${esc(w)}</button>`).join('')}</div>
  </div>`;
}
