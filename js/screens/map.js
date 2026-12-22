import { esc, html } from '../dom.js';
import { inkOn } from '../trip.js';

// all | <destination id> | day-<n>
export function mapPoints(ctx, view) {
  const { trip } = ctx, day = /^day-(\d+)$/.exec(view || '');
  if (day) {
    const ids = (trip.days[day[1] - 1]?.items || []).map((i) => i.placeId).filter((id) => ctx.places.get(id)?.coords);
    return [...new Set(ids)].map((id, i) => ({ place: ctx.places.get(id), label: i + 1 }));
  }
  return trip.places.filter((p) => p.coords && (!ctx.destinations.has(view) || p.destinationId === view)).map((place) => ({ place }));
}

export function mapScreen(ctx, view = 'all') {
  const { t, f, trip } = ctx;
  const tab = (id, label) => html`<a class="chip" href="${ctx.link(`map/${id}`)}"${view === id && html` aria-current="page"`}>${label}</a>`;
  return html`<h2>${t('map')}</h2>
    <div class="chips">${tab('all', t('all'))}${trip.destinations.map((d) => tab(d.id, d.names.ui))}</div>
    <div class="chips">${trip.days.map((d, i) => d.items.some((x) => x.placeId) && tab(`day-${i + 1}`, f.shortDate(d.date)))}</div>
    <div id="map" role="region" aria-label="${t('map')}"></div>`;
}

let map = null;
export function mountMap(ctx, view = 'all') {
  map?.remove();
  map = null;
  const box = document.getElementById('map');
  if (!box) return;
  const { L } = window, points = mapPoints(ctx, view);
  map = L.map(box);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
  const at = ({ place }) => [place.coords.lat, place.coords.lng];
  if (points[0]?.label) L.polyline(points.map(at), { color: ctx.colorOf(points[0].place.destinationId), weight: 3, dashArray: '6 8' }).addTo(map);
  for (const point of points) {
    const { place, label } = point, color = ctx.colorOf(place.destinationId);
    const icon = L.divIcon({ className: '', iconSize: [28, 28], html: `<span class="pin${label ? '' : ' pin-dot'}" style="background:${color};color:${inkOn(color)}">${label || ''}</span>` });
    L.marker(at(point), { icon, title: place.names.ui }).addTo(map)
      .bindPopup(`<strong>${esc(place.names.ui)}</strong><br><button class="inline" data-act="place" data-id="${esc(place.id)}">${esc(ctx.t('details'))}</button>`);
  }
  if (points.length) map.fitBounds(points.map(at), { padding: [30, 30], maxZoom: 15 });
  else map.setView([ctx.trip.destinations[0].coords.lat, ctx.trip.destinations[0].coords.lng], 11);
}
