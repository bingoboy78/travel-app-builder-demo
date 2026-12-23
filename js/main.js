import { directionOf, languageOf, translator } from './i18n.js';
import { minutes } from './checks.js';
import { cachedLive, refreshLive } from './live.js';
import { noEdits, removeItem, restoreItem, saveItem, togglePin } from './edit.js';
import { key, loadState, saveState } from './store.js';
import { buildContext, localDate } from './trip.js';
import { html } from './dom.js';
import { dayAsText, dayScreen } from './screens/day.js';
import { draftNotes, editorDialog, findItem, readForm } from './screens/editor.js';
import { homeScreen } from './screens/home.js';
import { mapScreen, mountMap } from './screens/map.js';
import { conversions, moreScreen, peopleOf } from './screens/more.js';
import { placeDialog, taxiDialog } from './screens/parts.js';
import { placeList, placesScreen } from './screens/places.js';
import { tripsScreen } from './screens/trips.js';
import { loadDrafts } from './request.js';
import { createWizard } from './wizard.js';

const $ = (id) => document.getElementById(id);
const main = $('screen'), dialog = $('dialog');
const SCHEMA_VERSION = 1;
const SCREENS = { home: homeScreen, day: dayScreen, map: mapScreen, places: placesScreen, more: moreScreen };
const TABS = [['home', '🏠', 'home'], ['day', '📋', 'plan'], ['map', '🗺️', 'map'], ['places', '📍', 'places'], ['more', '☰', 'more']];

// ?now=2027-01-07T10:00 shows the app as it will look at that moment
const fixedNow = new URLSearchParams(location.search).get('now');
const now = () => (fixedNow ? new Date(fixedNow) : new Date());

let open = null; // { trip, state, ui }
let ctx = null;

// Language of the pages outside a trip. A trip brings its own.
let appLocale = localStorage.getItem('locale') || navigator.language || 'en';
let say = translator(appLocale);

function setPage(locale, title) {
  Object.assign(document.documentElement, { lang: languageOf(locale), dir: directionOf(locale) });
  say = translator(locale);
  document.title = title;
  $('title').textContent = title;
}

async function getJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.json();
}

const route = () => {
  const [id, screen, arg] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  return { id, screen: Object.hasOwn(SCREENS, screen) ? screen : 'home', arg: arg || undefined };
};

function draw() {
  const { screen, arg } = route();
  ctx = buildContext({ ...open, live: cachedLive(open.trip), now: now() });
  main.innerHTML = html`${SCREENS[screen](ctx, arg)}`;
  if (screen === 'map') mountMap(ctx, arg);
  for (const on of main.querySelectorAll('.chip[aria-current], .chip[aria-pressed="true"]')) {
    const row = on.parentElement, a = on.getBoundingClientRect(), b = row.getBoundingClientRect();
    row.scrollLeft += a.left + a.width / 2 - (b.left + b.width / 2);
  }
  $('tabs').innerHTML = html`${TABS.map(([id, icon, key]) => html`<a href="${ctx.link(id)}"${id === screen && html` aria-current="page"`}><span aria-hidden="true">${icon}</span>${ctx.t(key)}</a>`)}`;
}

function failed(message, t) {
  main.innerHTML = html`<div class="card"><p>${message}</p><button class="btn btn-main" data-act="retry">${t('retry')}</button></div>`;
}

