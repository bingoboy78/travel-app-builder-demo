// The traveller's changes to the route. They are kept apart from the trip document:
//   items:  { [item id]: { date, item } for a changed or added stop, null for a removed one }
//   places: places typed in by the traveller
// Dropping an entry brings the original stop back.
import { conflicts, visitProblem } from './checks.js';

export const noEdits = () => ({ items: {}, places: [] });
export const hasEdits = (edits) => Object.keys(edits.items).length > 0;

export function applyEdits(trip, edits) {
  if (!edits || !hasEdits(edits)) return trip;
  const changed = Object.values(edits.items).filter(Boolean);
  const days = trip.days.map((day) => {
    const added = changed.filter((c) => c.date === day.date).map((c) => c.item);
    const kept = day.items.filter((i) => !Object.hasOwn(edits.items, i.id));
    if (!added.length && kept.length === day.items.length) return day;
    return { ...day, items: [...kept, ...added].sort((a, b) => a.start.localeCompare(b.start)) };
  });
  return { ...trip, days, places: [...trip.places, ...edits.places] };
}

// Original stops of a day that the traveller removed
export const removedOn = (original, edits, date) =>
  original.days.find((d) => d.date === date).items.filter((i) => edits.items[i.id] === null);

const CATEGORY = { food: 'food', shopping: 'shopping', transport: 'transport' };

// values: what the form holds. current: the stop being changed, or null for a new one
export function saveItem(ctx, edits, values, current) {
  const stamp = Date.now().toString(36);
  let { placeId } = values;
  const places = [...edits.places];
  if (values.address) {
    placeId = `up-${stamp}`;
    const day = ctx.trip.days.find((d) => d.date === values.date);
    places.push({
      id: placeId, destinationId: day.destinationId || ctx.trip.destinations[0].id,
      names: { ui: values.title, en: values.title, local: null }, address: values.address, category: CATEGORY[values.type] || 'sight',
      coords: null, hours: null, openHours: null, closures: [], price: null, indoor: false, kids: true, description: '', sources: [], verification: null,
    });
  }
  const item = {
    ...(current || { id: `u-${stamp}`, bookingId: null, status: 'planned', alternatives: [] }),
    start: values.start, end: values.end || null, type: values.type, title: values.title, notes: values.notes, placeId: placeId || null,
    source: 'user', locked: true,
  };
  return prune({ items: { ...edits.items, [item.id]: { date: values.date, item } }, places });
}

export function removeItem(original, edits, id) {
  const items = { ...edits.items };
  if (original.days.some((d) => d.items.some((i) => i.id === id))) items[id] = null;
  else delete items[id];
  return prune({ ...edits, items });
}

export function restoreItem(edits, id) {
  const items = { ...edits.items };
  delete items[id];
  return prune({ ...edits, items });
}

// A pinned stop stays the generator's, but a new generation may not replace it
export function togglePin(original, edits, date, item) {
  const pinned = { ...item, locked: !item.locked };
  const before = original.days.find((d) => d.date === date)?.items.find((i) => i.id === item.id);
  if (before && before.locked === pinned.locked) return restoreItem(edits, item.id);
  return { ...edits, items: { ...edits.items, [item.id]: { date, item: pinned } } };
}

const prune = (edits) => {
  const used = new Set(Object.values(edits.items).map((c) => c?.item.placeId));
  return { ...edits, places: edits.places.filter((p) => used.has(p.id)) };
};

// Nobody goes sightseeing right before a departure or straight after landing
const shift = (moment, hours) => new Date(Date.parse(`${moment}Z`) + hours * 3600e3).toISOString().slice(0, 16);
const withAirportTime = (b) => (b.type === 'flight' && b.end ? { ...b, start: shift(b.start, -3), end: shift(b.end, 2) } : b);

// First free hour of the day between 10:00 and 21:00 when the place is open
export function freeSlot(ctx, date, place, type = 'activity') {
  const day = ctx.trip.days.find((d) => d.date === date);
  const bookings = ctx.trip.bookings.map(withAirportTime);
  const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  for (let m = 600; m <= 1260; m += 15) {
    const item = { id: null, type, start: clock(m), end: clock(m + 60) };
    const { overlaps, flight } = conflicts(date, day.items, item, bookings);
    const problem = place && visitProblem(place, date, item);
    if (!overlaps.length && !flight && (!problem || problem.kind === 'unknown')) return { start: item.start, end: item.end };
  }
  return null;
}
