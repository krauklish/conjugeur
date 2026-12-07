// Bootstrap: data -> generator + checker, app shell with a view registry.

import { VERBS } from './data/verbs.js';
import { FORMS, SIMPLE_FORM_IDS } from './data/forms.js';
import { PATTERN_MODELS, PATTERN_ALONE } from './data/patterns.js';
import { SUBJECTS } from './data/subjects.js';
import { FRAMES } from './data/frames.js';
import { COMPLEMENTS } from './data/complements.js';
import { CORPUS } from './data/corpus/index.js';
import { createGenerator } from './core/generator.js';
import { createCorpus } from './core/corpus.js';
import { createChecker } from './core/checker.js';
import { createStore } from './core/store.js';
import { createSync, createSyncSettings, parseKey } from './core/sync.js';
import { SYNC_URL } from './config.js';
import { startSyncTriggers, timedFetch } from './sync-triggers.js';
import { migrate } from './core/scheduler.js';
import { createPatterns } from './core/patterns.js';
import { rekeyStats, rekeyState } from './core/rekey.js';
import { el, nextFrame } from './ui/dom.js';
import { S } from './ui/strings.js';
import { createConjugator } from './core/conjugator.js';
import { mountPractice } from './ui/practice.js';
import { mountSettings } from './ui/settings.js';
import { mountProgress } from './ui/progress.js';
import { registerServiceWorker } from './sw-register.js';

const FADE_MS = 200;

const ALL_VERBS = VERBS.map((v) => v.inf);
const ALL_FORM_IDS = FORMS.map((f) => f.id);
const store = createStore();
// Which verbs conjugate alike: the review unit is pattern × form.
const patterns = createPatterns({ verbs: VERBS, models: PATTERN_MODELS, alone: PATTERN_ALONE, simpleFormIds: SIMPLE_FORM_IDS });

// Saved statistics as the app uses them: with a schedule (migrate), then under
// pattern keys (rekeyStats; it combines the schedules, so it comes second).
// Both steps leave up-to-date statistics as they are.
const loadStats = () => rekeyStats(migrate(store.loadStats()), patterns.of);

// Shared state. Views read ctx.selection on every new exercise; the settings
// view mutates it in place (it stays one object).
const ctx = {
  store,
  allVerbs: ALL_VERBS,
  patterns,
  allForms: FORMS,
  verbGroups: new Map(VERBS.map((v) => [v.inf, v.group])),
  stats: loadStats(),
  generator: createGenerator({ verbs: VERBS, subjects: SUBJECTS, frames: FRAMES, complements: COMPLEMENTS }),
  // Pre-written sentences for the patterns that have them; the others use the generator.
  corpus: createCorpus({ packs: CORPUS, verbs: VERBS }),
  checker: createChecker({ verbs: VERBS }),
  conjugator: createConjugator(VERBS),
  selection: store.loadSelection(ALL_VERBS, ALL_FORM_IDS),
};

// Entries saved before spaced repetition get their schedule, and entries saved
// per verb move to their pattern, now and once: saved even when nothing is left,
// so that no verb key stays behind.
if (JSON.stringify(ctx.stats) !== JSON.stringify(store.loadStats())) store.saveStats(ctx.stats);

// Replaces arr's contents in place: views hold on to ctx.selection's arrays.
const assign = (arr, items) => arr.splice(0, arr.length, ...items);

// After a sync replaced the saved state: reload what is held in memory, right
// away, so the next answer is not recorded on top of stale statistics. The
// exercise on screen is left alone; start() adds the view refresh.
let refreshView = () => {};
function reloadFromStore() {
  ctx.stats = loadStats();
  const selection = store.loadSelection(ALL_VERBS, ALL_FORM_IDS);
  assign(ctx.selection.verbs, selection.verbs);
  assign(ctx.selection.forms, selection.forms);
  refreshView();
}

// Cross-device sync. With an empty SYNC_URL it is inert: `available` is false,
// no request is ever made and the settings view shows nothing about it.
ctx.sync = createSync({
  url: SYNC_URL,
  fetch: timedFetch,
  store,
  settings: createSyncSettings(),
  isOnline: () => navigator.onLine !== false,
  onLocalChange: reloadFromStore,
  // A device on the previous version may upload verb keys at any time: every
  // merge result is moved to pattern keys before it is stored or uploaded.
  normalize: (state) => rekeyState(state, patterns.of),
});
// Views call this after saving a change, to schedule a sync.
ctx.touch = startSyncTriggers(ctx.sync);

// View registry: { id, label, mount(container, ctx) -> { onShow? }? , onShow? }.
// First entry is shown at start.
const VIEWS = [
  { id: 'practice', label: S.views.practice, mount: mountPractice },
  { id: 'settings', label: S.views.settings, mount: mountSettings },
  { id: 'progress', label: S.views.progress, mount: mountProgress },
];

const NAV_ORDER = ['progress', 'practice', 'settings'];

