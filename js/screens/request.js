// The questionnaire, one step per screen. Pure functions of the draft.
import { html } from '../dom.js';
import { BOOKING_TYPES, BUDGETS, CONSTRAINTS, INTERESTS, PACES, STEPS, nightsBetween, requestProblems } from '../request.js';
import { formats, fromTo, ICONS, ltr } from '../trip.js';

const COUNTRIES = 'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
const CURRENCIES = 'AED ARS AUD AZN BGN BRL BYN CAD CHF CLP CNY COP CZK DKK EGP EUR GBP GEL HKD HUF IDR ILS INR ISK JOD JPY KRW KZT MAD MXN MYR NOK NZD PHP PLN RON RSD RUB SAR SEK SGD THB TRY TWD UAH USD UZS VND ZAR'.split(' ');

const sorted = (codes, locale, type) => {
  const names = new Intl.DisplayNames(locale, { type }), order = new Intl.Collator(locale);
  return codes.map((code) => [code, names.of(code)]).sort((a, b) => order.compare(a[1], b[1]));
};
const option = (value, label, on) => html`<option value="${value}"${on && html` selected`}>${label}</option>`;
const pick = (type, name, value, label, on) => html`<label class="pick"><input type="${type}" name="${name}" value="${value}"${on && html` checked`}><span>${label}</span></label>`;

export const draftTitle = (draft, t) => [...draft.destinations, draft.pending.trim()].filter(Boolean).join(', ') || t('untitled');
export const daysNote = (draft, t) => (draft.dateFrom && draft.dateTo >= draft.dateFrom ? t('daysCount', { n: nightsBetween(draft.dateFrom, draft.dateTo) + 1 }) : '');

function where(draft, t, { today }) {
  return html`<section class="card">
      <label>${t('destination')}<small>${t('destinationHint')}</small>
        <span class="row"><input name="pending" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="${t('destinationExample')}" value="${draft.pending}"><button class="btn" type="submit">${t('add')}</button></span></label>
      ${draft.destinations.length > 0 && html`<ul class="notes">${draft.destinations.map((d, i) => html`<li><strong dir="auto">${d}</strong><button type="button" class="inline" data-act="w-del-place" data-index="${i}" aria-label="${t('remove')}: ${d}">${t('remove')}</button></li>`)}</ul>`}
    </section>
    <section class="card"><div class="row">
      <label>${t('dateFrom')}<input type="date" name="dateFrom" min="${today}" value="${draft.dateFrom}"></label>
      <label>${t('dateTo')}<input type="date" name="dateTo" min="${draft.dateFrom || today}" value="${draft.dateTo}"></label></div>
      <small>${t('datesHint')} <b data-days>${daysNote(draft, t)}</b></small></section>`;
}

function who(draft, t, { locale }) {
  const countries = sorted(COUNTRIES, locale, 'region'), nameOf = Object.fromEntries(countries);
  return html`<section class="card">
      <label>${t('adults')}<select name="adults">${Array.from({ length: 12 }, (_, i) => option(i + 1, i + 1, draft.adults === i + 1))}</select></label>
      ${draft.childrenAges.map((age, i) => html`<div class="row"><label>${t('childAge', { n: i + 1 })}<select name="age">${option('', t('choose'), age === null)}${Array.from({ length: 18 }, (_, n) => option(n, n || t('underOne'), age === n))}</select></label>
        <button type="button" class="btn" data-act="w-del-child" data-index="${i}" aria-label="${t('remove')}: ${t('childAge', { n: i + 1 })}">${t('remove')}</button></div>`)}
      ${draft.childrenAges.length < 10 && html`<button type="button" class="btn" data-act="w-add-child">+ ${t('addChild')}</button>`}
    </section>
    <section class="card"><label>${t('citizenship')}<small>${t('citizenshipHint')}</small>
        <select name="addCitizenship">${option('', draft.citizenship.length ? t('add') : t('choose'), true)}${countries.filter(([c]) => !draft.citizenship.includes(c)).map(([c, name]) => option(c, name))}</select></label>
      ${draft.citizenship.length > 0 && html`<ul class="notes">${draft.citizenship.map((c, i) => html`<li><strong>${nameOf[c]}</strong><button type="button" class="inline" data-act="w-del-citizenship" data-index="${i}" aria-label="${t('remove')}: ${nameOf[c]}">${t('remove')}</button></li>`)}</ul>`}</section>
    <section class="card">
      <label>${t('homeCurrency')}<select name="homeCurrency">${option('', t('choose'), !draft.homeCurrency)}${sorted(CURRENCIES, locale, 'currency').map(([c, name]) => option(c, `${name} (${c})`, draft.homeCurrency === c))}</select></label>
      <label>${t('tripLanguage')}<select name="uiLocale">${languageOptions(draft.uiLocale)}</select></label></section>`;
}

