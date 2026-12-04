// Exercise scheduling: pure functions over a `stats` object
// (keyed by "<pattern>|<formId>" → { seen, right, streak, box?, due?, first?, last?, n? }).
// No storage, no DOM.
//
// The review unit ("pair", "item") is a conjugation pattern × a form, not a
// verb × a form: verbs that conjugate alike are one piece of knowledge, and
// asking it once per verb would repeat the same question dozens of times. The
// verbs of a pattern supply the sentences. This module does not know what a
// pattern is: the caller passes `patternOf(verb)` (see core/patterns.js).
//
// Spaced repetition (Leitner-style): each answered pair sits in a box. A right
// answer moves it up one box and schedules its next review further out
// (INTERVAL_DAYS); a wrong answer drops it to box 0, due immediately. Due pairs
// are asked first, most overdue first; unseen pairs are introduced a few per
// day; when nothing is due, the weighted picker below chooses among seen pairs.

// Base weight every pair gets, so even mastered pairs come back occasionally.
const BASE_WEIGHT = 1;
// Extra weight scaled by the (smoothed) error rate: a pair always wrong tends to 1 + 4 = 5.
const ERROR_WEIGHT = 4;
// Laplace smoothing: acc = (right + PRIOR_RIGHT) / (seen + PRIOR_SEEN), so unseen = 0.5.
const PRIOR_RIGHT = 1;
const PRIOR_SEEN = 2;
// A current run of this many correct answers halves the weight.
const STREAK_THRESHOLD = 3;
const STREAK_FACTOR = 0.5;

// Review interval, in days, of boxes 1..5. Box 0 means "relearning": due now.
export const INTERVAL_DAYS = [1, 3, 7, 14, 30];
const MAX_BOX = INTERVAL_DAYS.length;
const DAY_MS = 24 * 60 * 60 * 1000;
// Unseen pairs introduced per day, and the chance that one is mixed in while
// reviews are due (when nothing is due, new pairs are introduced for certain).
// It was 8 when a pair was verb × form: of 66 verbs, 21 were plain -er verbs, so
// most "new" pairs repeated a known pattern. A pair is now pattern × form (37
// patterns), each one really new: 8 × 37/66 ≈ 4.5, rounded up, keeps the daily
// amount of new material (and of the reviews it causes) about what it was, and
// the whole programme still takes about as long (259 pairs / 5 ≈ 52 days,
// before 462 / 8 ≈ 58).
export const NEW_PER_DAY = 5;
const NEW_MIX = 0.25;

export function pairKey(pattern, formId) {
  return `${pattern}|${formId}`;
}

// Box after an answer: up one when right (to the top at most), back to 0 when wrong.
function nextBox(entry, isRight) {
  if (!isRight) return 0;
  return Math.min((entry?.box ?? Math.min(entry?.streak ?? 0, MAX_BOX)) + 1, MAX_BOX);
}

function dueAfter(box, now) {
  return box === 0 ? now : now + INTERVAL_DAYS[box - 1] * DAY_MS;
}

// When the pair was last answered. Entries saved before `last` existed get it
// from their schedule (`due` minus the box's interval), else from `first`,
// else 0. Never "now": on a device unused for months that would make stale
// data look newer than what another device has.
export function lastOf(entry) {
  if (Number.isFinite(entry?.last)) return entry.last;
  if (Number.isFinite(entry?.due) && entry.box >= 0 && entry.box <= MAX_BOX) {
    return Math.max(0, entry.due - (entry.box === 0 ? 0 : INTERVAL_DAYS[entry.box - 1] * DAY_MS));
  }
  return Math.max(0, entry?.first ?? 0);
}

