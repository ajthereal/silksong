import * as S from '../store.js';
import { esc, thread, thumb, tickBox, itemHref, empty } from '../ui.js';

const FKEY = 'ss.bossFilter';
const FILTERS = [['all', 'All'], ['todo', 'To do'], ['done', 'Done']];

function bossRow(b) {
  const on = S.isDone(b.key);
  return `<li class="row${on ? ' row-done' : ''}" data-row data-key="${esc(b.key)}">
    <a class="row-link" href="${itemHref(b)}">
      ${thumb(b)}
      <span class="row-text">
        <span class="row-name">${esc(b.name)}</span>
        <span class="row-meta"><span>${esc(S.areaName(b.area))}</span>${b.required ? '<span class="flag">Story boss</span>' : ''}</span>
      </span>
    </a>
    ${tickBox(b, { big: true })}
  </li>`;
}

function listHtml(filter) {
  const bosses = S.all('boss');
  if (!bosses.length) return empty('No bosses in the guide data yet.');
  const keep = (b) => filter === 'all' || (filter === 'done' ? S.isDone(b.key) : !S.isDone(b.key));
  const acts = [1, 2, 3, null];
  const out = acts.map((n) => {
    const all = bosses.filter((b) => b.act === n);
    const list = all.filter(keep);
    if (!all.length) return '';
    return `<section class="act-group">
      <h2 class="act-h"><span>${n ? `Act ${n}` : 'Act not known'}</span><span class="act-n" data-act-count="${n}">${S.countDone(all)} / ${all.length}</span></h2>
      ${list.length ? `<ul class="rows">${list.map(bossRow).join('')}</ul>` : `<p class="empty small">${filter === 'done' ? 'None beaten in this act yet.' : 'All beaten in this act!'}</p>`}
    </section>`;
  }).join('');
  return out;
}

export default function bosses() {
  let filter = S.storage.get(FKEY) || 'all';
  if (!FILTERS.some(([k]) => k === filter)) filter = 'all';
  const all = S.all('boss');
  const head = () => {
    const d = S.countDone(all);
    return `<p class="big-count"><strong>${d}</strong> of ${all.length} beaten</p>${thread(d, all.length, { label: false })}`;
  };
  const html = `<div class="page">
    <div class="count-card frame" id="bossHead">${head()}</div>
    <div class="seg" role="radiogroup" aria-label="Show">
      ${FILTERS.map(([k, l]) => `<button type="button" class="seg-btn${k === filter ? ' is-on' : ''}" role="radio" aria-checked="${k === filter}" data-filter="${k}">${l}</button>`).join('')}
    </div>
    <div id="bossList">${listHtml(filter)}</div>
  </div>`;
  return {
    title: 'Bosses',
    html,
    mount(root) {
      root.querySelector('.seg').addEventListener('click', (e) => {
        const b = e.target.closest('[data-filter]');
        if (!b) return;
        filter = b.dataset.filter;
        S.storage.set(FKEY, filter);
        root.querySelectorAll('[data-filter]').forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', String(on)); });
        root.querySelector('#bossList').innerHTML = listHtml(filter);
      });
      return {
        update() {
          root.querySelector('#bossHead').innerHTML = head();
          root.querySelectorAll('[data-act-count]').forEach((el) => {
            const v = el.dataset.actCount;
            const n = v === 'null' ? null : Number(v);
            const list = all.filter((b) => b.act === n);
            el.textContent = `${S.countDone(list)} / ${list.length}`;
          });
        },
      };
    },
  };
}
