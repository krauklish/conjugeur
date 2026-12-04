// Settings view: toggle forms and verbs. Every toggle mutates ctx.selection in
// place (keeping data order) and is saved immediately.

import { el } from './dom.js';
import { S, syncStatusLine } from './strings.js';
import { formatKey } from '../core/sync.js';

function chip(label, pressed, onToggle) {
  const b = el('button', { type: 'button', class: 'chip', 'aria-pressed': String(pressed) }, label);
  b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    onToggle(on);
  });
  return b;
}

// Replaces arr's contents in place with the members of `order` that are in `set`.
function assignInOrder(arr, order, set) {
  arr.splice(0, arr.length, ...order.filter((x) => set.has(x)));
}

// Sync section: pairing and status. Built only when a backend is configured.
// Off: enable (makes a key) or join with another device's code. On: the link
// and code for the other device, the last sync, sync now, disconnect.
function syncSection(sync) {
  const body = el('div', { class: 'sync' });
  const status = el('p', { 'aria-live': 'polite' });
  let invalid = false;

  const linkButton = (label, onClick) => {
    const b = el('button', { type: 'button', class: 'link' }, label);
    b.addEventListener('click', onClick);
    return b;
  };
  // The key travels in the fragment: browsers never send it to a server.
  const pairingLink = (key) => `${location.origin}${location.pathname}#sync=${key}`;

  function renderOff() {
    const input = el('input', {
      class: 'field', type: 'text', lang: 'en', inputmode: 'text', 'aria-label': S.sync.codeLabel,
      autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false',
    });
    const form = el('form', { class: 'sync-join', novalidate: true },
      input, el('button', { type: 'submit', class: 'link' }, S.sync.join));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      invalid = !sync.join(input.value);
      if (invalid) render(); else sync.run();
    });
    body.replaceChildren(
      el('p', {}, S.sync.intro),
      el('p', {}, linkButton(S.sync.enable, () => { sync.enable(); sync.run(); })),
      el('p', {}, S.sync.haveCode),
      form,
      ...(invalid ? [el('p', { role: 'alert' }, S.sync.invalid)] : []),
    );
    if (invalid) input.focus();
  }

  function renderOn(key) {
    const link = pairingLink(key);
    const copy = linkButton(S.sync.copy, async () => {
      try { await navigator.clipboard.writeText(link); copy.textContent = S.sync.copied; } catch { /* select by hand */ }
    });
    status.textContent = syncStatusLine(sync.status());
    body.replaceChildren(
      el('p', {}, S.sync.link),
      el('p', { class: 'sync-secret' }, link),
      // Without the clipboard API (http, old browsers) the link is selected by hand.
      ...(navigator.clipboard ? [el('p', {}, copy)] : []),
      el('p', {}, S.sync.code),
      el('p', { class: 'sync-secret', lang: 'en' }, formatKey(key)),
      el('p', {}, S.sync.warning),
      status,
      el('p', { class: 'links' },
        linkButton(S.sync.now, () => sync.run()),
        linkButton(S.sync.disconnect, () => { if (confirm(S.sync.confirmDisconnect)) sync.disconnect(); })),
    );
  }

  let shown; // key the section was last built for
  function render() {
    const key = sync.key();
    // A status change alone only rewrites the status line: the link and the
    // code field are not rebuilt under the user's fingers.
    if (key && key === shown) { status.textContent = syncStatusLine(sync.status()); return; }
    shown = key;
    if (key) { invalid = false; renderOn(key); } else renderOff();
  }
  sync.subscribe(render);
  render();

  return el('section', {}, el('div', { class: 'row' }, el('span', {}, S.sync.title)), body);
}

export function mountSettings(container, ctx) {
  const allVerbs = ctx.allVerbs;
  const allFormIds = ctx.allForms.map((f) => f.id);
  const sel = ctx.selection;

  const hint = el('p', { class: 'empty' }, S.settings.emptyHint);
  const formsBox = el('div');
  const verbsBox = el('div', { class: 'chips' });
  const all = el('button', { type: 'button' }, S.settings.all);
  const none = el('button', { type: 'button' }, S.settings.none);

  container.append(
    el('h1', { class: 't-display' }, S.settings.title),
    hint,
    el('section', {},
      el('div', { class: 'row' }, el('span', { }, S.settings.forms)),
      formsBox),
    el('section', {},
      el('div', { class: 'row' },
        el('span', { }, S.settings.verbs),
        el('span', { class: 'links' }, all, none)),
      verbsBox),
    ...(ctx.sync?.available ? [syncSection(ctx.sync)] : []),
  );

  function save() {
    ctx.store.saveSelection(sel, allVerbs, allFormIds);
    hint.hidden = sel.verbs.length > 0 && sel.forms.length > 0;
    ctx.touch?.();
  }

  function toggler(key, order) {
    return (id) => (on) => {
      const set = new Set(sel[key]);
      if (on) set.add(id); else set.delete(id);
      assignInOrder(sel[key], order, set);
      save();
    };
  }
  const toggleForm = toggler('forms', allFormIds);
  const toggleVerb = toggler('verbs', allVerbs);

  function render() {
    const moods = [...new Set(ctx.allForms.map((f) => f.mood))];
    formsBox.replaceChildren(...moods.map((mood) => el('div', { class: 'group' },
      el('span', { }, mood),
      el('div', { class: 'chips' }, ...ctx.allForms.filter((f) => f.mood === mood)
        .map((f) => chip(f.label, sel.forms.includes(f.id), toggleForm(f.id)))))));
    verbsBox.replaceChildren(...allVerbs.map((v) => chip(v, sel.verbs.includes(v), toggleVerb(v))));
    hint.hidden = sel.verbs.length > 0 && sel.forms.length > 0;
  }

  const setAll = (on) => () => {
    assignInOrder(sel.verbs, allVerbs, new Set(on ? allVerbs : []));
    save();
    for (const b of verbsBox.children) b.setAttribute('aria-pressed', String(on));
  };
  all.addEventListener('click', setAll(true));
  none.addEventListener('click', setAll(false));

  render();
  // A sync may have brought another device's selection: redraw the chips.
  return { onShow: render, onStateChange: render };
}
