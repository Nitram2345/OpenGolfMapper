import { DEBOUNCE_MS } from '../config';
import { t } from '../i18n/de';
import type { Project } from '../project/model';
import type { Store } from '../state/store';
import type { Shell } from '../ui/shell';
import { cardRows } from './scorecard';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { textContent: text }, props);

/** Scorecard view: side panel in Layout A, dialog in Layout B. Recomputes after the last store change. */
export function createScorecardUi(store: Store<Project>, shell: Shell): { setPanelActive(on: boolean): void; openDialog(): void } {
  const dlg = el('dialog', '', { className: 'settings scorecard' });
  shell.root.append(dlg);
  let panelOn = false, timer: ReturnType<typeof setTimeout> | undefined, last = '';
  const view = (rows: ReturnType<typeof cardRows>): HTMLElement => {
    const root = el('div', '', { className: 'scorecard' }), wrap = el('div', '', { className: 'wrap' }), table = el('table'), head = el('tr');
    head.append(...['cardHole', 'Par', 'cardWhite', 'cardYellow', 'cardRed', 'Hcp'].map((k) => el('th', k === 'Par' || k === 'Hcp' ? k : t(k as 'cardHole'))));
    table.append(head);
    for (const r of rows) {
      const tr = el('tr', '', { className: r.kind }), first = el('td', r.label);
      if (r.name) first.append(el('small', r.name));
      tr.append(first, ...[r.par, r.white, r.yellow, r.red, r.hcp ?? ''].map((v) => el('td', String(v))));
      table.append(tr);
    }
    wrap.append(table);
    root.append(el('h2', t('toolScorecard')), rows.length ? wrap : el('p', t('cardEmpty')));
    return root;
  };
  const render = (force = false) => {
    const rows = cardRows(store.get()), key = JSON.stringify(rows);
    if (!force && key === last) return;
    last = key;
    if (panelOn) shell.panelEl.replaceChildren(view(rows));
    if (dlg.open) dlg.replaceChildren(view(rows), el('button', t('close'), { onclick: () => dlg.close() }));
  };
  store.subscribe(() => { if (panelOn || dlg.open) { clearTimeout(timer); timer = setTimeout(() => render(), DEBOUNCE_MS); } });
  return {
    setPanelActive: (on) => { const was = panelOn; panelOn = on; if (on) render(true); else if (was) shell.panelEl.replaceChildren(); },
    openDialog: () => { dlg.showModal(); render(true); },
  };
}
