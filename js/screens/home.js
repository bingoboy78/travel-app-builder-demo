import { visitProblem, minutes } from '../checks.js';
import { html } from '../dom.js';
import { weatherIcon } from '../live.js';
import { checklists, fromTo, ICONS, ltr, nowAndNext, targetOf } from '../trip.js';
import { directions, dueFlight, problemNote, progressCard, taxiButton } from './parts.js';

function countdown({ t, trip, now, phase }) {
  if (phase === 'after') return html`<section class="card hero"><h2>${trip.emoji} ${t('tripOver')}</h2></section>`;
  if (phase === 'during') return null;
  const flight = trip.bookings.filter((b) => b.type === 'flight').map((b) => b.start).sort()[0];
  const left = Math.max(0, new Date(flight && flight.startsWith(trip.dateFrom) ? flight : `${trip.dateFrom}T00:00`) - now) / 60e3;
  const parts = [[Math.floor(left / 1440), 'daysShort'], [Math.floor(left / 60) % 24, 'hoursShort'], [Math.floor(left) % 60, 'minutesShort']];
  return html`<section class="card hero"><h2>${t('untilTrip')}</h2>
    <div class="countdown">${parts.map(([n, key]) => html`<div><b>${n}</b><span>${t(key, { n })}</span></div>`)}</div></section>`;
}

function nowCard(ctx) {
  const { t, trip } = ctx, s = nowAndNext(ctx);
  if (!s) return null;
  const wait = s.next && !s.tomorrow ? minutes(s.next.start) - minutes(ctx.time) : null;
  const waitText = wait && t('inTime', { n: wait < 60 ? t('min', { n: wait }) : t('hourMin', { h: Math.floor(wait / 60), m: wait % 60 }) });
  const row = (label, item, extra) => item && html`<div class="now-row"><span class="tag">${label}</span><div><strong>${ltr(item.start)} ${item.title}</strong>${extra && html`<small>${extra}</small>`}</div></div>`;
  const target = (s.next && targetOf(ctx, s.next)) || (s.current && targetOf(ctx, s.current));
  return html`<section class="card accent" style="--c:${ctx.colorOf(trip.days[ctx.todayIndex].destinationId)}">
    <h2>${t('dayN', { n: ctx.todayIndex + 1 })}. ${trip.days[ctx.todayIndex].title}</h2>
    ${row(t('now'), s.current)}
    ${row(s.tomorrow ? t('tomorrow') : t('next'), s.next, waitText)}
    ${s.next && problemNote(ctx, trip.days[s.nextIndex].date, s.next)}
    ${!s.current && !s.next && html`<p>${t('nothingLeft')}</p>`}
    <div class="actions">${target && directions(ctx, target.query)}${target && taxiButton(ctx, target)}
      <a class="btn" href="${ctx.link(`day/${ctx.todayIndex + 1}`)}">${t('fullDay')}</a></div></section>`;
}

// Stops that are closed at the planned time, and everything the generator could not confirm
export function attention(ctx) {
  const stops = ctx.trip.days.flatMap((day, index) => day.items.flatMap((item) => {
    const place = ctx.places.get(item.placeId), problem = place && visitProblem(place, day.date, item);
    return problem && problem.kind !== 'unknown' ? [{ day, index, item, problem }] : [];
  }));
  return { stops, count: stops.length + ctx.trip.warnings.length };
}

function dayPreview(ctx, index, label) {
  const day = ctx.trip.days[index], { t, f } = ctx, rest = day.items.length - 3;
  return html`<a class="card link-card accent" style="--c:${ctx.colorOf(day.destinationId)}" href="${ctx.link(`day/${index + 1}`)}">
    <h3>${label}. ${day.title}</h3><small>${f.date(day.date)}</small>
    <ul class="mini">${day.items.slice(0, 3).map((i) => html`<li>${ICONS[i.type]} ${ltr(i.start)} ${i.title}</li>`)}</ul>
    ${rest > 0 && html`<small>${t('moreItems', { n: rest })}</small>`}</a>`;
}

function weather(ctx) {
  const { t, f, live, trip } = ctx;
  return html`<section class="card"><h3>${t('weather')}</h3>${trip.destinations.map((d) => {
    const days = trip.days.filter((x) => x.destinationId === d.id && x.date >= ctx.today)
      .map((x) => [x.date, live.weather?.days[d.id]?.[x.date]]).filter(([, w]) => w);
    return html`<div class="weather"><strong style="color:${ctx.colorOf(d.id)}">${d.names.ui}</strong>${days.length
      ? html`<div class="strip">${days.map(([date, w]) => html`<div><small>${f.shortDate(date)}</small><span>${weatherIcon(w.code)}</span><b>${ltr(`${w.max}°`)}</b><small>${ltr(`${w.min}°`)}</small>${w.rain !== null && html`<small>☔ ${w.rain}%</small>`}</div>`)}</div>`
      : html`<p>${d.climate}${ctx.phase === 'before' && html` <small>${t('forecastLater')}</small>`}</p>`}</div>`;
  })}</section>`;
}

export function homeScreen(ctx) {
  const { t, trip, link, phase } = ctx;
  const flight = dueFlight(ctx), { count } = attention(ctx);
  const soon = trip.days[ctx.todayIndex + 1]?.date;
  const transfers = phase === 'during' ? trip.transfers.filter((x) => x.date === ctx.today || x.date === soon) : [];
  return html`
    ${countdown(ctx)}
    ${nowCard(ctx)}
    ${phase !== 'after' && count > 0 && html`<a class="card link-card warn" href="${link('more/check')}"><h3>${t('toCheck')}</h3><p>${t('toCheckHint', { n: count })}</p></a>`}
    ${flight && progressCard(ctx, 'preflight', `${t('preflight')}: ${flight.flight.title}`, [flight.list])}
    ${phase === 'before' && progressCard(ctx, 'pretrip', t('pretrip'), checklists(ctx, 'pretrip'))}
    ${transfers.map((x) => html`<a class="card link-card" href="${link('more/transfers')}"><h3>${x.date === ctx.today ? t('today') : t('tomorrow')}: ${fromTo(t, x)}</h3><p>${t('howToGet')}</p></a>`)}
    ${phase === 'before' && dayPreview(ctx, 0, t('firstDay'))}
    ${phase !== 'after' && weather(ctx)}
    <nav class="tiles">
      <a href="${link('day/all')}"><span>🗓️</span>${t('allDays')}</a>
      <a href="${link('map')}"><span>🗺️</span>${t('map')}</a>
      <a href="${link('places')}"><span>📍</span>${t('places')}</a>
      <a href="${link('more/bookings')}"><span>🎫</span>${t('bookings')}</a>
    </nav>`;
}
