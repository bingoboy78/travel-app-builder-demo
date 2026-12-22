import { km } from '../checks.js';
import { html } from '../dom.js';
import { ltr } from '../trip.js';

const chip = (name, value, label, on) => html`<button class="chip" data-filter="${name}" data-value="${value}" aria-pressed="${on ? 'true' : 'false'}">${label}</button>`;

export function placeList(ctx) {
  const { t, f, ui } = ctx, q = (ui.query || '').trim().toLowerCase();
  let list = ctx.trip.places.filter((p) => (!ui.dest || p.destinationId === ui.dest)
    && (!ui.category || p.category === ui.category)
    && (!ui.kids || p.kids)
    && (!q || [p.names.ui, p.names.en, p.names.local, p.description].some((s) => s && s.toLowerCase().includes(q))));
  if (ui.near) list = list.map((p) => ({ ...p, far: p.coords ? km(ui.near, p.coords) : Infinity })).sort((a, b) => a.far - b.far);
  if (!list.length) return html`<p class="empty">${t('nothingFound')}</p>`;
  return html`${list.map((p) => {
    const visit = ctx.visits.get(p.id)?.[0];
    return html`<button class="card place" data-act="place" data-id="${p.id}" style="--c:${ctx.colorOf(p.destinationId)}">
      <strong>${p.names.ui}</strong>
      <small>${t(`cat_${p.category}`)}${Number.isFinite(p.far) && html` · ${t('km', { n: f.number(p.far) })}`}${visit && html` · ${f.shortDate(visit.day.date)}, ${ltr(visit.item.start)}`}</small>
      <span>${p.description}</span></button>`;
  })}`;
}

export function placesScreen(ctx) {
  const { t, trip, ui } = ctx;
  const categories = [...new Set(trip.places.map((p) => p.category))];
  return html`<h2>${t('places')}</h2>
    <input type="search" data-search aria-label="${t('search')}" placeholder="${t('search')}" value="${ui.query || ''}">
    <div class="chips">${chip('dest', '', t('all'), !ui.dest)}${trip.destinations.map((d) => chip('dest', d.id, d.names.ui, ui.dest === d.id))}</div>
    <div class="chips">
      <button class="chip" data-act="near" aria-pressed="${ui.near ? 'true' : 'false'}">${t('nearMe')}</button>
      ${trip.modules.kids && chip('kids', ui.kids ? '' : '1', t('forKids'), ui.kids)}
      ${categories.map((c) => chip('category', ui.category === c ? '' : c, t(`cat_${c}`), ui.category === c))}
    </div>
    <div id="place-list">${placeList(ctx)}</div>`;
}
