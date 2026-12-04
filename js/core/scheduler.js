// Exercise scheduling: pure functions over a `stats` object
// (keyed by "<infinitive>|<formId>" → { seen, right, streak, box?, due?, first?, last?, n? }).
// No storage, no DOM.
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
export const NEW_PER_DAY = 8;
const NEW_MIX = 0.25;

export function pairKey(verb, formId) {
  return `${verb}|${formId}`;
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

export function record(stats, verb, formId, isRight, now = Date.now()) {
  const key = pairKey(verb, formId);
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

// Number of seen pairs due for review now, among the given verbs and forms.
export function dueCount(stats, verbs, forms, now = Date.now()) {
  let n = 0;
  for (const verb of verbs) {
    for (const formId of forms) if (isDue(stats?.[pairKey(verb, formId)], now)) n++;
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

export function pick(selection, stats, opts = {}) {
  const random = opts.random ?? Math.random;
  const avoid = opts.avoid ?? null;
  const isAvailable = opts.isAvailable ?? (() => true);
  const now = opts.now ?? Date.now();
  const eligible = [];
  for (const verb of selection?.verbs ?? []) {
    for (const formId of selection?.forms ?? []) {
      if (isAvailable(verb, formId)) eligible.push({ verb, formId });
    }
  }
  if (eligible.length === 0) return null;
  let pool = eligible;
  if (avoid && eligible.length > 1) {
    const rest = eligible.filter((p) => !(p.verb === avoid.verb && p.formId === avoid.formId));
    if (rest.length > 0) pool = rest;
  }
  const entryOf = (p) => stats?.[pairKey(p.verb, p.formId)];
  const due = pool.filter((p) => isDue(entryOf(p), now));
  const unseen = pool.filter((p) => !(entryOf(p)?.seen > 0));
  const canIntroduce = unseen.length > 0 && newToday(stats, now) < NEW_PER_DAY;

  if (due.length > 0 && !(canIntroduce && random() < NEW_MIX)) {
    // Most overdue first; ties keep selection order.
    return due
      .map((p, i) => ({ p, i, d: entryOf(p).due }))
      .sort((a, b) => a.d - b.d || a.i - b.i)[0].p;
  }
  if (canIntroduce) return unseen[Math.min(Math.floor(random() * unseen.length), unseen.length - 1)];

  // Nothing due and no new pairs allowed today: extra practice, weighted by
  // weakness, among the pairs already seen (all pairs if none has been).
  const seen = pool.filter((p) => entryOf(p)?.seen > 0);
  if (seen.length > 0) pool = seen;
  const weights = pool.map((p) => weight(entryOf(p)));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r < 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export function summary(stats, verbs, forms) {
  const pairs = [];
  let total = 0;
  let right = 0;
  for (const verb of verbs) {
    for (const formId of forms) {
      const e = stats?.[pairKey(verb, formId)];
      const seen = e?.seen ?? 0;
      const r = e?.right ?? 0;
      total += seen;
      right += r;
      pairs.push({ verb, formId, seen, right: r, rate: seen > 0 ? r / seen : null });
    }
  }
  return { total, right, rate: total > 0 ? right / total : null, pairs };
}

export function weakest(stats, verbs, forms, n = 5, minSeen = 3) {
  return summary(stats, verbs, forms)
    .pairs.map((p, i) => ({ p, i }))
    .filter(({ p }) => p.seen >= minSeen && p.seen > 0)
    .sort((a, b) => a.p.rate - b.p.rate || b.p.seen - a.p.seen || a.i - b.i)
    .slice(0, n)
    .map(({ p }) => p);
}