async function navigate() {
  dialog.close();
  const { id } = route(), t = translator(appLocale);
  $('back').hidden = !id;
  $('tabs').hidden = !id || id === 'new';
  try {
    if (id === 'new') {
      open = null;
      setPage(appLocale, t('newTrip'));
      $('back').setAttribute('aria-label', t('myTrips'));
      const [, draftId, step] = location.hash.replace(/^#\/?/, '').split('/');
      wizard.open(draftId, step);
      scrollTo(0, 0);
      return;
    }
    if (!id) {
      open = null;
      setPage(appLocale, t('myTrips'));
      const trips = await getJson('trips/index.json');
      if (!route().id) main.innerHTML = tripsScreen(trips, Object.values(loadDrafts()), t, appLocale);
      return;
    }
    if (open?.trip.id !== id) {
      const trip = await getJson(`trips/${encodeURIComponent(id)}.json`);
      if (route().id !== id) return; // moved on while loading
      if (trip.schemaVersion !== SCHEMA_VERSION) { failed(t('badVersion'), t); return; }
      open = { trip, state: loadState(id), ui: {} };
      refreshLive(trip).then((changed) => { if (changed && open?.trip === trip && !busy()) draw(); });
    }
    setPage(open.trip.uiLocale, `${open.trip.emoji} ${open.trip.title}`);
    $('back').setAttribute('aria-label', translator(open.trip.uiLocale)('myTrips'));
    draw();
    scrollTo(0, 0);
  } catch (error) {
    console.error(error);
    $('tabs').hidden = true;
    failed(t('loadFailed'), t);
  }
}

// Do not redraw under someone who is typing or looking at the map
const busy = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName) || route().screen === 'map' || dialog.open;

let undo = null;
function toast(text, undoEdits = null) {
  undo = undoEdits;
  $('toast').innerHTML = html`<span>${text}</span>${undo && html`<button class="inline" data-act="undo">${say('undo')}</button>`}`;
  $('toast').hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { $('toast').hidden = true; }, undo ? 8000 : 2500);
}

function change(edit) {
  edit(open.state);
  if (!saveState(open.trip.id, open.state)) toast(ctx.t('notSaved'));
  draw();
}

// Changes to the route can be undone from the message that confirms them
function changeRoute(edits, message) {
  const before = open.state.edits;
  dialog.close();
  toast(message, before);
  change((s) => { s.edits = edits; });
}

