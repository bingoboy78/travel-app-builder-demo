// Turns a trip document and the traveller's own data into what the screens need. No DOM here, so tests can render any trip.
import { applyEdits } from './edit.js';
import { directionOf, languageOf, translator } from './i18n.js';

const pad = (n) => String(n).padStart(2, '0');
export const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const localTime = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const byId = (list) => new Map(list.map((x) => [x.id, x]));

// Bidi isolation: "10:00–11:00" and prices keep their order inside Hebrew text
// "From → to" that points the way the page reads; names keep their own direction
export const fromTo = (t, { from, to }) => `\u2068${from}\u2069 ${t('fromTo')} \u2068${to}\u2069`;
export const ltr = (text) => `\u2066${text}\u2069`;

export function formats(locale) {
  const day = (options) => {
    const f = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options });
    return (date) => f.format(new Date(`${date.slice(0, 10)}T00:00:00Z`));
  };
  return {
    date: day({ weekday: 'short', day: 'numeric', month: 'long' }),
    shortDate: day({ day: 'numeric', month: 'short' }),
    fullDate: day({ day: 'numeric', month: 'long', year: 'numeric' }),
    money: (n, currency) => new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'code', maximumFractionDigits: 2 }).format(n),
    number: (n, digits = 1) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n),
    country: (code) => new Intl.DisplayNames(locale, { type: 'region' }).of(code),
  };
}

// Black or white text, whichever reads better on a colour that came from the data
export function inkOn(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.225 ? '#1F2937' : '#FFFFFF';
}

const TRAVEL = '#455A64';

export function buildContext({ trip: original, state, live = {}, now = new Date(), ui = {} }) {
  const trip = applyEdits(original, state.edits);
  const places = byId(trip.places), bookings = byId(trip.bookings), destinations = byId(trip.destinations);
  const today = localDate(now);
  const visits = new Map();
  trip.days.forEach((day, index) => day.items.forEach((item) => {
    if (item.placeId) visits.set(item.placeId, [...(visits.get(item.placeId) || []), { index, day, item }]);
  }));
  const colorOf = (destinationId) => {
    const color = destinations.get(destinationId)?.color;
    return /^#[0-9a-f]{6}$/i.test(color || '') ? color : TRAVEL;
  };
  return {
    original, trip, state, live, now, ui, places, bookings, destinations, visits, today, colorOf,
    time: localTime(now),
    todayIndex: trip.days.findIndex((d) => d.date === today),
    phase: today < trip.dateFrom ? 'before' : today > trip.dateTo ? 'after' : 'during',
    lang: languageOf(trip.uiLocale),
    dir: directionOf(trip.uiLocale),
    t: translator(trip.uiLocale),
    f: formats(trip.uiLocale),
    link: (path) => `#/${trip.id}/${path}`,
  };
}

export const itemTime = (item) => ltr(item.end ? `${item.start}–${item.end}` : item.start);
export const ICONS = { activity: '🎯', food: '🍽️', shopping: '🛍️', transport: '🚇', flight: '✈️', hotel: '🏨', rest: '😌', transfer: '🚕', ticket: '🎟️' };

// Name and address find the right entrance more often than the generator's coordinates do
export const mapsUrl = (query) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
export const placeQuery = (place) => (!place.coords ? place.address : [place.names.en, place.address].filter(Boolean).join(', '));

// Where an item takes you: a place, else the booking's address
export function targetOf(ctx, item) {
  const place = ctx.places.get(item.placeId), booking = ctx.bookings.get(item.bookingId);
  if (place) return { kind: 'place', id: place.id, query: placeQuery(place) };
  if (booking?.address) return { kind: 'booking', id: booking.id, query: `${booking.title}, ${booking.address}` };
  return null;
}

export function nowAndNext(ctx) {
  const day = ctx.trip.days[ctx.todayIndex];
  if (!day) return null;
  const items = [...day.items].sort((a, b) => a.start.localeCompare(b.start));
  const started = items.filter((i) => i.start <= ctx.time).at(-1);
  const current = started && (!started.end || started.end > ctx.time) ? started : null;
  const next = items.find((i) => i.start > ctx.time);
  if (next) return { current, next, nextIndex: ctx.todayIndex };
  const tomorrow = ctx.trip.days[ctx.todayIndex + 1]?.items[0];
  return { current, next: tomorrow, nextIndex: ctx.todayIndex + 1, tomorrow: Boolean(tomorrow) };
}

export const checklists = (ctx, kind) => ctx.trip.checklists.filter((c) => c.kind === kind && c.items.length);
export const isChecked = (ctx, item) => ctx.state.checks[item.id] ?? item.checked;
export const progress = (ctx, lists) => {
  const items = lists.flatMap((c) => c.items);
  return { done: items.filter((i) => isChecked(ctx, i)).length, total: items.length };
};

// Who pays whom. Works per currency, or in one currency when every amount could be converted.
export function settle(expenses, people) {
  const balance = people.map(() => 0);
  for (const { amount, payer } of expenses) {
    balance[payer] += amount;
    people.forEach((_, i) => { balance[i] -= amount / people.length; });
  }
  const debts = [];
  for (;;) {
    const from = balance.indexOf(Math.min(...balance)), to = balance.indexOf(Math.max(...balance));
    const amount = Math.min(-balance[from], balance[to]);
    if (!(amount >= 0.01)) return debts;
    debts.push({ from, to, amount });
    balance[from] += amount;
    balance[to] -= amount;
  }
}
