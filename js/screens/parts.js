// Pieces shared by several screens
import { conflicts, visitProblem } from '../checks.js';
import { html, webUrl } from '../dom.js';
import { checklists, isChecked, ltr, mapsUrl, placeQuery, progress } from '../trip.js';

export const problemText = ({ t }, problem) =>
  problem && { closed: t('closedThen', { n: problem.reason }), hours: t('notOpenThen'), unknown: t('hoursUnknown') }[problem.kind];

export function problemNote(ctx, date, item) {
  const place = ctx.places.get(item.placeId);
  const problem = place && visitProblem(place, date, item);
  const clash = item.source === 'user' && conflicts(date, ctx.trip.days.find((d) => d.date === date).items, item, ctx.trip.bookings);
  return html`${problem && html`<p class="note ${problem.kind === 'unknown' ? 'note-quiet' : 'note-bad'}">${problemText(ctx, problem)}</p>`}
    ${clash && clash.overlaps.map((o) => html`<p class="note note-bad">${ctx.t('overlapsWith', { n: `${ltr(o.start)} ${o.title}` })}</p>`)}
    ${clash && clash.flight && html`<p class="note note-bad">${ctx.t('duringFlight', { n: clash.flight.title })}</p>`}`;
}

export const directions = ({ t }, query) =>
  html`<a class="btn" href="${mapsUrl(query)}" target="_blank" rel="noopener">${t('directions')}</a>`;
export const taxiButton = ({ t }, target) =>
  html`<button class="btn" data-act="taxi" data-kind="${target.kind}" data-id="${target.id}">${t('taxiCard')}</button>`;

export function sourceList({ t, f }, sources) {
  const links = sources.filter((s) => webUrl(s.url));
  if (!links.length) return null;
  return html`<details class="sources"><summary>${t('sources')}</summary><ul>${links.map((s) => html`
    <li><a href="${s.url}" target="_blank" rel="noopener">${new URL(s.url).hostname.replace(/^www\./, '')}</a> <small>${t('checkedOn', { n: f.shortDate(s.checkedOn) })}</small></li>`)}</ul></details>`;
}

export const backTitle = ({ t, link }, title) =>
  html`<div class="sub-head"><a class="round" href="${link('more')}" aria-label="${t('more')}">‹</a><h2>${title}</h2></div>`;

export const progressBar = ({ t }, { done, total }) =>
  html`<div class="progress"><progress max="${total}" value="${done}"></progress><small>${t('doneOf', { n: done, total })}</small></div>`;

export const checkRows = (ctx, items) => html`<ul class="checks">${items.map((i) => html`
  <li><label><input type="checkbox" data-check="${i.id}"${isChecked(ctx, i) && html` checked`}><span>${i.text}</span></label></li>`)}</ul>`;

// The list for a flight that leaves within three days
export function dueFlight(ctx) {
  const limit = new Date(ctx.now.getTime() + 3 * 864e5);
  const until = `${limit.getFullYear()}-${String(limit.getMonth() + 1).padStart(2, '0')}-${String(limit.getDate()).padStart(2, '0')}`;
  const moment = `${ctx.today}T${ctx.time}`;
  return checklists(ctx, 'preflight')
    .map((list) => ({ list, flight: ctx.bookings.get(list.bookingId) }))
    .find(({ flight }) => flight && flight.start > moment && flight.start.slice(0, 10) <= until);
}

export const progressCard = (ctx, sub, title, lists) => {
  const p = progress(ctx, lists);
  return p.done < p.total && html`<a class="card link-card" href="${ctx.link(`more/${sub}`)}"><h3>${title}</h3>${progressBar(ctx, p)}</a>`;
};

export function placeDialog(ctx, place) {
  const { t, f } = ctx;
  const visits = ctx.visits.get(place.id) || [];
  const found = place.verification && place.verification.status === 'confirmed';
  const row = (label, value) => html`<dt>${label}</dt><dd>${value}</dd>`;
  return html`
    <h2>${place.names.ui}</h2>
    ${place.coords && html`<p class="local"><bdi>${place.names.local || place.names.en}</bdi></p>`}
    ${place.description && html`<p>${place.description}</p>`}
    ${place.closures.map((c) => html`<p class="note note-bad">${t('closedThen', { n: c.reason })}: ${f.shortDate(c.from)}${c.to ? (c.to !== c.from && html` – ${f.shortDate(c.to)}`) : html` →`}</p>`)}
    <dl>
      ${row(t('hours'), place.hours || t('hoursUnknown'))}
      ${row(t('price'), place.price || t('priceUnknown'))}
      ${place.address && row(t('address'), html`<bdi>${place.address}</bdi>`)}
      ${visits.length > 0 && row(t('inPlan'), visits.map(({ index, day, item }) => html`<a class="visit" href="${ctx.link(`day/${index + 1}`)}">${f.date(day.date)}, ${ltr(item.start)}</a>`))}
    </dl>
    ${place.verification && html`<p class="note note-quiet">${found ? t('onMapOk') : t('onMapBad')}</p>`}
    ${sourceList(ctx, place.sources) || place.coords && html`<p class="note note-quiet">${t('noSources')}</p>`}
    <div class="actions">${place.coords && html`<button class="btn btn-main" data-act="add" data-place="${place.id}">${t('addToPlan')}</button>`}${directions(ctx, placeQuery(place))}${taxiButton(ctx, { kind: 'place', id: place.id })}</div>`;
}

export function taxiDialog(ctx, kind, id) {
  const place = kind === 'place' ? ctx.places.get(id) : null, booking = kind === 'booking' ? ctx.bookings.get(id) : null;
  // A hotel is usually also a place, and only the place has the local script
  const twin = booking && ctx.trip.places.find((p) => p.category === 'hotel' && p.names.en.toLowerCase().includes(booking.title.toLowerCase()));
  const p = place || twin;
  // For a place typed in by the traveller the address is all a driver needs
  const name = p ? (p.coords ? p.names.local || p.names.en : p.address) : booking.title;
  const lang = p && ctx.destinations.get(p.destinationId).languages[0];
  return html`
    <div class="taxi" dir="auto" lang="${lang}">${name}</div>
    ${p && p.names.local && html`<p class="local"><bdi>${p.names.en}</bdi></p>`}
    ${(!p || p.coords) && html`<p class="taxi-address"><bdi>${(p && p.address) || (booking && booking.address)}</bdi></p>`}
    <div class="actions">${directions(ctx, p ? placeQuery(p) : `${booking.title}, ${booking.address}`)}</div>`;
}
