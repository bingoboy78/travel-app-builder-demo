import { html } from '../dom.js';
import { convert } from '../live.js';
import { ICONS, checklists, ltr, mapsUrl, progress, settle } from '../trip.js';
import { attention } from './home.js';
import { backTitle, checkRows, problemText, progressBar, sourceList, taxiButton } from './parts.js';

const info = (ctx, field) => ctx.trip.countryInfo.filter((c) => c[field].length);
const lists = (kind) => (ctx) => checklists(ctx, kind).length > 0;

// A section is listed only when the trip has something to show in it
const SECTIONS = [
  ['check', '⚠️', (c) => attention(c).count > 0, 'toCheck', 'aboutCheckedHint', check],
  ['bookings', '🎫', (c) => c.trip.bookings.length > 0, 'bookings', 'bookingsHint', bookings],
  ['pretrip', '📝', lists('pretrip'), 'pretrip', 'pretripHint', (c) => simpleList(c, 'pretrip')],
  ['preflight', '🛫', (c) => c.trip.modules.preflight && lists('preflight')(c), 'preflight', 'preflightHint', preflight],
  ['packing', '🧳', lists('packing'), 'packing', 'packingHint', (c) => simpleList(c, 'packing')],
  ['shopping', '🛍️', (c) => c.trip.modules.shopping && lists('shopping')(c), 'shopping', 'shoppingHint', (c) => simpleList(c, 'shopping')],
  ['transfers', '🚕', (c) => c.trip.transfers.length > 0, 'transfers', 'transfersHint', transfers],
  ['currency', '💱', (c) => c.trip.modules.currency, 'currency', 'currencyHint', currency],
  ['expenses', '💸', (c) => c.trip.modules.expenses, 'expenses', 'expensesHint', expenses],
  ['phrases', '🗣️', (c) => c.trip.modules.phrasebook && info(c, 'phrases').length > 0, 'phrasebook', 'phrasebookHint', phrases],
  ['entry', '🛂', (c) => c.trip.modules.entry && info(c, 'entryRequirements').length > 0, 'entry', 'entryHint', entry],
  ['tips', '🆘', (c) => info(c, 'tips').length + info(c, 'emergency').length > 0, 'tips', 'tipsHint', tips],
];
export const sections = (ctx) => SECTIONS.filter(([, , shown]) => shown(ctx)).map(([id]) => id);

export function moreScreen(ctx, sub) {
  const { t } = ctx, open = SECTIONS.find(([id, , shown]) => id === sub && shown(ctx));
  if (open) return html`${backTitle(ctx, t(open[3]))}${open[5](ctx)}`;
  return html`<h2>${t('more')}</h2><nav class="menu">${SECTIONS.filter(([, , shown]) => shown(ctx)).map(([id, icon, , title, hint]) => html`
    <a class="card link-card" href="${ctx.link(`more/${id}`)}"><span class="menu-icon" aria-hidden="true">${icon}</span><span><strong>${t(title)}</strong><small>${t(hint)}</small></span></a>`)}</nav>`;
}

function check(ctx) {
  const { t, f } = ctx, { stops } = attention(ctx);
  return html`
    ${stops.map(({ day, index, item, problem }) => html`<a class="card link-card warn" href="${ctx.link(`day/${index + 1}`)}">
      <strong>${item.title}</strong><small>${f.date(day.date)}, ${ltr(item.start)}</small><p>${problemText(ctx, problem)}</p></a>`)}
    ${ctx.trip.warnings.length > 0 && html`<section class="card"><h3>${t('aboutChecked')}</h3><ul class="bullets">${ctx.trip.warnings.map((w) => html`<li>${w}</li>`)}</ul></section>`}`;
}