function show(content) {
  dialog.innerHTML = html`${content}<button class="btn" data-act="close">${say('close')}</button>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

async function share(text) {
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast(ctx.t('copied')); }
  } catch (error) {
    if (error.name !== 'AbortError') console.warn(error);
  }
}

const wizard = createWizard({
  main, show, toast, t: () => say, locale: () => appLocale, today: () => localDate(now()), closeDialog: () => dialog.close(),
});

const ACTIONS = {
  ...wizard.actions,
  retry: navigate,
  close: () => dialog.close(),
  place: ({ id }) => show(placeDialog(ctx, ctx.places.get(id))),
  taxi: ({ kind, id }) => show(taxiDialog(ctx, kind, id)),
  'share-day': ({ index }) => share(dayAsText(ctx, Number(index))),
  'del-note': ({ date, index }) => change((s) => s.notes[date].splice(index, 1)),
  'del-expense': ({ index }) => change((s) => s.expenses.splice(index, 1)),
  add: ({ date, place }) => show(editorDialog(ctx, { date, placeId: place })),
  edit: ({ id }) => show(editorDialog(ctx, { id })),
  remove: ({ id }) => changeRoute(removeItem(open.trip, open.state.edits, id), ctx.t('removedDone')),
  restore: ({ id }) => changeRoute(restoreItem(open.state.edits, id), ctx.t('savedOn', { n: open.trip.days.flatMap((d) => d.items).find((i) => i.id === id).title })),
  pin: ({ id }) => {
    const { day, item } = findItem(ctx, id);
    changeRoute(togglePin(open.trip, open.state.edits, day.date, item), ctx.t('savedOn', { n: item.title }));
  },
  undo: () => { const back = undo; $('toast').hidden = true; change((s) => { s.edits = back; }); },
  'ask-reset': () => show(html`<h2>${ctx.t('resetRoute')}?</h2><p>${ctx.t('resetSure')}</p><button class="btn btn-bad" data-act="reset">${ctx.t('resetRoute')}</button>`),
  reset: () => changeRoute(noEdits(), ctx.t('routeRestored')),
  near: () => {
    if (open.ui.near) { open.ui.near = null; draw(); return; }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { open.ui.near = { lat: coords.latitude, lng: coords.longitude }; draw(); },
      () => toast(ctx.t('noLocation')),
      { timeout: 10000 },
    );
  },
};

const FORMS = {
  ...wizard.forms,
  stop: (data, { id }, form) => {
    const values = readForm(form);
    if (!values.title) return;
    const edits = saveItem(ctx, open.state.edits, values, id ? findItem(ctx, id).item : null);
    changeRoute(edits, ctx.t('savedOn', { n: `${ctx.f.date(values.date)}, ${values.start}` }));
  },
  note: (data, { date }) => change((s) => { (s.notes[date] ||= []).push(data.get('text').trim()); }),
  people: (data) => change((s) => { s.people = data.getAll('p').map((p) => p.trim()); }),
  expense: (data) => change((s) => {
    s.people ||= peopleOf(ctx);
    s.expenses.push({ title: data.get('title').trim(), amount: Number(data.get('amount')), currency: data.get('currency'), payer: Number(data.get('payer')), date: localDate(now()) });
  }),
};

document.addEventListener('click', (event) => {
  const act = event.target.closest('[data-act]'), filter = event.target.closest('[data-filter]');
  if (act) ACTIONS[act.dataset.act](act.dataset);
  else if (filter) { open.ui[filter.dataset.filter] = filter.dataset.value; draw(); }
  else if (event.target === dialog || event.target.closest('dialog a[href^="#"]')) dialog.close();
});
document.addEventListener('submit', (event) => {
  event.preventDefault();
  FORMS[event.target.dataset.form](new FormData(event.target), event.target.dataset, event.target);
});
document.addEventListener('change', ({ target }) => {
  if ('locale' in target.dataset) { appLocale = target.value; localStorage.setItem('locale', appLocale); navigate(); }
  if (target.dataset.check) {
    change((s) => { s.checks[target.dataset.check] = target.checked; });
    document.querySelector(`[data-check="${CSS.escape(target.dataset.check)}"]`)?.focus();
  }
});
document.addEventListener('input', ({ target }) => {
  wizard.input(target);
  if ('search' in target.dataset) { open.ui.query = target.value; $('place-list').innerHTML = html`${placeList(ctx)}`; }
  if (target.dataset.convert) {
    open.ui[target.dataset.convert] = target.dataset.convert === 'amount' ? Number(target.value) : target.value;
    $('conversions').innerHTML = html`${conversions(ctx)}`;
  }
});
// The stop form: suggests a name, moves the end with the start, and shows problems while you choose
document.addEventListener('focusin', ({ target }) => { if (target.name === 'start') target.dataset.was = target.value; });
document.addEventListener('input', ({ target }) => {
  const form = target.closest('form[data-form="stop"]');
  if (!form) return;
  const { start, end, title, placeId } = form.elements;
  if (target === placeId) {
    form.querySelector('[data-own]').hidden = Boolean(placeId.value);
    const name = ctx.places.get(placeId.value)?.names.ui || '';
    if (!title.value || title.value === form.dataset.auto) title.value = name;
    form.dataset.auto = name;
  }
  if (target === start && start.value) {
    const { was } = start.dataset;
    if (was && end.value) {
      const moved = minutes(end.value) + minutes(start.value) - minutes(was);
      end.value = moved < 1440 && moved >= 0 ? `${String(Math.floor(moved / 60)).padStart(2, '0')}:${String(moved % 60).padStart(2, '0')}` : '';
    }
    start.dataset.was = start.value;
  }
  end.setCustomValidity(end.value && end.value < start.value ? ctx.t('endBeforeStart') : '');
  form.querySelector('[data-draft]').innerHTML = html`${draftNotes(ctx, form.dataset.id, readForm(form))}`;
});
// The same trip open in another tab
addEventListener('storage', (event) => {
  if (open && event.key === key(open.trip.id)) { open.state = loadState(open.trip.id); if (!busy()) draw(); }
});
addEventListener('hashchange', navigate);

// Keeps "now" and the countdown fresh
setInterval(() => { if (open && route().screen === 'home' && !busy()) draw(); }, 30e3);

navigate();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('No offline mode:', error.message));
  // Every trip on the list must open without a network, even one that was never opened
  // (requests are saved only once the worker controls the page)
  const controlled = navigator.serviceWorker.controller ? Promise.resolve()
    : new Promise((resolve) => { navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }); });
  controlled
    .then(() => getJson('trips/index.json'))
    .then((trips) => Promise.all(trips.map(({ id }) => getJson(`trips/${id}.json`))))
    .catch((error) => console.warn('Trips not saved for offline use:', error.message));
}
