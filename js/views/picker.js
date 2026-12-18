// Sheet to choose where the player is and which act.
import { db, currentArea, currentAct, setPlace } from '../store.js';
import { openSheet, closeSheet, esc, toast } from '../ui.js';

export function openPlacePicker() {
  const here = currentArea();
  const act = currentAct();
  const byAct = [1, 2, 3, null].map((n) => ({ n, list: db.areas.filter((a) => a.act === n).sort((a, b) => a.name.localeCompare(b.name)) })).filter((g) => g.list.length);
  const html = `
    <h2 class="sheet-title">Where are you?</h2>
    <p class="sheet-sub">Pick your act, then tap the area you are in.</p>
    <div class="seg" role="radiogroup" aria-label="Act">
      ${[1, 2, 3].map((n) => `<button type="button" class="seg-btn${n === act ? ' is-on' : ''}" role="radio" aria-checked="${n === act}" data-act="${n}">Act ${n}</button>`).join('')}
    </div>
    ${byAct.length ? byAct.map((g) => `
      <h3 class="sheet-h">${g.n ? `Act ${g.n} areas` : 'Other areas'}</h3>
      <ul class="pick-list">
        ${g.list.map((a) => `<li><button type="button" class="pick${a.id === here ? ' is-on' : ''}" data-area="${esc(a.id)}">
          <span class="pick-dia" aria-hidden="true"></span><span>${esc(a.name)}</span></button></li>`).join('')}
      </ul>`).join('') : '<p class="empty">No areas in the guide data yet.</p>'}
  `;
  const sheet = openSheet(html, { label: 'Choose where you are' });
  sheet.addEventListener('click', (e) => {
    const actBtn = e.target.closest('[data-act]');
    if (actBtn) {
      const n = Number(actBtn.dataset.act);
      setPlace(null, n);
      sheet.querySelectorAll('[data-act]').forEach((b) => { const on = b === actBtn; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
      return;
    }
    const areaBtn = e.target.closest('button[data-area]');
    if (areaBtn) {
      const a = db.areaById.get(areaBtn.dataset.area);
      const actNow = Number(sheet.querySelector('.seg-btn.is-on')?.dataset.act) || currentAct();
      setPlace(areaBtn.dataset.area, Math.max(actNow, 1));
      closeSheet();
      toast(`You are in ${a ? a.name : 'that area'} now`);
    }
  });
}
