import * as S from '../store.js';
import { esc, thumb, badge, doneToggle, glyph, divider, row } from '../ui.js';

const COLOR_WORD = { red: 'Red tool (attack)', blue: 'Blue tool (helps you)', yellow: 'Yellow tool (explore)' };

function fact(label, value) {
  if (!value) return '';
  return `<div class="fact"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
}

export default function detail({ type, id }) {
  if (type === 'area') { location.replace(`#/area/${encodeURIComponent(id)}`); return { title: 'Area', html: '' }; }
  const it = S.get(type, id);
  if (!it) {
    return {
      title: 'Not found',
      html: `<div class="page"><div class="note frame"><p>I can't find that entry in the guide. It may have been renamed.</p>
        <p><a class="btn" href="#/search">Search the guide</a></p></div></div>`,
    };
  }
  const t = S.TYPES[type];
  const areaLink = it.area ? `<a class="area-link" href="#/area/${encodeURIComponent(it.area)}">${glyph('area')}<span>${esc(S.areaName(it.area))}</span></a>` : '';
  const stepBosses = type === 'step' ? it.bosses.map((b) => S.get('boss', b)).filter(Boolean) : [];
  const facts = [
    type === 'step' ? fact('What to do', it.text) : '',
    fact(type === 'boss' ? 'How to find the arena' : 'Where to find it', it.where),
    fact('How to win', it.tips),
    fact('What it does', it.effect),
    fact('Reward', it.reward),
    fact('Sells', it.sells),
    fact('Who asks', it.giver),
    fact('Cost', it.cost),
    fact('Tool type', COLOR_WORD[it.color] || ''),
    fact('Kind', type === 'station' ? ({ bellway: 'Bellway (bell beast travel)', ventrica: 'Ventrica (tube travel)' }[it.kind] || it.kind) : it.kind),
    fact('Good to know', it.note),
    fact('You get', it.unlocks),
  ].join('');

  const html = `<div class="page detail">
    <figure class="hero-pic frame">${thumb(it, 'pic', 640)}</figure>
    <div class="detail-head">
      ${badge(type)}
      <h1 class="h1">${esc(it.name)}</h1>
      <p class="detail-where">${areaLink}${it.act ? `<span class="act-tag">Act ${it.act}</span>` : ''}</p>
      ${type === 'boss' && it.required ? `<p class="story">You must beat this boss to finish Act ${it.act || 'its'} story.</p>` : ''}
    </div>
    ${doneToggle(it)}
    ${divider()}
    ${facts ? `<dl class="facts">${facts}</dl>` : '<p class="empty">No notes on this one yet.</p>'}
    ${stepBosses.length ? `<h2 class="h2">Bosses in this step</h2><ul class="rows">${stepBosses.map((b) => row(b)).join('')}</ul>` : ''}
    ${it.verified === false ? '<p class="unverified">Not checked yet: this note may be a little off. The wiki page has the full details.</p>' : ''}
    <div class="actions">
      ${it.wiki ? `<a class="btn" href="${esc(it.wiki)}" target="_blank" rel="noopener noreferrer">${glyph('link')}<span>Open wiki page</span></a>` : ''}
      ${it.guide ? `<a class="btn" href="${esc(it.guide)}" target="_blank" rel="noopener noreferrer">${glyph('step')}<span>Walkthrough</span></a>` : ''}
      ${it.area && S.area(it.area) ? `<a class="btn btn-ghost" href="#/map?area=${encodeURIComponent(it.area)}">${glyph('pin')}<span>Show on map</span></a>` : ''}
    </div>
  </div>`;
  return { title: t.label, html };
}
