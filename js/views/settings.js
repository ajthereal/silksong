import * as S from '../store.js';
import { statusText, syncUrl, setSyncUrl, flush, queue, enqueue } from '../sync.js';
import { esc, toast, glyph, divider } from '../ui.js';
import { openPlacePicker } from './picker.js';
import { VERSION } from '../version.js';

export default function settings() {
  const s = statusText();
  const counts = ['boss', 'area', 'bench', 'tool', 'flea', 'quest', 'step'].map((t) => `${S.all(t).length} ${S.TYPES[t].plural.toLowerCase()}`).join(', ');
  const place = () => `${esc(S.areaName(S.currentArea()))}, Act ${S.currentAct()}`;
  const html = `<div class="page settings">
    <section class="block">
      <h2 class="h2">Where you are</h2>
      <button type="button" class="setting-row frame" id="place">
        <span class="setting-main" id="placeText">${place()}</span><span class="here-change">Change</span>
      </button>
    </section>

    <section class="block">
      <h2 class="h2">Google Sheet sync</h2>
      <p class="sync-line" data-sync-tone="${s.tone}"><span class="sync-dot" aria-hidden="true"></span><span data-sync-status>${esc(s.text)}</span></p>
      <p class="lede small" id="queued">${queueText()}</p>
      <button type="button" class="btn btn-wide" id="syncNow">${glyph('sync')}<span>Sync now</span></button>
      <form id="urlForm" class="field">
        <label for="syncUrl">Sync link</label>
        <input id="syncUrl" type="url" inputmode="url" value="${esc(syncUrl())}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" autocapitalize="off" spellcheck="false">
        <button type="submit" class="btn btn-small">Save link</button>
      </form>
      <p class="lede small">Your ticks always save on this phone first, even with no internet. Sync sends them to Dad's Google Sheet as a backup.</p>
    </section>

    ${divider()}

    <section class="block">
      <h2 class="h2">Start again</h2>
      <p class="lede small">This clears every tick on this phone. The Google Sheet keeps its history.</p>
      <button type="button" class="btn btn-danger btn-wide" id="reset">Reset all my progress</button>
    </section>

    <section class="block about">
      <p>Silksong Guide, version ${esc(VERSION)}</p>
      <p class="small">Guide data: ${esc(counts)}.</p>
      ${S.loadErrors.length ? `<p class="small warn">Some guide files didn't load: ${esc(S.loadErrors.join(', '))}.</p>` : ''}
      <p class="small">Made for Jayden. Pictures and facts link to the Hollow Knight Wiki and other guides. This app is a fan guide and is not made by Team Cherry.</p>
    </section>
  </div>`;

  function queueText() {
    const n = queue().length;
    return n ? `${n} tick${n === 1 ? '' : 's'} waiting to be sent.` : 'Nothing waiting to be sent.';
  }

  return {
    title: 'Settings',
    html,
    mount(root) {
      const refresh = () => { root.querySelector('#queued').textContent = queueText(); };
      root.querySelector('#place').addEventListener('click', openPlacePicker);
      root.querySelector('#syncNow').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        if (!syncUrl()) { toast('Add a sync link first'); return; }
        btn.disabled = true;
        btn.querySelector('span').textContent = 'Syncing…';
        const ok = await flush();
        btn.disabled = false;
        btn.querySelector('span').textContent = 'Sync now';
        refresh();
        toast(ok ? 'Synced' : statusText().text);
      });
      root.querySelector('#urlForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const v = root.querySelector('#syncUrl').value.trim();
        if (v && !/^https:\/\//i.test(v)) { toast('The link should start with https://'); return; }
        setSyncUrl(v);
        toast(v ? 'Sync link saved' : 'Sync link removed');
        if (v) flush().then(refresh);
      });
      root.querySelector('#reset').addEventListener('click', () => {
        if (!confirm('Clear every tick on this phone? This cannot be undone here.')) return;
        // Tell the sheet too, so an empty phone doesn't copy the old ticks back.
        for (const key of Object.keys(S.progressSnapshot())) {
          const [type, ...rest] = key.split(':');
          enqueue(S.get(type, rest.join(':')) || { key, name: key, type }, false);
        }
        S.resetProgress();
        toast('Progress cleared');
      });
      return {
        update() {
          root.querySelector('#placeText').innerHTML = place();
          refresh();
        },
      };
    },
  };
}
