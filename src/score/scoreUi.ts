import { t } from '../i18n/de';
import type { Project } from '../project/model';
import type { Store } from '../state/store';
import type { Shell } from '../ui/shell';
import { computeScore } from './score';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { textContent: text }, props);

/** Score view: side panel in Layout A, dialog in Layout B. Recomputes 300 ms after the last store change. */
export function createScoreUi(store: Store<Project>, shell: Shell): { setPanelActive(on: boolean): void; openDialog(): void } {
  const dlg = el('dialog', '', { className: 'settings score' });
  shell.root.append(dlg);
  let panelOn = false, timer: ReturnType<typeof setTimeout> | undefined;
  let last = '';
  const view = (s: ReturnType<typeof computeScore>): HTMLElement => {
    const root = el('div', '', { className: 'score' });
    root.append(el('h2', t('scoreTitle')), el('p', t('scoreTotal', { pts: String(s.total).replace('.', ','), max: s.max }), { className: 'total' }));
    for (const q of s.parts) {
      const bar = el('div', '', { className: 'bar' }), fill = el('div');
      fill.style.width = `${(q.points / q.max) * 100}%`;
      bar.append(fill);
      root.append(el('h3', `${t(`scorePart_${q.key}`)}: ${String(q.points).replace('.', ',')}/${q.max}`), bar);
      const ul = el('ul');
      ul.append(...q.details.map((d) => el('li', d)));
      root.append(ul);
    }
    root.append(el('h3', t('scoreRelocated')));
    const ul = el('ul');
    if (!s.relocated.length) ul.append(el('li', t('scoreRelocatedNone')));
    s.relocated.forEach((r, i) => ul.append(el('li', t('scoreRelocatedItem', { n: i + 1, m: Math.round(r.lengthM) }))));
    root.append(ul);
    return root;
  };
  const render = (force = false) => {
    const s = computeScore(store.get()), key = JSON.stringify(s);
    if (!force && key === last) return; // unchanged: keep DOM and scroll position
    last = key;
    if (panelOn) shell.panelEl.replaceChildren(view(s));
    if (dlg.open) dlg.replaceChildren(view(s), el('button', t('close'), { onclick: () => dlg.close() }));
  };
  store.subscribe(() => { if (panelOn || dlg.open) { clearTimeout(timer); timer = setTimeout(() => render(), 300); } });
  return {
    setPanelActive: (on) => { const was = panelOn; panelOn = on; if (on) render(true); else if (was) shell.panelEl.replaceChildren(); }, // only clear what we own
    openDialog: () => { dlg.showModal(); render(true); },
  };
}
