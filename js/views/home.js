import * as S from '../store.js';
import { esc, thread, row, empty, glyph } from '../ui.js';
import { statusText } from '../sync.js';
import { openPlacePicker } from './picker.js';
import { resultsHtml } from './search.js';

function nearBosses() {
  const here = S.currentArea();
  const a = S.area(here);
  const ids = new Set([here, ...(a ? a.connects : [])]);
  return S.all('boss').filter((b) => ids.has(b.area) && !S.isDone(b.key))
    .sort((x, y) => (x.area === here ? -1 : 0) - (y.area === here ? -1 : 0) || (x.act || 9) - (y.act || 9));
}

function hereCard() {
  const items = S.hundredItems();
  const done = S.countDone(items);
  return `<button type="button" class="here frame" id="hereCard" aria-label="Change where you are">
    <span class="here-line">You are in <strong>${esc(S.areaName(S.currentArea()))}</strong>, Act ${S.currentAct()}</span>
    <span class="here-change">Change</span>
    ${thread(done, items.length, { label: false })}
    <span class="here-count">${done} of ${items.length} things on the 100% list</span>
  </button>`;
}

const TILES = [
  { href: '#/map', glyph: 'map', name: 'Map', sub: 'Every area and what is in it' },
  { href: '#/list/bosses', glyph: 'boss', name: 'Bosses', sub: 'Tick the ones you beat' },
  { href: '#/list/100', glyph: 'list', name: '100% List', sub: 'Everything to collect' },
  { href: '#/walk', glyph: 'step', name: 'Walkthrough', sub: 'Where to go next' },
];

export default function home() {
  const s = statusText();
  const showBanner = S.storage.get(S.KEYS.banner) === 'pending';
  const near = nearBosses();
  const err = S.loadErrors.length ? `<div class="note frame note-warn"><p>I couldn't load part of the guide: ${esc(S.loadErrors.join(', '))}. Check the internet and open the app again.</p></div>` : '';

  const html = `<div class="page home">
    <header class="hero">
      <a class="sync-pill" href="#/settings" data-sync-tone="${s.tone}"><span class="sync-dot" aria-hidden="true"></span><span data-sync-status>${esc(s.text)}</span></a>
      <h1 class="wordmark" aria-label="Silksong Guide">
        <span class="wm-top">Silksong</span>
        <span class="wm-bottom">Guide</span>
        <svg class="wm-needle" viewBox="0 0 340 60" aria-hidden="true">
          <path class="wm-thread" d="M6 40c40-28 70 18 110 2s52-30 84-14 42 22 70 8"/>
          <path class="wm-needle-body" d="M196 31 330 22 334 24 330 26z"/>
          <ellipse class="wm-eye" cx="206" cy="30.4" rx="5" ry="1.6" transform="rotate(-4 206 30.4)"/>
        </svg>
      </h1>
      <a class="gear" href="#/settings" aria-label="Settings">${glyph('gear')}</a>
    </header>

    <form class="searchbox" id="homeSearch" role="search" action="#/search">
      ${glyph('search')}
      <input id="homeQ" type="search" name="q" placeholder="Find anything: bosses, benches, fleas…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="Search the guide">
    </form>
    <div id="homeResults" class="home-results" hidden></div>

    <div id="homeMain">
      ${err}
      ${showBanner ? `<div class="note frame banner" id="banner">
        <p>I've ticked the bosses you've already beaten on the way to Blasted Steps. Fix anything that's wrong.</p>
        <button type="button" class="btn btn-small" id="bannerOk">Got it</button>
      </div>` : ''}

      ${hereCard()}

      <nav class="tiles" aria-label="Sections">
        ${TILES.map((t) => `<a class="tile" href="${t.href}">
          <span class="tile-ico">${glyph(t.glyph)}</span>
          <span class="tile-name">${t.name}</span>
          <span class="tile-sub">${t.sub}</span>
        </a>`).join('')}
      </nav>

      <section class="block">
        <h2 class="h2">Bosses near you</h2>
        <p class="lede">Bosses you haven't beaten in ${esc(S.areaName(S.currentArea()))} and the areas next to it.</p>
        ${near.length ? `<ul class="rows">${near.map((b) => row(b)).join('')}</ul>` : empty('No bosses left to beat around here. Nice work!')}
      </section>
    </div>
  </div>`;

  return {
    title: 'Silksong Guide',
    html,
    mount(root) {
      const q = root.querySelector('#homeQ');
      const res = root.querySelector('#homeResults');
      const main = root.querySelector('#homeMain');
      const showResults = () => {
        const v = q.value.trim();
        res.hidden = !v; main.hidden = !!v;
        if (v) res.innerHTML = resultsHtml(v, { perType: 3, more: true });
      };
      q.addEventListener('input', showResults);
      root.querySelector('#homeSearch').addEventListener('submit', (e) => {
        e.preventDefault();
        const v = q.value.trim();
        location.hash = v ? `#/search?q=${encodeURIComponent(v)}` : '#/search';
      });
      root.addEventListener('click', (e) => {
        if (e.target.closest('#hereCard')) openPlacePicker();
        if (e.target.closest('#bannerOk')) {
          S.storage.set(S.KEYS.banner, 'seen');
          root.querySelector('#banner')?.remove();
        }
      });
      return {
        update() {
          const card = root.querySelector('#hereCard');
          if (card) card.outerHTML = hereCard();
          const near = root.querySelector('.block');
          // Re-list nearby bosses only when the place changed (keeps tick animations).
          const lede = near?.querySelector('.lede');
          if (lede && !lede.textContent.includes(S.areaName(S.currentArea()))) {
            const list = nearBosses();
            near.innerHTML = `<h2 class="h2">Bosses near you</h2>
              <p class="lede">Bosses you haven't beaten in ${esc(S.areaName(S.currentArea()))} and the areas next to it.</p>
              ${list.length ? `<ul class="rows">${list.map((b) => row(b)).join('')}</ul>` : empty('No bosses left to beat around here. Nice work!')}`;
          }
        },
      };
    },
  };
}