export const languageOptions = (current) => [['ru', 'Русский'], ['en', 'English'], ['he', 'עברית']].map(([code, name]) => option(code, name, code === current));

function style(draft, t) {
  const group = (title, body) => html`<fieldset class="card"><legend>${title}</legend>${body}</fieldset>`;
  return html`
    ${group(t('pace'), html`<div class="picks">${PACES.map((p) => pick('radio', 'pace', p, t(`pace_${p}`), draft.pace === p))}</div>`)}
    ${group(t('budget'), html`<div class="picks">${BUDGETS.map((b) => pick('radio', 'budget', b, t(`budget_${b}`), draft.budget === b))}</div>`)}
    ${group(t('interests'), html`<div class="picks">${INTERESTS.map((i) => pick('checkbox', 'interests', i, t(`int_${i}`), draft.interests.includes(i)))}</div>
      <label>${t('interestsMore')}<input name="interestsText" maxlength="300" value="${draft.interestsText}"></label>`)}
    ${group(t('constraints'), html`<div class="picks">${CONSTRAINTS.map((c) => pick('checkbox', 'constraints', c, t(`con_${c}`), draft.constraints.includes(c)))}</div>
      <label>${t('constraintsMore')}<input name="constraintsText" maxlength="300" value="${draft.constraintsText}"></label>`)}`;
}

const moment = (f, dt) => html`${f.date(dt)}, ${ltr(dt.slice(11))}`;
function bookingLines(draft, t, f) {
  return [...draft.bookings].sort((a, b) => a.start.localeCompare(b.start)).map((b) => ({ b, body: html`<strong>${ICONS[b.type]} <bdi>${b.title}</bdi></strong>
    ${b.from && html`<small>${fromTo(t, b)}</small>`}<small>${moment(f, b.start)}${b.end && html` – ${moment(f, b.end)}`}</small>` }));
}

function bookings(draft, t, { locale }) {
  return html`<p>${t('bookingsIntro')}</p>
    ${bookingLines(draft, t, formats(locale)).map(({ b, body }) => html`<button type="button" class="card place" data-act="w-booking" data-id="${b.id}">${body}</button>`)}
    <button type="button" class="btn" data-act="w-booking">+ ${t('addBooking')}</button>`;
}

function review(draft, t, { locale, today, link }) {
  const f = formats(locale), problems = requestProblems(draft, today);
  const text = (p) => t(p.key, p.key === 'openNights' ? { from: f.shortDate(p.values.from), to: f.shortDate(p.values.to) } : p.values);
  const list = (level) => problems.filter((p) => p.level === level);
  const links = (items) => html`<ul class="bullets">${items.map((p) => html`<li><a href="${link(p.step)}">${text(p)}</a></li>`)}</ul>`;
  const row = (step, label, value) => html`<dt>${label}</dt><dd>${value && String(value) ? value : t('nothingYet')} <a href="${link(step)}" aria-label="${t('edit')}: ${label}">${t('edit')}</a></dd>`;
  const words = (keys, prefix, extra) => [...keys.map((k) => t(prefix + k)), extra.trim()].filter(Boolean).join(', ');
  const errors = list('error'), notes = list('note'), country = new Intl.DisplayNames(locale, { type: 'region' });
  return html`
    ${errors.length > 0 && html`<section class="card warn"><h3>${t('mustFix')}</h3>${links(errors)}</section>`}
    ${notes.length > 0 && html`<section class="card"><h3>${t('worthLook')}</h3>${links(notes)}<small>${t('worthLookHint')}</small></section>`}
    <section class="card"><dl class="answers">
      ${row('where', t('destination'), draft.destinations.join(', '))}
      ${row('where', t('tripDates'), draft.dateFrom && draft.dateTo && `${f.shortDate(draft.dateFrom)} – ${f.fullDate(draft.dateTo)}${daysNote(draft, t) && ` (${daysNote(draft, t)})`}`)}
      ${row('who', t('step_who'), html`${t('adults')}: ${draft.adults}${draft.childrenAges.length > 0 && html`. ${t('children')}: ${draft.childrenAges.map((a) => (a === null ? '?' : a || t('underOne'))).join(', ')}`}`)}
      ${row('who', t('citizenship'), draft.citizenship.map((c) => country.of(c)).join(', '))}
      ${row('who', t('homeCurrency'), draft.homeCurrency)}
      ${row('style', t('pace'), t(`pace_${draft.pace}`))}
      ${row('style', t('budget'), t(`budget_${draft.budget}`))}
      ${row('style', t('interests'), words(draft.interests, 'int_', draft.interestsText))}
      ${row('style', t('constraints'), words(draft.constraints, 'con_', draft.constraintsText))}
      ${row('bookings', t('bookings'), draft.bookings.length > 0 && html`<ul class="booked">${bookingLines(draft, t, f).map(({ body }) => html`<li>${body}</li>`)}</ul>`)}
    </dl></section>
    ${errors.length === 0 && html`<section class="card hero"><h3>${t('ready')}</h3><p>${t('notConnected')}</p><button type="button" class="btn btn-main" data-act="w-save">${t('saveFile')}</button></section>`}`;
}

