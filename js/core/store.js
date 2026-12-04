// localStorage wrapper. Never throws: on any storage problem it keeps working
// from an in-memory copy for the session.

// New fields are added to this key (see state.js); older saved data loads as is.
const KEY = 'conjugeur.v1';

import { sanitize, sanitizeStats, clearedStats } from './state.js';

export function createStore(storage = globalThis.localStorage) {
  let state = null; // in-memory copy, source of truth after first read

  function read() {
    if (state) return state;
    let raw = null;
    try {
      const text = storage?.getItem(KEY);
      if (typeof text === 'string') raw = JSON.parse(text);
    } catch {
      raw = null;
    }
    state = sanitize(raw);
    return state;
  }

  function write() {
    try {
      storage?.setItem(KEY, JSON.stringify(state));
    } catch {
      // quota / blocked: keep the in-memory copy
    }
  }

  return {
    loadSelection(allVerbs = [], allForms = []) {
      const { off } = read();
      const offV = new Set(off.verbs);
      const offF = new Set(off.forms);
      return {
        verbs: allVerbs.filter((v) => !offV.has(v)),
        forms: allForms.filter((f) => !offF.has(f)),
      };
    },
    saveSelection(selection, allVerbs = [], allForms = [], now = Date.now()) {
      read();
      // Stamped so that, between devices, the selection saved last wins.
      state.offAt = now;
      const onV = new Set(selection?.verbs ?? []);
      const onF = new Set(selection?.forms ?? []);
      state.off = {
        verbs: allVerbs.filter((v) => !onV.has(v)),
        forms: allForms.filter((f) => !onF.has(f)),
      };
      write();
    },
    loadStats() {
      return structuredClone(read().stats);
    },
    saveStats(stats) {
      read();
      state.stats = sanitizeStats(stats);
      write();
    },
    // Also records when: merged into another device's state, the reset then
    // removes what that device answered before it. Never moves backwards.
    // Sentence cursors are kept (see state.js), so reload stats after this.
    clearStats(now = Date.now()) {
      read();
      state.stats = clearedStats(state.stats);
      state.resetAt = Math.max(state.resetAt, now);
      write();
    },
    // Whole persisted state as a plain object (a copy), for merging and sync.
    loadState() {
      return structuredClone(read());
    },
    // Replace everything, typically with merge(loadState(), remote). Callers
    // holding stats or a selection in memory must reload them afterwards.
    replaceState(next) {
      state = sanitize(next);
      write();
    },
  };
}
