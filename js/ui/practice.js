// Practice view: one sentence with an inline blank, check, feedback, next.

import { el, nextFrame } from './dom.js';
import { S, formName, formTitle, cueParts, verbHint } from './strings.js';
import { startsWithVowelSound } from '../core/french.js';
import { pick, record, pairKey, advanceCursor } from '../core/scheduler.js';

const SWAP_MS = 180;
const REDRAWS = 5;

const keyOf = (ex) => `${ex.ref.verb}|${ex.formId}|${ex.ref.frameId}`;

// Draws an exercise: the scheduler picks the pair (pattern × form, avoiding the
// previous one) and a verb of that pattern.
// If the pair has pre-written sentences (the corpus), the next unused one whose
// verb is switched on is shown, and the pair's sentence cursor moves past it
// (and past the skipped ones) at once: a sentence shown counts as used, answered
// or not, so it does not come back after a swipe or a reload. The cursor lives
// in the statistics, so it is saved and synced with them.
// Otherwise the generator builds the sentence; the same verb + form + frame is
// not repeated twice in a row.
// `lastVerbs` (pair key -> verb) remembers, for this session, which verb each
// pair was last shown with, so the next showing takes another one.
export function drawExercise(ctx, previous, isAvailable, lastVerbs = new Map()) {
  const patternOf = ctx.patterns.of;
  const avoid = previous
    ? { pattern: patternOf(previous.ref.verb), formId: previous.formId, verb: previous.ref.verb }
    : undefined;
  const picked = pick(ctx.selection, ctx.stats, {
    avoid, isAvailable, patternOf, lastVerb: (key) => lastVerbs.get(key),
  });
  if (!picked) return null;
  const key = pairKey(picked.pattern, picked.formId);
  const hit = ctx.corpus?.next(picked.pattern, picked.formId, ctx.stats?.[key]?.n ?? 0,
    (verb) => ctx.selection.verbs.includes(verb));
  if (hit) {
    const ex = ctx.corpus.build(picked.pattern, picked.formId, hit.index);
    ctx.stats = advanceCursor(ctx.stats, key, hit.advance);
    ctx.store.saveStats(ctx.stats);
    ctx.touch?.();
    lastVerbs.set(key, ex.infinitive);
    return ex;
  }
  lastVerbs.set(key, picked.verb);
  const choice = { verb: picked.verb, formId: picked.formId };
  let ex = ctx.generator.generate(ctx.selection, choice);
  if (!ex || !previous) return ex;
  for (let i = 0; i < REDRAWS && keyOf(ex) === keyOf(previous); i++) {
    const again = ctx.generator.generate(ctx.selection, choice);
    if (!again) break;
    ex = again;
  }
  return ex;
}

const PRONOUNS = ['je', 'tu', 'il', 'nous', 'vous', 'ils'];

// Dialog with every form of a verb: one block per tense, the current one in accent.
function conjugationDialog(ctx, ex) {
  const body = el('div', { class: 'conj' });
  for (const f of ctx.allForms) {
    const rows = PRONOUNS.map((pr, person) => {
      const answers = ctx.conjugator.conjugate(ex.infinitive, f.id, { person });
      if (!answers) return null;
      const text = answers.join(' / ');
      const subject = pr === 'je' && startsWithVowelSound(text) ? "j’" : `${pr} `;
      return el('li', {}, subject + text.replaceAll("'", '’'));
    }).filter(Boolean);
    if (!rows.length) continue;
    body.append(el('section', { class: f.id === ex.formId ? 'is-current' : '' },
      el('h2', { class: 't-caption' }, formTitle(f.id)), el('ul', {}, ...rows)));
  }
  const close = el('button', { type: 'button', class: 'btn' }, S.close);
  const dlg = el('dialog', { class: 'conj-dialog', lang: 'fr', 'aria-label': ex.infinitive },
    el('h1', { class: 't-caption' }, verbHint(ex.infinitive, ctx.verbGroups.get(ex.infinitive))), body, close);
  close.addEventListener('click', () => dlg.close());
  // A tap on the backdrop (the dialog element itself) closes it.
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  body.querySelector('.is-current')?.scrollIntoView({ block: 'center' });
}

