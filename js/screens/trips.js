import { html } from '../dom.js';
import { formats } from '../trip.js';
import { draftTitle, languageOptions } from './request.js';
import { languageOf } from '../i18n.js';

export function tripsScreen(trips, drafts, t, locale) {
  const f = formats(locale), dates = (x) => x.dateFrom && x.dateTo && html`${f.shortDate(x.dateFrom)} – ${f.fullDate(x.dateTo)}`;
  const card = (href, emoji, title, note) => html`<a class="card trip-card" href="${href}"><span class="trip-emoji">${emoji}</span><span><strong dir="auto">${title}</strong><small>${note}</small></span></a>`;
  return html`
    <a class="btn btn-main" href="#/new">+ ${t('newTrip')}</a>
    ${trips.length + drafts.length === 0 && html`<p class="empty">${t('noTrips')}</p>`}
    ${drafts.map((d) => card(`#/new/${d.id}/where`, '📝', draftTitle(d, t), html`${t('draft')}${dates(d) && html` · ${dates(d)}`}`))}
    ${trips.map((trip) => card(`#/${trip.id}/home`, trip.emoji, trip.title, dates(trip)))}
    <label>${t('language')}<select data-locale>${languageOptions(languageOf(locale))}</select></label>`;
}