export function record(stats, pattern, formId, isRight, now = Date.now()) {
  const key = pairKey(pattern, formId);
  const prev = stats?.[key] ?? { seen: 0, right: 0, streak: 0 };
  const box = nextBox(stats?.[key], isRight);
  return {
    ...stats,
    [key]: {
      seen: prev.seen + 1,
      right: prev.right + (isRight ? 1 : 0),
      streak: isRight ? prev.streak + 1 : 0,
      box,
      due: dueAfter(box, now),
      first: prev.first ?? now,
      last: now,
      // Sentence cursor: carried along, moved only by advanceCursor.
      ...(prev.n > 0 ? { n: prev.n } : {}),
    },
  };
}

// Sentence cursor of an item: how many corpus sentences it has consumed.
// `key` is the stats key as is. Works for an item not answered yet.
export function advanceCursor(stats, key, by = 1) {
  const prev = stats?.[key] ?? { seen: 0, right: 0, streak: 0 };
  return { ...stats, [key]: { ...prev, n: (prev.n ?? 0) + by } };
}

// Entries saved before spaced repetition have no schedule. Give them one from
// their current streak, counted from `now`, so nothing is flooded as due at
// once. They are not counted as introduced today (first = 0). Entries saved
// before `last` existed get it derived (lastOf) from what they had before this
// migration, not from the schedule just handed out. Complete entries are kept
// as they are.
export function migrate(stats, now = Date.now()) {
  const out = {};
  for (const [key, e] of Object.entries(stats ?? {})) {
    if (!(e.seen > 0)) { out[key] = e; continue; }
    let next = typeof e.last === 'number' ? e : { ...e, last: lastOf(e) };
    if (typeof e.due !== 'number') {
      const box = Math.min(e.streak ?? 0, MAX_BOX);
      next = { ...next, box, due: dueAfter(box, now), first: e.first ?? 0 };
    }
    out[key] = next;
  }
  return out;
}

const isDue = (entry, now) => entry?.seen > 0 && typeof entry.due === 'number' && entry.due <= now;

// Number of seen pairs due for review now, among the given patterns and forms.
export function dueCount(stats, patterns, forms, now = Date.now()) {
  let n = 0;
  for (const pattern of patterns) {
    for (const formId of forms) if (isDue(stats?.[pairKey(pattern, formId)], now)) n++;
  }
  return n;
}

// Unseen pairs already introduced today (local day), from first-answer times.
function newToday(stats, now) {
  const start = new Date(now).setHours(0, 0, 0, 0);
  let n = 0;
  for (const e of Object.values(stats ?? {})) if (typeof e.first === 'number' && e.first >= start) n++;
  return n;
}

export function weight(entry) {
  const seen = entry?.seen ?? 0;
  const right = entry?.right ?? 0;
  const streak = entry?.streak ?? 0;
  const acc = (right + PRIOR_RIGHT) / (seen + PRIOR_SEEN);
  let w = BASE_WEIGHT + ERROR_WEIGHT * (1 - acc);
  if (streak >= STREAK_THRESHOLD) w *= STREAK_FACTOR;
  return w;
}

// Which verb supplies the sentence. Not the verb this pair was shown with last
// time, and preferably not the verb of the previous exercise either: the
// pattern is the same, so the variety has to come from the verb.
function pickVerb(verbs, lastForPair, previousVerb, random) {
  let pool = verbs;
  for (const skip of [lastForPair, previousVerb]) {
    const rest = pool.filter((v) => v !== skip);
    if (rest.length > 0) pool = rest;
  }
  return pool[Math.min(Math.floor(random() * pool.length), pool.length - 1)];
}

/**
 * Picks the next exercise: first the pair (pattern × form), then a verb.
 * Returns { pattern, formId, verb }, or null when nothing can be asked.
 *
 * selection        { verbs, forms }: what the learner switched on (per verb)
 * opts.patternOf   verb -> pattern id (default: each verb is its own pattern)
 * opts.isAvailable (verb, formId) -> can a sentence be built?
 * opts.avoid       { pattern, formId, verb? } of the previous exercise
 * opts.lastVerb    pair key -> verb that pair was last shown with, if known
 * opts.random, opts.now
 *
 * A pair is eligible when at least one selected verb of its pattern is
 * available for the form; only those verbs can then be drawn. A pattern with
 * no selected verb is never asked, whatever its statistics say.
 */
