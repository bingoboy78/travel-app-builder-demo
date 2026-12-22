// Weather and exchange rates. Both are optional: without a network the last saved copy is shown.
import { readCache, writeCache } from './store.js';

const HOUR = 3600e3;
const weatherKey = (trip) => `weather:${trip.id}`;

export const cachedLive = (trip) => ({ weather: readCache(weatherKey(trip)), rates: readCache('rates') });
const stale = (cache, hours) => !cache || Math.abs(Date.now() - cache.at) > hours * HOUR;

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function loadWeather(trip) {
  const list = trip.destinations;
  const url = 'https://api.open-meteo.com/v1/forecast'
    + `?latitude=${list.map((d) => d.coords.lat).join(',')}&longitude=${list.map((d) => d.coords.lng).join(',')}`
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16';
  const places = [].concat(await getJson(url));
  const days = {};
  places.forEach(({ daily }, i) => {
    days[list[i].id] = Object.fromEntries(daily.time.map((date, k) => [date, {
      code: daily.weather_code[k],
      max: Math.round(daily.temperature_2m_max[k]),
      min: Math.round(daily.temperature_2m_min[k]),
      rain: daily.precipitation_probability_max[k],
    }]));
  });
  writeCache(weatherKey(trip), { at: Date.now(), days });
}

async function loadRates() {
  const { rates, time_last_update_unix: updated } = await getJson('https://open.er-api.com/v6/latest/USD');
  writeCache('rates', { at: Date.now(), updated: updated * 1000, rates });
}

export async function refreshLive(trip) {
  const cache = cachedLive(trip);
  const jobs = [];
  if (stale(cache.weather, 3)) jobs.push(loadWeather(trip));
  if (stale(cache.rates, 12)) jobs.push(loadRates());
  const results = await Promise.allSettled(jobs);
  results.filter((r) => r.status === 'rejected').forEach((r) => console.warn('Live data:', r.reason.message));
  return results.some((r) => r.status === 'fulfilled');
}

export const weatherIcon = (code) => {
  if (code === 0) return '☀️';
  if (code <= 2) return '🌤️';
  if (code === 3) return '☁️';
  if (code <= 48) return '🌫️';
  if (code <= 57) return '🌦️';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return '🌨️';
  if (code >= 95) return '⛈️';
  return '🌧️';
};

export const convert = (rates, amount, from, to) =>
  (rates?.rates[from] && rates.rates[to] ? (amount / rates.rates[from]) * rates.rates[to] : null);