export function mountPractice(container, ctx) {
  const before = el('span');
  const after = el('span');
  const mirror = el('span', { class: 'mirror', 'aria-hidden': 'true' });
  const input = el('input', {
    class: 'blank', type: 'text', lang: 'fr', inputmode: 'text', enterkeyhint: 'go',
    autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false',
    'aria-label': S.answerLabel,
  });
  // On a wrong answer the correct one is shown in accent right after the typed text.
  const expected = el('span', { class: 'expected', hidden: true });
  const sentence = el('p', { class: 'sentence t-display' },
    before, el('span', { class: 'blank-wrap' }, mirror, input, expected), after);
  // Verb hint while answering; once checked, the form and why it is right.
  const caption = el('div', { class: 'caption', lang: 'fr', 'aria-live': 'polite' });
  // The button and Enter both submit: reveal (empty field), check, next.
  const button = el('button', { type: 'submit', class: 'btn' }, S.reveal);
  // Keep focus in the field so the phone keyboard stays open.
  button.addEventListener('pointerdown', (e) => e.preventDefault());
  const form = el('form', { class: 'practice', autocomplete: 'off', novalidate: true },
    el('div', { class: 'stage' }, sentence, caption), button);
  // Zero screen: nothing to practise; the link goes to the settings view (hash routing in main.js).
  const empty = el('div', { class: 'empty-state', hidden: true },
    el('p', {}, S.empty.before, el('a', { href: '#settings' }, S.empty.link), S.empty.after));
  container.append(form, empty);

  const available = new Map();
  const isAvailable = (verb, formId) => {
    const k = `${verb}|${formId}`;
    // A verb can be asked if the corpus has a sentence with it, or the generator can build one.
    if (!available.has(k)) {
      available.set(k, !!ctx.corpus?.hasVerb(verb, ctx.patterns.of(verb), formId)
        || ctx.generator.candidates(verb, formId).length > 0);
    }
    return available.get(k);
  };

  let current = null;
  let phase = 'answering'; // 'answering' | 'checked'
  const lastVerbs = new Map(); // see drawExercise

  // Width of a string in the sentence's type.
  function textWidth(text) {
    mirror.textContent = text;
    return mirror.offsetWidth;
  }

  // The empty blank is as wide as the expected answer, and keeps that width as
  // its minimum while the learner types; longer input widens it, up to the
  // width of the line.
  function fit() {
    const caret = parseFloat(getComputedStyle(input).fontSize) / 4;
    // Once checked, the field holds only what was typed (or the accent-fixed answer).
    const base = current && phase === 'answering' ? textWidth(current.answers[0]) : 0;
    const typed = input.value ? textWidth(input.value) : 0;
    const line = sentence.clientWidth || Infinity; // 0 while the view is hidden
    input.style.width = `${Math.min(Math.max(base, typed) + caret, line)}px`;
    input.classList.toggle('is-filled', !!input.value);
    button.textContent = phase === 'checked' ? S.next : input.value.trim() ? S.check : S.reveal;
  }
  // The first measure can run on the fallback font; redo it once Chivo is in.
  document.fonts?.ready.then(fit);

  const line = (...children) => el('p', {}, ...children);

  function paint(ex) {
    // Display uses the typographic apostrophe; the data keeps the plain one.
    before.textContent = ex.before.replaceAll("'", '’');
    after.textContent = ex.after.replaceAll("'", '’');
    caption.replaceChildren(line(verbHint(ex.infinitive, ctx.verbGroups.get(ex.infinitive))));
    input.value = '';
    expected.hidden = true;
    expected.textContent = '';
    phase = 'answering';
    // Resize the blank without animating, so the sentence doesn't slide around.
    input.classList.add('is-resetting');
    fit();
    void input.offsetWidth;
    input.classList.remove('is-resetting');
    form.className = 'practice';
    setSpeak(null);
  }

  // Once checked, the nav button reads the full correct sentence with the system voice.
  function setSpeak(text) {
    if (!text && 'speechSynthesis' in window) speechSynthesis.cancel(); // the sentence is gone
    const can = text && 'speechSynthesis' in window;
    ctx.speak = can ? () => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR';
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } : null;
    ctx.onSpeakChange?.();
  }

  function show(animate) {
    const ex = drawExercise(ctx, current, isAvailable, lastVerbs);
    current = ex;
    form.hidden = !ex;
    empty.hidden = !!ex;
    if (!ex) { setSpeak(null); return; }
    if (!animate) { paint(ex); input.focus(); return; }
    // The same input keeps focus during the swap so the phone keyboard stays open.
    sentence.classList.add('is-out');
    setTimeout(() => {
      paint(ex);
      sentence.classList.remove('is-out');
      sentence.classList.add('is-in');
      nextFrame(() => sentence.classList.remove('is-in'));
      input.focus();
    }, SWAP_MS);
  }

  function shake() {
    form.classList.remove('is-shaking');
    void form.offsetWidth;
    form.classList.add('is-shaking');
  }

  function check() {
    // An empty field reveals the answer, counted as a miss.
    const r = input.value.trim()
      ? ctx.checker.check(current, input.value)
      : { verdict: 'wrong', expected: current.answers[0] };
    if (!r) { shake(); return; }
    // An accent-only slip counts as right: the accents are filled in.
    const right = r.verdict !== 'wrong';
    phase = 'checked';
    if (r.verdict === 'accent') { input.value = r.expected; }
    // Wrong: the typed text is struck through, the correct answer follows in accent.
    expected.textContent = right ? '' : r.expected;
    expected.hidden = right;
    fit();
    const cue = cueParts(current.cue);
    const name = formName(current.formId);
    const title = el('button', { type: 'button', class: 'verb-link' }, `${current.infinitive} · ${name}`);
    const shown = current;
    title.addEventListener('click', () => conjugationDialog(ctx, shown));
    caption.replaceChildren(line(title), ...(cue ? [line(...cue.map((p) => (p.italic ? el('em', {}, p.text) : p.text)))] : []));
    setSpeak(`${current.before}${current.answers[0]}${current.after}`);
    form.className = `practice is-checked ${right ? 'is-correct' : 'is-wrong'}`;
    if (!right) shake();
    // The answer counts for the verb's conjugation pattern, not for the verb.
    ctx.stats = record(ctx.stats, ctx.patterns.of(current.ref.verb), current.formId, right);
    ctx.store.saveStats(ctx.stats);
    ctx.touch?.();
  }

  form.addEventListener('submit', (e) => { // Enter in the field
    e.preventDefault();
    if (phase === 'answering') check(); else show(true);
    input.focus();
  });
  form.addEventListener('animationend', () => form.classList.remove('is-shaking'));
  input.addEventListener('input', fit);
  input.addEventListener('beforeinput', (e) => {
    // Lock the text once checked, but let Enter through: it submits the form.
    if (phase === 'checked' && e.inputType !== 'insertLineBreak') e.preventDefault();
  });

  // Tapping anywhere on the sentence focuses the blank (on iOS this is what
  // raises the keyboard). Keep focus on mousedown so the keyboard doesn't blink,
  // but only on touch screens: with a mouse, mousedown must start a selection.
  // Touch selection (long-press) doesn't go through mousedown.
  const coarse = matchMedia('(pointer: coarse)');
  const hasSelection = () => !(window.getSelection()?.isCollapsed ?? true);
  sentence.addEventListener('mousedown', (e) => {
    if (coarse.matches && e.target !== input) e.preventDefault();
  });
  // A click that ends a text selection must not steal focus and clear it.
  sentence.addEventListener('click', () => {
    if (document.activeElement !== input && !hasSelection()) input.focus();
  });

  // Swipe up (touch only) loads the next exercise, answered or not.
  const SWIPE_MIN = 60;
  let swipe = null;
  const active = () => !container.hidden && !form.hidden;
  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    swipe = e.touches.length === 1 && active() ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (!swipe) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipe.x;
    const dy = t.clientY - swipe.y;
    swipe = null;
    // Dragging a selection handle is not a swipe.
    if (hasSelection()) return;
    if (dy < -SWIPE_MIN && Math.abs(dy) > Math.abs(dx) * 1.5) show(true);
  }, { passive: true });
  document.addEventListener('touchcancel', () => { swipe = null; }, { passive: true });

  // Browsers may ignore the first focus() before the page is loaded or touched
  // (iOS needs a gesture to raise the keyboard): retry on load and first tap.
  const refocus = () => { if (active() && document.activeElement !== input) input.focus(); };
  window.addEventListener('load', refocus, { once: true });
  window.addEventListener('pageshow', refocus);
  document.addEventListener('touchend', refocus, { once: true, passive: true });

  const inSelection = (ex) => ex
    && ctx.selection.verbs.includes(ex.infinitive) && ctx.selection.forms.includes(ex.formId);

  show(false);

  return {
    onShow() {
      // The selection may have changed: keep the exercise if still valid.
      if (!inSelection(current)) show(false);
      else input.focus();
    },
    // A sync brought in another device's state. An exercise on screen stays,
    // answered or not; only the empty state is worth a new look, in case the
    // merged selection now has something to practise.
    onStateChange() {
      if (!current) show(false);
    },
  };
}