export function pick(selection, stats, opts = {}) {
  const random = opts.random ?? Math.random;
  const avoid = opts.avoid ?? null;
  const isAvailable = opts.isAvailable ?? (() => true);
  const patternOf = opts.patternOf ?? ((verb) => verb);
  const lastVerb = opts.lastVerb ?? (() => undefined);
  const now = opts.now ?? Date.now();
  // Pairs in selection order (first verb of each pattern, then forms).
  const byKey = new Map();
  for (const verb of selection?.verbs ?? []) {
    const pattern = patternOf(verb);
    if (pattern == null) continue;
    for (const formId of selection?.forms ?? []) {
      if (!isAvailable(verb, formId)) continue;
      const key = pairKey(pattern, formId);
      if (!byKey.has(key)) byKey.set(key, { key, pattern, formId, verbs: [] });
      byKey.get(key).verbs.push(verb);
    }
  }
  const eligible = [...byKey.values()];
  if (eligible.length === 0) return null;
  let pool = eligible;
  if (avoid && eligible.length > 1) {
    const rest = eligible.filter((p) => !(p.pattern === avoid.pattern && p.formId === avoid.formId));
    if (rest.length > 0) pool = rest;
  }
  const entryOf = (p) => stats?.[p.key];
  const due = pool.filter((p) => isDue(entryOf(p), now));
  const unseen = pool.filter((p) => !(entryOf(p)?.seen > 0));
  const canIntroduce = unseen.length > 0 && newToday(stats, now) < NEW_PER_DAY;

  const withVerb = (p) => ({
    pattern: p.pattern,
    formId: p.formId,
    verb: pickVerb(p.verbs, lastVerb(p.key), avoid?.verb, random),
  });

  if (due.length > 0 && !(canIntroduce && random() < NEW_MIX)) {
    // Most overdue first; ties keep selection order.
    return withVerb(due
      .map((p, i) => ({ p, i, d: entryOf(p).due }))
      .sort((a, b) => a.d - b.d || a.i - b.i)[0].p);
  }
  if (canIntroduce) return withVerb(unseen[Math.min(Math.floor(random() * unseen.length), unseen.length - 1)]);

  // Nothing due and no new pairs allowed today: extra practice, weighted by
  // weakness, among the pairs already seen (all pairs if none has been).
  const seen = pool.filter((p) => entryOf(p)?.seen > 0);
  if (seen.length > 0) pool = seen;
  const weights = pool.map((p) => weight(entryOf(p)));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r < 0) return withVerb(pool[i]);
  }
  return withVerb(pool[pool.length - 1]);
}

// Totals and one line per pair, for the given patterns and forms.
export function summary(stats, patterns, forms) {
  const pairs = [];
  let total = 0;
  let right = 0;
  for (const pattern of patterns) {
    for (const formId of forms) {
      const e = stats?.[pairKey(pattern, formId)];
      const seen = e?.seen ?? 0;
      const r = e?.right ?? 0;
      total += seen;
      right += r;
      pairs.push({ pattern, formId, seen, right: r, rate: seen > 0 ? r / seen : null });
    }
  }
  return { total, right, rate: total > 0 ? right / total : null, pairs };
}

export function weakest(stats, patterns, forms, n = 5, minSeen = 3) {
  return summary(stats, patterns, forms)
    .pairs.map((p, i) => ({ p, i }))
    .filter(({ p }) => p.seen >= minSeen && p.seen > 0)
    .sort((a, b) => a.p.rate - b.p.rate || b.p.seen - a.p.seen || a.i - b.i)
    .slice(0, n)
    .map(({ p }) => p);
}
