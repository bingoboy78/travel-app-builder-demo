// The questionnaire for a new trip. A draft is what the form holds; toRequest() turns it into the file the generator reads.
import { languageOf } from './i18n.js';

export const STEPS = ['where', 'who', 'style', 'bookings', 'review'];
export const INTERESTS = ['sights', 'oldtown', 'food', 'museums', 'nature', 'views', 'beaches', 'parks', 'markets', 'shopping', 'shows', 'nightlife', 'active', 'science'];
export const CONSTRAINTS = ['stroller', 'lesswalk', 'wheelchair', 'nopork', 'kosher', 'shabbat', 'halal', 'vegetarian', 'glutenfree'];
export const PACES = ['relaxed', 'moderate', 'packed'];
export const BUDGETS = ['low', 'medium', 'high'];
export const BOOKING_TYPES = ['flight', 'hotel', 'transfer', 'ticket'];

const DRAFTS = 'trip-drafts';
export function loadDrafts() {
  try { return JSON.parse(localStorage.getItem(DRAFTS)) || {}; } catch { return {}; }
}
export function saveDrafts(drafts) {
  try { localStorage.setItem(DRAFTS, JSON.stringify(drafts)); return true; } catch { return false; }
}

// Citizenship and currency are asked once: the next questionnaire starts with the last answers
export function newDraft(locale, last) {
  return {
    id: `trip-${Date.now().toString(36)}`, uiLocale: last?.uiLocale || languageOf(locale), homeCurrency: last?.homeCurrency || '', citizenship: last?.citizenship || [],
    destinations: [], pending: '', dateFrom: '', dateTo: '', adults: 2, childrenAges: [], pace: 'moderate', budget: 'medium',
    interests: [], interestsText: '', constraints: [], constraintsText: '', bookings: [],
  };
}

// A destination typed but not added yet must not get lost
export function addPending(draft) {
  const name = draft.pending.trim();
  draft.pending = '';
  if (name && !draft.destinations.some((d) => d.toLowerCase() === name.toLowerCase())) draft.destinations.push(name);
}

const lines = (text) => text.split(/[\n;,]/).map((s) => s.trim()).filter(Boolean);

export function toRequest(draft, t, today) {
  return {
    tripId: draft.id, today, uiLocale: draft.uiLocale, homeCurrency: draft.homeCurrency, citizenship: draft.citizenship,
    destinations: draft.destinations, dateFrom: draft.dateFrom, dateTo: draft.dateTo,
    profile: {
      adults: draft.adults, childrenAges: draft.childrenAges, pace: draft.pace, budget: draft.budget,
      interests: [...draft.interests.map((i) => t(`int_${i}`)), ...lines(draft.interestsText)],
      constraints: [...draft.constraints.map((c) => t(`con_${c}`)), ...lines(draft.constraintsText)],
    },
    bookings: [...draft.bookings].sort((a, b) => a.start.localeCompare(b.start)),
  };
}

const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const nightsBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);

export function bookingProblem(b) {
  if (!b.end) return b.type === 'flight' || b.type === 'hotel' ? 'bkNoEnd' : null;
  // Local times: a flight across the date line lands "before" it took off, but never by more than a day
  const travels = b.type === 'flight' || b.type === 'transfer';
  return (travels ? b.end.slice(0, 10) < addDays(b.start.slice(0, 10), -1) : b.end <= b.start) ? 'bkEndFirst' : null;
}

// Stretches of nights with no hotel and no overnight flight, as [first evening, last morning]
export function openNights({ dateFrom, dateTo, bookings }) {
  const spans = [];
  for (let night = dateFrom; night < dateTo; night = addDays(night, 1)) {
    const covered = bookings.some((b) => (b.type === 'hotel' || b.type === 'flight' || b.type === 'transfer') && b.end && b.start.slice(0, 10) <= night && b.end.slice(0, 10) > night);
    // Leaving at two in the morning needs no bed either
    const morning = addDays(night, 1), last = spans.at(-1);
    if (covered || bookings.some((b) => b.type === 'flight' && b.start >= `${morning}T00:00` && b.start < `${morning}T05:00`)) continue;
    if (last && last[1] === night) last[1] = morning; else spans.push([night, morning]);
  }
  return spans;
}

// Works on a draft and on a finished request. error = the generator cannot start; note = worth a look.
export function requestProblems(r, today) {
  const list = [], error = (key, step, values) => list.push({ level: 'error', key, step, values }), note = (key, step, values) => list.push({ level: 'note', key, step, values });
  const { adults, childrenAges } = r.profile || r;
  if (!r.destinations.length) error('noDestination', 'where');
  const dated = r.dateFrom && r.dateTo;
  if (!dated) error('noDates', 'where');
  else if (r.dateTo < r.dateFrom) error('datesReversed', 'where');
  else if (r.dateFrom < today) error('datesPast', 'where');
  if (!(adults >= 1)) error('noAdults', 'who');
  if (childrenAges.some((a) => !Number.isInteger(a))) error('noAge', 'who');
  if (!r.citizenship.length) error('noCitizenship', 'who');
  if (!r.homeCurrency) error('noCurrency', 'who');
  for (const b of r.bookings) {
    const problem = bookingProblem(b);
    if (problem) error(problem, 'bookings', { n: b.title });
    if (dated && (b.start.slice(0, 10) < r.dateFrom || b.start.slice(0, 10) > r.dateTo)) error('bkOutside', 'bookings', { n: b.title });
  }
  if (dated && r.dateFrom <= r.dateTo) {
    if (!r.bookings.some((b) => b.type === 'flight' || b.type === 'transfer')) note('noTravel', 'bookings');
    for (const [from, to] of openNights(r)) note('openNights', 'bookings', { from, to });
    const hotels = r.bookings.filter((b) => b.type === 'hotel' && b.end).sort((a, b) => a.start.localeCompare(b.start));
    hotels.forEach((h, i) => { if (i && h.start.slice(0, 10) < hotels[i - 1].end.slice(0, 10)) note('twoHotels', 'bookings', { a: hotels[i - 1].title, b: h.title }); });
  }
  return list;
}
