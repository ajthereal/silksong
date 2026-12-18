import * as S from '../store.js';
import { esc, thread, row, typeGlyph, glyph } from '../ui.js';

const OKEY = 'ss.open100';

export default function hundred() {
  const open = new Set(S.storage.json(OKEY, []));
  const sections = S.HUNDRED.map((t) => ({ type: t, items: S.all(t) }));
  const items = S.hundredItems();
  const head = () => {
    const d = S.countDone(items);
    const pct = items.length ? Math.round((d / items.length) * 100) : 0;
    return `<p class="big-count"><strong>${d}</strong> of ${items.length} done <span class="pct">${pct}%</span></p>${thread(d, items.length, { label: false })}`;
  };
  const notes = S.db.completionNotes;
  const html = `<div class="page">
    <div class="count-card frame" id="hHead">${head()}</div>
    ${notes.length ? `<details class="note frame small-note"><summary class="note-h">What counts for 100%</summary><ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}
    <div class="sections">
      ${sections.map(({ type, items: list }) => {
        const d = S.countDone(list);
        return `<details class="sec${list.length && d === list.length ? ' is-complete' : ''}" data-sec="${type}"${open.has(type) ? ' open' : ''}>
          <summary class="sec-sum"><div class="sec-grid">
            <span class="sec-ico">${typeGlyph(type)}</span>
            <span class="sec-name">${esc(S.TYPES[type].plural)}</span>
            <span class="sec-n" data-sec-count>${d} / ${list.length}</span>
            <span class="sec-chev">${glyph('chev')}</span>
            <div class="sec-bar">${thread(d, list.length, { label: false })}</div>
          </div></summary>
          ${list.length ? `<ul class="rows">${list.map((it) => row(it)).join('')}</ul>` : '<p class="empty small">None listed yet.</p>'}
        </details>`;
      }).join('')}
    </div>
  </div>`;
  return {
    title: '100% List',
    html,
    mount(root) {
      root.addEventListener('toggle', (e) => {
        const d = e.target.closest && e.target.closest('details[data-sec]');
        if (!d) return;
        if (d.open) open.add(d.dataset.sec); else open.delete(d.dataset.sec);
        S.storage.set(OKEY, JSON.stringify([...open]));
      }, true);
      return {
        update() {
          root.querySelector('#hHead').innerHTML = head();
          root.querySelectorAll('details[data-sec]').forEach((el) => {
            const list = S.all(el.dataset.sec);
            const d = S.countDone(list);
            el.querySelector('[data-sec-count]').textContent = `${d} / ${list.length}`;
            el.querySelector('.sec-bar').innerHTML = thread(d, list.length, { label: false });
            el.classList.toggle('is-complete', !!list.length && d === list.length);
          });
        },
      };
    },
  };
}
