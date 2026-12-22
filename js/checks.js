// Opening hours and distances. Used by the app and by src/validate.mjs, so both judge a visit the same way.
const WEEK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const weekdayOf = (date) => WEEK[new Date(`${date}T00:00:00Z`).getUTCDay()];
export const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

// Hours after midnight count towards the day they started on
export function isOpen(rows, weekday, start, end) {
  const s = minutes(start), e = end ? minutes(end) : s;
  return rows.some((r) => {
    const from = minutes(r.from), to = minutes(r.to) <= from ? minutes(r.to) + 1440 : minutes(r.to);
    return r.days.includes(weekday) && s >= from && e <= to;
  });
}

export const VISITS = ['activity', 'food', 'shopping'];

// null = nothing known against the visit
export function visitProblem(place, date, item) {
  const closure = place.closures.find((c) => date >= c.from && (!c.to || date <= c.to));
  if (closure) return { kind: 'closed', reason: closure.reason };
  if (!VISITS.includes(item.type)) return null;
  if (!place.openHours) return { kind: 'unknown' };
  return isOpen(place.openHours, weekdayOf(date), item.start, item.end) ? null : { kind: 'hours' };
}

// Straight line between two points
export function km(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// What else is going on at that time: other stops of the day, and flights (also overnight ones)
export function conflicts(date, items, item, bookings) {
  const span = (i) => { const s = minutes(i.start); return [s, Math.max(i.end ? minutes(i.end) : s, s + 1)]; };
  const [from, to] = span(item);
  return {
    overlaps: items.filter((o) => {
      const [a, b] = span(o);
      return o.id !== item.id && o.type !== 'flight' && Math.max(from, a) < Math.min(to, b);
    }),
    flight: bookings.find((b) => b.type === 'flight' && b.id !== item.bookingId && b.end
      && `${date}T${item.start}` < b.end && `${date}T${item.end || item.start}` > b.start) || null,
  };
}