function bookings(ctx) {
  const { t, f } = ctx;
  const when = (dt) => html`${f.date(dt)}, ${ltr(dt.slice(11))}`;
  return html`${[...ctx.trip.bookings].sort((a, b) => a.start.localeCompare(b.start)).map((b) => html`<article class="card">
    <small>${ICONS[b.type]} ${t(`type_${b.type}`)}</small><h3><bdi>${b.title}</bdi></h3>
    ${b.from && html`<p><bdi>${b.from}</bdi> → <bdi>${b.to}</bdi></p>`}
    <p>${when(b.start)}${b.end && html` – ${when(b.end)}`}</p>
    ${b.address && html`<p><bdi>${b.address}</bdi></p>`}
    <p class="badges"><span>${b.paid ? t('paid') : t('unpaid')}</span></p>
    ${b.address && html`<div class="actions"><a class="btn" href="${mapsUrl(`${b.title}, ${b.address}`)}" target="_blank" rel="noopener">${t('directions')}</a>${taxiButton(ctx, { kind: 'booking', id: b.id })}</div>`}
  </article>`)}`;
}

function simpleList(ctx, kind) {
  const all = checklists(ctx, kind);
  return html`${progressBar(ctx, progress(ctx, all))}${all.map((c) => html`<section class="card">${checkRows(ctx, c.items)}</section>`)}`;
}

function preflight(ctx) {
  return html`${checklists(ctx, 'preflight').map((c) => {
    const flight = ctx.bookings.get(c.bookingId);
    return html`<section class="card">${flight && html`<h3><bdi>${flight.title}</bdi></h3><small>${ctx.f.date(flight.start)}, ${ltr(flight.start.slice(11))}</small>`}
      ${progressBar(ctx, progress(ctx, [c]))}${checkRows(ctx, c.items)}</section>`;
  })}`;
}

function transfers(ctx) {
  const { t, f } = ctx;
  return html`${ctx.trip.transfers.map((x) => html`<section class="card"><small>${f.date(x.date)}</small><h3>${x.from} → ${x.to}</h3>
    ${x.options.map((o) => html`<details class="option"${o.recommended && html` open`}>
      <summary>${o.mode}${o.recommended && html` <span class="tag">${t('recommended')}</span>`}</summary>
      <p>${[o.minutes && t('min', { n: o.minutes }), o.price].filter(Boolean).join(' · ') || t('priceUnknown')}</p>
      <ol class="bullets">${o.steps.map((s) => html`<li>${s}</li>`)}</ol></details>`)}
    ${sourceList(ctx, x.sources)}</section>`)}`;
}

export const tripCurrencies = ({ trip }) => [...new Set([...trip.destinations.map((d) => d.currency), trip.homeCurrency])];
const options = (list, selected) => list.map((c) => html`<option${c === selected && html` selected`}>${c}</option>`);

export function conversions(ctx) {
  const { t, f, ui, live } = ctx, all = tripCurrencies(ctx), from = ui.from || all[0], amount = ui.amount ?? 100;
  if (!live.rates) return html`<p class="empty">${t('noRates')}</p>`;
  return html`<ul class="amounts">${all.filter((c) => c !== from).map((c) => {
    const sum = convert(live.rates, amount, from, c);
    return html`<li><b>${sum === null ? '—' : ltr(f.money(sum, c))}</b></li>`;
  })}</ul><p><small>${t('rateDate', { n: f.fullDate(new Date(live.rates.updated).toISOString()) })} <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">${t('ratesBy')}</a></small></p>`;
}

function currency(ctx) {
  const { t, ui } = ctx, all = tripCurrencies(ctx);
  return html`<section class="card"><div class="row">
      <input type="number" inputmode="decimal" min="0" step="any" data-convert="amount" aria-label="${t('amount')}" value="${ui.amount ?? 100}">
      <select data-convert="from" aria-label="${t('currency')}">${options(all, ui.from || all[0])}</select></div>
    <div id="conversions">${conversions(ctx)}</div></section>`;
}

export const peopleOf = (ctx) => ctx.state.people || Array.from({ length: ctx.trip.profile.adults }, (_, i) => ctx.t('person', { n: i + 1 }));

