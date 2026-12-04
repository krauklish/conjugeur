// Progress view: summary, weakest pairs, pattern × form success table.
// Statistics are kept per conjugation pattern (see core/patterns.js); a pattern
// is shown as its model verb and how many other verbs conjugate like it.

import { el } from './dom.js';
import { S, pct, summaryLine, dueLine, shortForm, formTitle, patternLabel } from './strings.js';
import { summary, weakest, dueCount } from '../core/scheduler.js';

export function mountProgress(container, ctx) {
  const line = el('p');
  const due = el('p');
  const weak = el('div', { class: 't-caption' });
  const table = el('table', { class: 't-caption' });
  const clear = el('button', { type: 'button', class: 'link t-caption' }, S.progress.clear);

  container.append(
    el('h1', { class: 't-display' }, S.progress.title),
    el('section', {}, line, due),
    el('section', {}, el('div', { class: 'row' }, el('span', { }, S.progress.review)), weak),
    el('section', {},
      el('div', { class: 'row' }, el('span', { }, S.progress.table)),
      el('div', { class: 'table-wrap' }, table)),
    el('section', {}, clear),
  );

  function render() {
    const patterns = ctx.patterns.ids;
    const label = (id) => patternLabel(ctx.patterns.model(id), ctx.patterns.verbsOf(id).length);
    const forms = ctx.allForms;
    const formIds = forms.map((f) => f.id);
    const sum = summary(ctx.stats, patterns, formIds);
    line.textContent = summaryLine(sum.total, sum.rate);
    due.textContent = sum.total ? dueLine(dueCount(ctx.stats, patterns, formIds)) : '';

    const worst = weakest(ctx.stats, patterns, formIds, 5, 3);
    weak.replaceChildren(worst.length
      ? el('ul', { class: 'list' }, ...worst.map((p) => el('li', {},
        el('span', { lang: 'fr' }, label(p.pattern)),
        el('span', {}, formTitle(p.formId).toLowerCase()),
        el('span', {}, pct(p.rate)))))
      : el('p', {}, S.progress.notEnough));

    const cell = new Map(sum.pairs.map((p) => [`${p.pattern}|${p.formId}`, p]));
    const head = el('tr', {}, el('th', { scope: 'col' }, S.progress.verb),
      ...forms.map((f) => el('th', { scope: 'col', title: formTitle(f.id) },
        el('abbr', { title: formTitle(f.id) }, shortForm(f.id)))));
    const rows = patterns.map((id) => el('tr', {}, el('td', { lang: 'fr' }, label(id)),
      ...forms.map((f) => {
        const p = cell.get(`${id}|${f.id}`);
        return el('td', {}, p && p.seen && p.rate != null ? String(Math.round(p.rate * 100)) : S.progress.unseen);
      })));
    table.replaceChildren(el('thead', {}, head), el('tbody', {}, ...rows));
  }

  clear.addEventListener('click', () => {
    if (!confirm(S.progress.confirmClear)) return;
    ctx.store.clearStats();
    // Not {}: the store keeps sentence cursors through a clear.
    ctx.stats = ctx.store.loadStats();
    ctx.touch?.();
    render();
  });

  render();
  return { onShow: render, onStateChange: render };
}
