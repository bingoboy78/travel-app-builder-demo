// Behaviour of the questionnaire: keeps the draft saved after every change.
import { html } from './dom.js';
import { STEPS, addPending, bookingProblem, loadDrafts, newDraft, requestProblems, saveDrafts, toRequest } from './request.js';
import { bookingDialog, daysNote, emptyBooking, requestScreen } from './screens/request.js';

// page: what main.js lends: { main, t(), locale(), today(), show(content), toast(text), closeDialog() }
export function createWizard(page) {
  const $form = () => page.main.querySelector('form[data-form="request"]');
  let draft = null, step = 'where';

  function save() {
    const drafts = loadDrafts();
    drafts[draft.id] = draft;
    if (!saveDrafts(drafts)) page.toast(page.t()('notSaved'));
  }
  function draw() {
    page.main.innerHTML = requestScreen(draft, step, page.t(), { locale: page.locale(), today: page.today() });
  }
  const update = (edit) => { edit(); save(); draw(); };

  // Only the fields of the step on screen are in the form
  function read(form) {
    const data = new FormData(form);
    for (const name of ['pending', 'dateFrom', 'dateTo', 'pace', 'budget', 'homeCurrency', 'uiLocale', 'interestsText', 'constraintsText']) if (data.has(name)) draft[name] = data.get(name);
    if (data.has('adults')) draft.adults = Number(data.get('adults'));
    if (data.has('age')) draft.childrenAges = data.getAll('age').map((a) => (a === '' ? null : Number(a)));
    if (step === 'style') for (const name of ['interests', 'constraints']) draft[name] = data.getAll(name);
  }

  const readBooking = (form) => {
    const data = new FormData(form), text = (name) => (data.get(name) || '').trim();
    return { id: form.dataset.id, type: text('type'), title: text('title'), start: text('start'), end: text('end'), from: text('from'), to: text('to'), address: text('address'), paid: data.has('paid') };
  };

  return {
    // #/new starts a draft; #/new/<id>/<step> continues one
    open(id, wanted) {
      const drafts = loadDrafts();
      if (!id) {
        draft = newDraft(page.locale(), Object.values(drafts).at(-1));
        location.replace(`#/new/${draft.id}/where`);
        save();
        return;
      }
      draft = Object.hasOwn(drafts, id) ? drafts[id] : null;
      if (!draft) {
        page.main.innerHTML = html`<p class="empty">${page.t()('draftGone')}</p><a class="btn" href="#/">${page.t()('myTrips')}</a>`;
        return;
      }
      step = STEPS.includes(wanted) ? wanted : 'where';
      if (step !== 'where' && draft.pending) { addPending(draft); save(); }
      draw();
    },
    input(target) {
      const booking = target.closest('form[data-form="booking"]');
      if (booking) {
        if (target.name === 'type') {
          const typed = readBooking(booking), fresh = emptyBooking(draft, typed.type);
          page.show(bookingDialog(draft, { ...typed, start: typed.start || fresh.start, end: typed.end || fresh.end }, page.t()));
          return;
        }
        const values = readBooking(booking), problem = values.start && values.end && bookingProblem(values);
        booking.elements.end.setCustomValidity(problem ? page.t()(problem, { n: values.title }) : '');
        return;
      }
      const form = target.closest('form[data-form="request"]');
      if (!form) return;
      if (target.name === 'addCitizenship') { if (target.value) update(() => draft.citizenship.push(target.value)); return; }
      read(form);
      save();
      if (target.name === 'dateFrom') form.elements.dateTo.min = target.value || page.today();
      if (form.querySelector('[data-days]')) form.querySelector('[data-days]').textContent = daysNote(draft, page.t());
    },
    forms: {
      // Enter in the destination field, or the button next to it
      request: () => { if (step === 'where') update(() => addPending(draft)); page.main.querySelector('[name="pending"]')?.focus(); },
      booking: (data, { id }, form) => {
        const v = readBooking(form), travels = v.type === 'flight' || v.type === 'transfer';
        if (!v.title) return;
        const booking = {
          id: id || `b-${Date.now().toString(36)}`, type: v.type, title: v.title, start: v.start, end: v.end || null,
          from: travels ? v.from : null, to: travels ? v.to : null, address: travels ? null : v.address || null, paid: v.paid,
        };
        page.closeDialog();
        update(() => { draft.bookings = [...draft.bookings.filter((b) => b.id !== booking.id), booking]; });
      },
    },
    actions: {
      'w-del-place': ({ index }) => update(() => draft.destinations.splice(index, 1)),
      'w-del-citizenship': ({ index }) => update(() => draft.citizenship.splice(index, 1)),
      'w-add-child': () => { update(() => draft.childrenAges.push(null)); [...$form().querySelectorAll('[name="age"]')].at(-1).focus(); },
      'w-del-child': ({ index }) => update(() => draft.childrenAges.splice(index, 1)),
      'w-booking': ({ id }) => page.show(bookingDialog(draft, id ? draft.bookings.find((b) => b.id === id) : emptyBooking(draft), page.t())),
      'w-del-booking': ({ id }) => { page.closeDialog(); update(() => { draft.bookings = draft.bookings.filter((b) => b.id !== id); }); },
      'w-ask-delete': () => { const t = page.t(); page.show(html`<h2>${t('deleteDraft')}?</h2><p>${t('deleteDraftSure')}</p><button class="btn btn-bad" data-act="w-delete">${t('deleteDraft')}</button>`); },
      'w-delete': () => {
        const drafts = loadDrafts();
        delete drafts[draft.id];
        saveDrafts(drafts);
        location.hash = '#/';
      },
      'w-save': async () => {
        if (requestProblems(draft, page.today()).some((p) => p.level === 'error')) { draw(); return; }
        const body = JSON.stringify(toRequest(draft, page.t(), page.today()), null, 2);
        const file = new File([body], `${draft.id}.json`, { type: 'application/json' });
        // Phones: the share sheet can save or send the file. Where it is not offered, a plain download.
        if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
          try { await navigator.share({ files: [file] }); return; } catch (error) { if (error.name === 'AbortError') return; }
        }
        const url = URL.createObjectURL(file);
        Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
        setTimeout(() => URL.revokeObjectURL(url), 10e3);
      },
    },
  };
}