function start(root) {
  const nav = el('nav', { 'aria-label': S.navLabel });

  const views = new Map();
  for (const v of VIEWS) {
    const button = el('button', { type: 'button', class: `nav-button nav-${v.id}`, 'aria-label': v.label },
      el('span', { class: 'icon', 'aria-hidden': 'true' }));
    button.addEventListener('click', () => {
      // Practice view, answer shown: the middle button reads the sentence aloud.
      if (v.id === 'practice' && speakMode()) ctx.speak(); else go(v.id);
    });
    const container = el('main', { class: 'view', id: `view-${v.id}`, hidden: true });
    views.set(v.id, { def: v, button, container, api: null });
  }
  // Nav order follows the Figma (progress, practice, settings), not the view order.
  nav.append(...NAV_ORDER.map((id) => views.get(id).button));
  root.append(nav, ...[...views.values()].map((v) => v.container));

  let current = null;
  const speakMode = () => current === 'practice' && !!ctx.speak;
  // The practice button shows a speaker instead of the cursor while it can speak.
  const practiceButton = views.get('practice').button;
  const updateSpeak = () => {
    const on = speakMode();
    practiceButton.classList.toggle('is-speak', on);
    practiceButton.setAttribute('aria-label', on ? S.speak : S.views.practice);
  };
  ctx.onSpeakChange = updateSpeak;
  function mountIfNeeded(entry) {
    if (!entry.api) entry.api = entry.def.mount(entry.container, ctx) ?? {};
  }
  function onShow(entry) {
    (entry.api.onShow ?? entry.def.onShow)?.call(entry.def, ctx);
  }
  function mark(id) {
    for (const [vid, v] of views) {
      if (vid === id) v.button.setAttribute('aria-current', 'page');
      else v.button.removeAttribute('aria-current');
    }
  }

  // The URL hash names the view (/#settings). The default view uses no hash.
  function syncHash(id, push) {
    const url = new URL(location.href);
    url.hash = id === VIEWS[0].id ? '' : id;
    if (url.href === location.href) return;
    if (push) history.pushState(null, '', url);
    else history.replaceState(null, '', url);
  }

  function go(id, { push = true } = {}) {
    if (id === current) return;
    const to = views.get(id);
    syncHash(id, push);
    mark(id);
    if (!current) {
      current = id;
      updateSpeak();
      to.container.hidden = false;
      mountIfNeeded(to);
      return;
    }
    const from = views.get(current);
    current = id;
    updateSpeak();
    from.container.classList.add('is-leaving');
    setTimeout(() => {
      from.container.hidden = true;
      from.container.classList.remove('is-leaving');
      const fresh = !to.api;
      to.container.classList.add('is-entering');
      to.container.hidden = false;
      mountIfNeeded(to);
      if (!fresh) onShow(to);
      nextFrame(() => to.container.classList.remove('is-entering'));
    }, FADE_MS);
  }

  // A sync changed the saved state: the visible view shows the new data.
  // Hidden views catch up in their onShow. Views decide what is safe to
  // redraw (the practice view never replaces an exercise in progress).
  refreshView = () => views.get(current)?.api?.onStateChange?.();

  // A pairing link carries the sync key as #sync=<key>: in the fragment, so it
  // is never sent to a server. It is taken out of the address bar (and of the
  // history entry) before anything else, then the settings view opens, where
  // the result shows. Asked first: a link from someone else would otherwise
  // silently mix their progress into this device's.
  function consumePairing() {
    const m = /^#sync=(.*)$/.exec(location.hash);
    if (!m) return;
    const usable = ctx.sync.available && parseKey(m[1]);
    history.replaceState(null, '', `${location.pathname}${location.search}${usable ? '#settings' : ''}`);
    const key = usable || null;
    if (!key || key === ctx.sync.key()) return;
    // After the view is on screen, not on a blank page.
    setTimeout(() => {
      if (!confirm(S.sync.confirmJoin)) return;
      ctx.sync.join(key);
      ctx.sync.run();
    }, 0);
  }

  // Opens the view named by the hash, if any; unknown hashes fall back to the default.
  const fromHash = () => {
    consumePairing();
    const id = location.hash.slice(1);
    return views.has(id) ? id : VIEWS[0].id;
  };
  window.addEventListener('hashchange', () => go(fromHash(), { push: false }));
  go(fromHash(), { push: false });
  registerServiceWorker();
}

// Sizes the app to the visible area, so the practice view's button sits above
// the on-screen keyboard. Android Chrome also resizes via interactive-widget in
// the viewport meta; iOS only reports it through visualViewport.
function followViewport(root) {
  const vv = window.visualViewport;
  if (!vv) return;
  const sync = () => {
    root.style.setProperty('--app-h', `${vv.height}px`);
    // iOS pans the page when the keyboard opens; the practice view fits, so pin it.
    if (!document.getElementById('view-practice')?.hidden) window.scrollTo(0, 0);
  };
  vv.addEventListener('resize', sync);
  sync();
}

const root = document.getElementById('app');
followViewport(root);
start(root);