const BODY = { where, who, style, bookings, review };

export function requestScreen(draft, step, t, { locale, today }) {
  const n = STEPS.indexOf(step), link = (s) => `#/new/${draft.id}/${s}`;
  return html`
    <div><small>${t('stepOf', { n: n + 1, total: STEPS.length })}</small><h2>${t(`step_${step}`)}</h2>
      <nav class="steps">${STEPS.map((s, i) => html`<a href="${link(s)}" aria-label="${i + 1}. ${t(`step_${s}`)}"${s === step && html` aria-current="step"`}></a>`)}</nav></div>
    <form data-form="request" data-step="${step}" novalidate>${BODY[step](draft, t, { locale, today, link })}</form>
    <div class="row">${n > 0 && html`<a class="btn" href="${link(STEPS[n - 1])}">${t('back')}</a>`}${n < STEPS.length - 1 && html`<a class="btn btn-main" href="${link(STEPS[n + 1])}">${t('forward')}</a>`}</div>
    <p><small>${t('onlyHere')}</small></p>
    <button type="button" class="inline" data-act="w-ask-delete">${t('deleteDraft')}</button>`;
}

// values: a booking, or the unfinished contents of the form when its type changes
export function bookingDialog(draft, values, t) {
  const { type } = values, travels = type === 'flight' || type === 'transfer';
  const needsEnd = type === 'flight' || type === 'hotel';
  const input = (name, label, attrs) => html`<label>${label}<input name="${name}" value="${values[name] || ''}" ${attrs}></label>`;
  const when = (name, required) => input(name, t(`bk${name === 'start' ? 'Start' : 'End'}_${type}`), html`type="datetime-local"${required && html` required`}`);
  return html`<h2>${values.id ? t('editBooking') : t('addBooking')}</h2>
    <form data-form="booking" data-id="${values.id || ''}">
      <label>${t('kind')}<select name="type">${BOOKING_TYPES.map((x) => option(x, t(`type_${x}`), x === type))}</select></label>
      ${input('title', t(`bkTitle_${type}`), html`required maxlength="120"`)}
      ${travels && html`${input('from', t('bkFrom'), html`required maxlength="120"`)}${input('to', t('bkTo'), html`required maxlength="120"`)}`}
      ${!travels && input('address', t('address'), html`maxlength="200"${type === 'hotel' && html` required`}`)}
      ${when('start', true)}${when('end', needsEnd)}
      ${travels && html`<small>${t('localTimes')}</small>`}
      <label class="tick"><input type="checkbox" name="paid"${values.paid && html` checked`}><span>${t('paid')}</span></label>
      <small>${t('noCodes')}</small>
      <button class="btn btn-main">${t('save')}</button></form>
    ${values.id && html`<button class="btn btn-bad" data-act="w-del-booking" data-id="${values.id}">${t('remove')}</button>`}`;
}

// Sensible first values for a new booking
export function emptyBooking(draft, type = draft.bookings.some((b) => b.type === 'flight') ? 'hotel' : 'flight') {
  const lastHotel = draft.bookings.filter((b) => b.type === 'hotel').map((b) => b.end.slice(0, 10)).sort().at(-1);
  const at = (date, time) => (date ? `${date}T${time}` : '');
  const hotel = type === 'hotel' && { start: at(lastHotel || draft.dateFrom, '15:00'), end: at(draft.dateTo, '11:00') };
  return { type, title: '', from: '', to: '', address: '', start: '', end: '', paid: true, ...hotel };
}
