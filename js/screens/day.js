import { html } from '../dom.js';
import { hasEdits, removedOn } from '../edit.js';
import { weatherIcon } from '../live.js';
import { ICONS, inkOn, itemTime, ltr, targetOf } from '../trip.js';
import { directions, problemNote, taxiButton } from './parts.js';

function allDays(ctx) {
  const { t, f, trip } = ctx;
  return html`<h2>${t('allDays')}</h2><ol class="days">${trip.days.map((day, i) => html`
    <li><a class="card link-card accent" style="--c:${ctx.colorOf(day.destinationId)}" href="${ctx.link(`day/${i + 1}`)}"${i === ctx.todayIndex && html` aria-current="date"`}>
      <small>${t('dayN', { n: i + 1 })} · ${f.date(day.date)}</small><strong>${day.title}</strong></a></li>`)}</ol>
    ${ctx.state.edits && hasEdits(ctx.state.edits) && html`<button class="btn" data-act="ask-reset">${t('resetRoute')}</button>`}`;
}

function itemCard(ctx, day, item) {
  const { t, f } = ctx;
  const target = targetOf(ctx, item), booking = ctx.bookings.get(item.bookingId);
  const arrives = item.type === 'flight' && booking?.end;
  return html`<li class="stop">
    <div class="stop-time"><time>${itemTime(item)}</time><span aria-hidden="true">${ICONS[item.type]}</span>
      ${item.source !== 'booking' && html`<button class="round" data-act="edit" data-id="${item.id}" aria-label="${t('edit')}: ${item.title}">✎</button>`}</div>
    <article class="card">
      <h3>${item.title}</h3>
      ${(item.status === 'optional' || booking || item.source === 'user' || item.locked) && html`<p class="badges">${item.source === 'user' ? html`<span>${t('yours')}</span>` : item.locked && !booking && html`<span>📌 ${t('pinned')}</span>`}${item.status === 'optional' && html`<span>${t('optional')}</span>`}${booking && html`<span>${t('booked')}</span>`}</p>`}
      ${item.notes && html`<p>${item.notes}</p>`}
      ${arrives && html`<p>${t('arrival')}: ${booking.end.slice(0, 10) !== day.date && html`${f.shortDate(booking.end)}, `}${ltr(booking.end.slice(11))}, <bdi>${booking.to}</bdi></p>`}
      ${problemNote(ctx, day.date, item)}
      ${item.alternatives.length > 0 && html`<p><small>${t('alternatives')}: ${item.alternatives.map((a, i) => html`${i > 0 && ', '}${a.placeId ? html`<button class="inline" data-act="place" data-id="${a.placeId}">${a.title}</button>` : a.title}`)}</small></p>`}
      ${target && html`<div class="actions">
        ${item.placeId && html`<button class="btn" data-act="place" data-id="${item.placeId}">${t('details')}</button>`}
        ${directions(ctx, target.query)}${taxiButton(ctx, target)}</div>`}
    </article></li>`;
}

export function dayScreen(ctx, arg) {
  const { t, f, trip } = ctx;
  if (arg === 'all') return allDays(ctx);
  const index = Math.min(Math.max(arg ? Number(arg) - 1 || 0 : ctx.todayIndex, 0), trip.days.length - 1);
  const day = trip.days[index], color = ctx.colorOf(day.destinationId);
  const hotel = ctx.bookings.get(day.lodgingBookingId);
  const w = ctx.live.weather?.days[day.destinationId]?.[day.date];
  // The last night of the trip needs no bed, and neither does a night in the air
  const flying = day.items.some((i) => i.type === 'flight' && !i.end && ctx.bookings.get(i.bookingId)?.end?.slice(0, 10) > day.date);
  const needsBed = !hotel && index < trip.days.length - 1 && !flying;
  const notes = ctx.state.notes[day.date] || [];
  const removed = ctx.state.edits ? removedOn(ctx.original, ctx.state.edits, day.date) : [];
  const step = (i, label, sign) => (trip.days[i] ? html`<a class="round" href="${ctx.link(`day/${i + 1}`)}" aria-label="${label}">${sign}</a>` : html`<span class="round" aria-hidden="true" hidden></span>`);
  return html`
    <header class="day-head" style="background:${color};color:${inkOn(color)}">
      <div class="day-nav">${step(index - 1, t('prevDay'), '‹')}<a href="${ctx.link('day/all')}">${t('dayOf', { n: index + 1, total: trip.days.length })}</a>${step(index + 1, t('nextDay'), '›')}</div>
      <p>${f.date(day.date)}${day.destinationId && html` · ${ctx.destinations.get(day.destinationId).names.ui}`}${w && html` · ${weatherIcon(w.code)} ${ltr(`${w.max}°/${w.min}°`)}`}</p>
      <h2>${day.title}</h2>
      ${hotel && html`<p>🏨 <bdi>${hotel.title}</bdi></p>`}${needsBed && html`<p>🏨 ${t('noLodging')}</p>`}
      <div class="actions">
        ${hotel?.address && taxiButton(ctx, { kind: 'booking', id: hotel.id })}
        ${day.items.some((i) => i.placeId) && html`<a class="btn" href="${ctx.link(`map/day-${index + 1}`)}">${t('dayMap')}</a>`}
        ${trip.transfers.some((x) => x.date === day.date) && html`<a class="btn" href="${ctx.link('more/transfers')}">${t('howToGet')}</a>`}
        <button class="btn" data-act="share-day" data-index="${index}">${t('share')}</button>
      </div>
    </header>
    <ol class="timeline" style="--c:${color}">${day.items.map((item) => itemCard(ctx, day, item))}</ol>
    <button class="btn btn-main" data-act="add" data-date="${day.date}">+ ${t('addStop')}</button>
    ${removed.length > 0 && html`<section class="card"><h3>${t('removedStops')}</h3><ul class="notes">${removed.map((i) => html`<li><span>${ltr(i.start)} ${i.title}</span><button class="inline" data-act="restore" data-id="${i.id}">${t('restore')}</button></li>`)}</ul></section>`}
    <section class="card"><h3>${t('notes')}</h3>
      <ul class="notes">${notes.map((note, i) => html`<li><span dir="auto">${note}</span><button class="inline" data-act="del-note" data-date="${day.date}" data-index="${i}">${t('remove')}</button></li>`)}</ul>
      <form data-form="note" data-date="${day.date}" class="row"><input name="text" required maxlength="500" aria-label="${t('notes')}" placeholder="${t('notePlaceholder')}"><button class="btn btn-main">${t('add')}</button></form>
    </section>`;
}

export const dayAsText = (ctx, index) => {
  const day = ctx.trip.days[index];
  return [`${ctx.t('dayN', { n: index + 1 })}, ${ctx.f.date(day.date)}: ${day.title}`, ...day.items.map((i) => `${i.start} ${i.title}`)].join('\n');
};
