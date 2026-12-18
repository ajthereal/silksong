import * as S from '../store.js';
import { esc, tickBox, empty } from '../ui.js';

const AKEY = 'ss.walkAct';

function stepHtml(st, num) {
  const on = S.isDone(st.key);
  const bosses = st.bosses.map((id) => S.get('boss', id)).filter(Boolean);
  return `<article class="page-step${on ? ' row-done' : ''}" data-row id="step-${esc(st.id)}" data-step="${esc(st.key)}">
    <div class="step-head">
      <span class="step-num" aria-label="Step ${num}">${num}</span>
      <div class="step-titles">
        <h2 class="step-title"><a href="#/item/step/${encodeURIComponent(st.id)}">${esc(st.title)}</a></h2>
        ${st.area ? `<a class="step-area" href="#/area/${encodeURIComponent(st.area)}">${esc(S.areaName(st.area))}</a>` : ''}
      </div>
      ${tickBox(st, { big: true })}
    </div>
    ${st.text ? `<p class="step-text">${esc(st.text)}</p>` : ''}
    ${bosses.length ? `<div class="chips">${bosses.map((b) => `<a class="chip chip-boss${S.isDone(b.key) ? ' is-done' : ''}" href="#/item/boss/${encodeURIComponent(b.id)}"><span class="chip-dia" aria-hidden="true"></span>${esc(b.name)}</a>`).join('')}</div>` : ''}
    ${st.unlocks ? `<p class="step-unlock"><span>You get</span> ${esc(st.unlocks)}</p>` : ''}
  </article>`;
}

export default function walk({ query }) {
  const steps = S.all('step');
  const actsWithSteps = [1, 2, 3];
  let act = Number(query.act) || Number(S.storage.get(AKEY)) || S.currentAct();
  if (![1, 2, 3].includes(act)) act = 1;
  const listFor = (n) => steps.filter((s) => s.act === n);
  const body = (n) => {
    const list = listFor(n);
    if (!list.length) return empty(`No steps for Act ${n} in the guide yet.`);
    return list.map((s, i) => stepHtml(s, i + 1)).join('');
  };
  const html = `<div class="page">
    <div class="seg" role="tablist" aria-label="Act">
      ${actsWithSteps.map((n) => `<button type="button" class="seg-btn${n === act ? ' is-on' : ''}" role="tab" aria-selected="${n === act}" data-act="${n}">Act ${n}</button>`).join('')}
    </div>
    <button type="button" class="btn btn-wide" id="jump">Jump to my next step</button>
    <div class="journal" id="steps">${body(act)}</div>
  </div>`;
  return {
    title: 'Walkthrough',
    html,
    mount(root) {
      root.querySelector('.seg').addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        act = Number(b.dataset.act);
        S.storage.set(AKEY, String(act));
        root.querySelectorAll('[data-act]').forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-selected', String(on)); });
        root.querySelector('#steps').innerHTML = body(act);
        history.replaceState(null, '', `#/walk?act=${act}`);
      });
      root.querySelector('#jump').addEventListener('click', () => {
        const next = listFor(act).find((s) => !S.isDone(s.key));
        if (!next) {
          const el = root.querySelector('#steps');
          el.insertAdjacentHTML('afterbegin', `<p class="note frame small-note" id="allDone">Every step in Act ${act} is done. Try the next act!</p>`);
          setTimeout(() => root.querySelector('#allDone')?.remove(), 3000);
          return;
        }
        const el = root.querySelector(`#step-${CSS.escape(next.id)}`);
        if (el) {
          const top = el.getBoundingClientRect().top + window.scrollY - 72;
          window.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
          el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
        }
      });
      return {
        update() {
          root.querySelectorAll('.chip-boss').forEach((c) => {
            const id = decodeURIComponent(c.getAttribute('href').split('/').pop());
            c.classList.toggle('is-done', S.isDone(`boss:${id}`));
          });
        },
      };
    },
  };
}
