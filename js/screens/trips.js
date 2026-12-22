import { html } from '../dom.js';
import { formats } from '../trip.js';

export const tripsScreen = (trips, t) => html`
  <h2>${t('myTrips')}</h2>
  ${trips.length === 0 && html`<p class="empty">${t('noTrips')}</p>`}
  ${trips.map((trip) => html`
    <a class="card trip-card" href="#/${trip.id}/home">
      <span class="trip-emoji">${trip.emoji}</span>
      <span><strong dir="auto">${trip.title}</strong><small>${formats(t.locale).shortDate(trip.dateFrom)} – ${formats(t.locale).fullDate(trip.dateTo)}</small></span>
    </a>`)}`;