function expenses(ctx) {
  const { t, f, state, live, trip } = ctx, people = peopleOf(ctx), all = tripCurrencies(ctx);
  const home = state.expenses.map((e) => ({ ...e, amount: convert(live.rates, e.amount, e.currency, trip.homeCurrency), currency: trip.homeCurrency }));
  // Without rates each currency is settled on its own
  const list = home.some((e) => e.amount === null) ? state.expenses : home;
  const groups = Object.entries(Object.groupBy(list, (e) => e.currency));
  return html`
    ${groups.map(([code, group]) => {
      const debts = settle(group, people);
      return html`<section class="card hero"><h3>${t('total')}: ${ltr(f.money(group.reduce((s, e) => s + e.amount, 0), code))}</h3>
        <ul class="amounts">${debts.length ? debts.map((d) => html`<li>${t('owes', { a: people[d.from], b: people[d.to], n: ltr(f.money(d.amount, code)) })}</li>`) : html`<li>${t('allSquare')}</li>`}</ul></section>`;
    })}
    <form class="card" data-form="expense">
      <label>${t('whatFor')}<input name="title" required maxlength="100"></label>
      <div class="row"><label>${t('amount')}<input name="amount" type="number" inputmode="decimal" min="0.01" step="any" required></label>
        <label>${t('currency')}<select name="currency">${options(all, ctx.destinations.get(trip.days[ctx.todayIndex]?.destinationId)?.currency || all[0])}</select></label></div>
      <label>${t('whoPaid')}<select name="payer">${people.map((p, i) => html`<option value="${i}">${p}</option>`)}</select></label>
      <button class="btn btn-main">${t('add')}</button></form>
    ${state.expenses.length > 0 && html`<ul class="card notes">${state.expenses.map((e, i) => html`<li><span>${e.title}<small>${people[e.payer]} · ${f.shortDate(e.date)}</small></span><b>${ltr(f.money(e.amount, e.currency))}</b>
      <button class="inline" data-act="del-expense" data-index="${i}">${t('remove')}</button></li>`)}</ul>`}
    <form class="card" data-form="people"><h3>${t('people')}</h3>
      ${people.map((p, i) => html`<input name="p" required maxlength="40" aria-label="${t('person', { n: i + 1 })}" value="${p}">`)}
      <button class="btn">${t('save')}</button></form>
    <p><small>${t('splitEqually')}</small></p>`;
}

const perCountry = (ctx, field, body) => info(ctx, field).map((c) => html`<section class="card"><h3>${ctx.f.country(c.country)}</h3>${body(c)}</section>`);
const bullets = (list) => html`<ul class="bullets">${list.map((x) => html`<li>${x}</li>`)}</ul>`;

function phrases(ctx) {
  return perCountry(ctx, 'phrases', (c) => {
    const lang = ctx.trip.destinations.find((d) => d.country === c.country)?.languages[0];
    return html`<dl class="phrases">${c.phrases.map((p) => html`<dt>${p.ui}</dt><dd><bdi lang="${lang}">${p.local}</bdi><small>${p.phonetic}</small></dd>`)}</dl>`;
  });
}

function entry(ctx) {
  return perCountry(ctx, 'entryRequirements', (c) => html`${bullets(c.entryRequirements)}${sourceList(ctx, c.sources)}`);
}

function tips(ctx) {
  return ctx.trip.countryInfo.map((c) => html`<section class="card"><h3>${ctx.f.country(c.country)}</h3>
  ${c.emergency.length > 0 && html`<p><strong>${ctx.t('emergency')}</strong></p><ul class="amounts">${c.emergency.map((e) => html`<li>${e.label}: <a href="tel:${e.number.replace(/[^\d+]/g, '')}">${ltr(e.number)}</a></li>`)}</ul>`}
  ${bullets(c.tips)}${sourceList(ctx, c.sources)}</section>`);
}
