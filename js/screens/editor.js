// The form for adding or changing a stop
import { conflicts, visitProblem } from '../checks.js';
import { html } from '../dom.js';
import { freeSlot } from '../edit.js';
import { ltr } from '../trip.js';
import { problemText } from './parts.js';

const TYPES = ['activity', 'food', 'shopping', 'transport', 'rest'];
const TYPE_OF = { food: 'food', cafe: 'food', market: 'shopping', shopping: 'shopping', transport: 'transport', hotel: 'rest' };
export const typeOfPlace = (place) => TYPE_OF[place.category] || 'activity';

export const findItem = (ctx, id) => {
  for (const day of ctx.trip.days) {
    const item = day.items.find((i) => i.id === id);
    if (item) return { day, item };
  }
  return null;
};

// What speaks against this stop at this time. Nothing here blocks saving.
export function draftProblems(ctx, date, draft) {
  const { t } = ctx, day = ctx.trip.days.find((d) => d.date === date), place = ctx.places.get(draft.placeId);
  const { overlaps, flight } = conflicts(date, day.items, draft, ctx.trip.bookings);
  const problem = place && visitProblem(place, date, draft);
  return [
    ...overlaps.map((o) => ({ bad: true, text: t('overlapsWith', { n: `${ltr(o.start)} ${o.title}` }) })),
    ...(flight ? [{ bad: true, text: t('duringFlight', { n: flight.title }) }] : []),
    ...(problem ? [{ bad: problem.kind !== 'unknown', text: problemText(ctx, problem) }] : []),
  ];
}

export function readForm(form) {
  const data = new FormData(form), text = (name) => (data.get(name) || '').trim();
  const placeId = text('placeId');
  return { date: text('date'), start: text('start'), end: text('end'), type: text('type'), title: text('title'), notes: text('notes'), placeId, address: placeId ? '' : text('address') };
}

export function draftNotes(ctx, id, values) {
  if (!values.start) return html`<p class="note note-quiet">${ctx.t('noFreeHour')}</p>`;
  const list = draftProblems(ctx, values.date, { id, type: values.type, start: values.start, end: values.end >= values.start ? values.end : null, placeId: values.placeId });
  return list.map((p) => html`<p class="note ${p.bad ? 'note-bad' : 'note-quiet'}">${p.text}</p>`);
}

// open: { id } to change a stop, { date, placeId } to add one
export function editorDialog(ctx, { id, date, placeId }) {
  const { t, f, trip } = ctx, found = id && findItem(ctx, id), item = found?.item;
  const place = ctx.places.get(item ? item.placeId : placeId);
  const typed = place && !place.coords;
  const type = item?.type || (place ? typeOfPlace(place) : 'activity');
  const when = found ? found.day.date : date || firstFreeDay(ctx, place, type);
  const time = item || freeSlot(ctx, when, place, type) || { start: '', end: '' };
  const values = { date: when, start: time.start, end: time.end || '', type, title: item?.title ?? place?.names.ui ?? '', placeId: place && !typed ? place.id : '' };
  const option = (value, label, selected) => html`<option value="${value}"${selected && html` selected`}>${label}</option>`;
  return html`
    <h2>${item ? t('editStop') : t('addStop')}</h2>
    <form data-form="stop" data-id="${id || ''}" data-auto="${place?.names.ui || ''}">
      <label>${t('place')}<select name="placeId">${option('', t('otherPlace'), !values.placeId)}
        ${trip.destinations.map((d) => html`<optgroup label="${d.names.ui}">${trip.places.filter((p) => p.coords && p.destinationId === d.id).map((p) => option(p.id, p.names.ui, p.id === values.placeId))}</optgroup>`)}</select></label>
      <label data-own${values.placeId && html` hidden`}>${t('addressOptional')}<input name="address" maxlength="200" value="${typed ? place.address : ''}"></label>
      <label>${t('title')}<input name="title" required maxlength="120" value="${values.title}"></label>
      <label>${t('day')}<select name="date">${trip.days.map((d, i) => option(d.date, `${t('dayN', { n: i + 1 })}, ${f.date(d.date)}`, d.date === when))}</select></label>
      <div class="row"><label>${t('start')}<input type="time" name="start" required value="${values.start}"></label>
        <label>${t('end')}<input type="time" name="end" value="${values.end}"></label></div>
      <label>${t('kind')}<select name="type">${[...new Set([...TYPES, type])].map((x) => option(x, t(`item_${x}`), x === type))}</select></label>
      <label>${t('notes')}<textarea name="notes" rows="3" maxlength="1000">${item?.notes || ''}</textarea></label>
      <div data-draft role="status">${draftNotes(ctx, id, values)}</div>
      <button class="btn btn-main">${t('save')}</button>
    </form>
    ${item && html`<div class="actions">
      ${item.source === 'generated' && html`<button class="btn" data-act="pin" data-id="${id}">${item.locked ? t('unpin') : t('pin')}</button>`}
      ${item.source === 'user' && ctx.original.days.some((d) => d.items.some((i) => i.id === id)) && html`<button class="btn" data-act="restore" data-id="${id}">${t('restoreStop')}</button>`}
      <button class="btn btn-bad" data-act="remove" data-id="${id}">${t('remove')}</button></div>`}`;
}

// A day in the same city with a free hour while the place is open
function firstFreeDay(ctx, place, type) {
  const days = ctx.trip.days.filter((d) => d.date >= ctx.today || ctx.phase === 'after');
  const local = days.filter((d) => !place || d.destinationId === place.destinationId);
  return (local.find((d) => freeSlot(ctx, d.date, place, type)) || local[0] || days[0]).date;
}
