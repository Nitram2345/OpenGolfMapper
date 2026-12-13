import { t } from '../i18n/de';

export type ToolId = 'pan' | 'site' | 'existing';

export interface Shell {
  mapEl: HTMLElement;
  panelEl: HTMLElement;
  statusEl: HTMLElement;
  setActiveTool(id: ToolId): void;
  setUndoState(canUndo: boolean, canRedo: boolean): void;
  onUndo(cb: () => void): void;
  onRedo(cb: () => void): void;
  onSettings(cb: () => void): void;
}

const TOOLS: [ToolId, string, 'toolPan' | 'toolSite' | 'toolExisting'][] = [
  ['pan', '✋', 'toolPan'],
  ['site', '⬚', 'toolSite'],
  ['existing', '🏠', 'toolExisting'],
];

export function createShell(root: HTMLElement, onTool: (id: ToolId) => void): Shell {
  root.innerHTML = `
    <div id="status" class="status"></div>
    <div id="map"></div>
    <nav class="toolbar">
      ${TOOLS.map(([id, icon, key]) => `<button data-tool="${id}"><span>${icon}</span><b>${t(key)}</b></button>`).join('')}
      <i class="sep"></i>
      <button data-act="undo" disabled><span>↶</span><b>${t('undo')}</b></button>
      <button data-act="redo" disabled><span>↷</span><b>${t('redo')}</b></button>
      <button data-act="settings" aria-label="${t('settings')}"><span>⚙</span><b>${t('settings')}</b></button>
    </nav>
    <aside id="panel" class="panel">
      <button class="panel-toggle" aria-label="${t('panelToggle')}">▾</button>
      <div class="panel-body"></div>
    </aside>`;
  const q = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const undoB = q<HTMLButtonElement>('[data-act=undo]');
  const redoB = q<HTMLButtonElement>('[data-act=redo]');
  const toolBtns = root.querySelectorAll<HTMLButtonElement>('[data-tool]');
  toolBtns.forEach((b) => (b.onclick = () => onTool(b.dataset.tool as ToolId)));
  q('.panel-toggle').onclick = () => q('#panel').classList.toggle('collapsed');
  return {
    mapEl: q('#map'),
    panelEl: q('.panel-body'),
    statusEl: q('#status'),
    setActiveTool: (id) => toolBtns.forEach((b) => b.classList.toggle('active', b.dataset.tool === id)),
    setUndoState(u, r) {
      undoB.disabled = !u;
      redoB.disabled = !r;
    },
    onUndo: (cb) => (undoB.onclick = cb),
    onRedo: (cb) => (redoB.onclick = cb),
    onSettings: (cb) => (q('[data-act=settings]').onclick = cb),
  };
}
