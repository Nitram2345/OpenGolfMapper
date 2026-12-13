import { t } from '../i18n/de';

export type ToolId = 'pan' | 'site' | 'existing' | 'facilities' | 'hole' | 'measure' | 'findings';

export interface Shell {
  mapEl: HTMLElement;
  panelEl: HTMLElement;
  statusEl: HTMLElement;
  setWarning(text: string | null): void;
  setActiveTool(id: ToolId): void;
  setUndoState(canUndo: boolean, canRedo: boolean): void;
  onUndo(cb: () => void): void;
  onRedo(cb: () => void): void;
  onSettings(cb: () => void): void;
  setProjectName(n: string): void;
  onRename(cb: (n: string) => void): void;
  onNew(cb: () => void): void;
  onExport(cb: () => void): void;
  onImport(cb: (file: File) => void): void;
  onRules(cb: () => void): void;
  toast(msg: string): void;
  root: HTMLElement;
  activeTool(): ToolId;
  setFindings(open: number, hard: number, ignored: number, onOpen: () => void): void;
}

const TOOLS: [ToolId, string, 'toolPan' | 'toolSite' | 'toolExisting' | 'toolFacilities' | 'toolHole' | 'toolMeasure' | 'toolFindings'][] = [
  ['pan', '✋', 'toolPan'],
  ['site', '⬚', 'toolSite'],
  ['existing', '🏠', 'toolExisting'],
  ['facilities', '🏠', 'toolFacilities'],
  ['hole', '⛳', 'toolHole'],
  ['measure', '📏', 'toolMeasure'],
  ['findings', '⚠', 'toolFindings'],
];

export function createShell(root: HTMLElement, onTool: (id: ToolId) => void): Shell {
  root.innerHTML = `
    <div id="status" class="status"></div>
    <button id="findings-badge" class="badge" hidden></button>
    <div id="warning" class="warning" role="alert" hidden></div>
    <div id="map"></div>
    <nav class="toolbar">
      ${TOOLS.map(([id, icon, key]) => `<button data-tool="${id}" aria-label="${t(key)}"><span>${icon}</span><b>${t(key)}</b></button>`).join('')}
      <i class="sep"></i>
      <button data-act="undo" aria-label="${t('undo')}" disabled><span>↶</span><b>${t('undo')}</b></button>
      <button data-act="redo" aria-label="${t('redo')}" disabled><span>↷</span><b>${t('redo')}</b></button>
      <button data-act="menu" aria-label="${t('menu')}"><span>☰</span><b>${t('menu')}</b></button>
      <button data-act="settings" aria-label="${t('settings')}"><span>⚙</span><b>${t('settings')}</b></button>
    </nav>
    <aside id="panel" class="panel">
      <button class="panel-toggle" aria-label="${t('panelToggle')}">▾</button>
      <div class="panel-body"></div>
    </aside>
    <dialog class="settings" id="menu">
      <h2>${t('menu')}</h2>
      <label>${t('projectName')}<input id="m-name"></label>
      <button data-m="new">${t('menuNew')}</button>
      <button data-m="export">${t('menuExport')}</button>
      <button data-m="import">${t('menuImport')}</button>
      <input id="m-file" type="file" accept=".json,application/json" hidden>
      <button data-m="rules">${t('menuRules')}</button>
      <button data-m="close">${t('close')}</button>
    </dialog>`;
  const q = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const undoB = q<HTMLButtonElement>('[data-act=undo]');
  const redoB = q<HTMLButtonElement>('[data-act=redo]');
  const toolBtns = root.querySelectorAll<HTMLButtonElement>('[data-tool]');
  toolBtns.forEach((b) => (b.onclick = () => onTool(b.dataset.tool as ToolId)));
  q('.panel-toggle').onclick = () => q('#panel').classList.toggle('collapsed');
  const menu = q<HTMLDialogElement>('#menu');
  const nameI = q<HTMLInputElement>('#m-name');
  const fileI = q<HTMLInputElement>('#m-file');
  const mBtn = (m: string) => q<HTMLButtonElement>(`[data-m=${m}]`);
  q('[data-act=menu]').onclick = () => menu.showModal();
  mBtn('close').onclick = () => menu.close();
  mBtn('import').onclick = () => fileI.click();
  let active: ToolId = 'pan';
  const badge = q<HTMLButtonElement>('#findings-badge');
  const fBtn = q<HTMLButtonElement>('[data-tool=findings]');
  let toastTimer: ReturnType<typeof setTimeout>;
  return {
    mapEl: q('#map'),
    panelEl: q('.panel-body'),
    statusEl: q('#status'),
    setWarning(text) {
      const w = q('#warning');
      w.textContent = text ?? '';
      w.hidden = !text;
    },
    root,
    activeTool: () => active,
    setFindings(open, hard, ignored, onOpen) {
      badge.hidden = open + ignored === 0;
      badge.textContent = `⚠ ${open}`;
      badge.classList.toggle('hard', hard > 0);
      badge.setAttribute('aria-label', `${t('findingsBadge')}: ${open}`);
      badge.onclick = onOpen;
      fBtn.firstElementChild!.textContent = `⚠ ${open}`;
      fBtn.classList.toggle('hard', hard > 0);
      fBtn.setAttribute('aria-label', `${t('toolFindings')}: ${open}`);
    },
    setActiveTool: (id) => (active = id, toolBtns.forEach((b) => b.classList.toggle('active', b.dataset.tool === id))),
    setUndoState(u, r) {
      undoB.disabled = !u;
      redoB.disabled = !r;
    },
    onUndo: (cb) => (undoB.onclick = cb),
    onRedo: (cb) => (redoB.onclick = cb),
    onSettings: (cb) => (q('[data-act=settings]').onclick = cb),
    setProjectName: (n) => (nameI.value = n),
    onRename: (cb) => (nameI.onchange = () => cb(nameI.value.trim() || t('untitled'))),
    onNew: (cb) => (mBtn('new').onclick = () => { menu.close(); cb(); }),
    onExport: (cb) => (mBtn('export').onclick = () => { menu.close(); cb(); }),
    onRules: (cb) => (mBtn('rules').onclick = () => { menu.close(); cb(); }),
    onImport(cb) {
      fileI.onchange = () => {
        const f = fileI.files?.[0];
        fileI.value = '';
        if (f) { menu.close(); cb(f); }
      };
    },
    toast(msg) {
      let el = root.querySelector<HTMLElement>('.toast');
      if (!el) root.append((el = Object.assign(document.createElement('div'), { className: 'toast', role: 'status' })));
      el.textContent = msg;
      el.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => (el!.hidden = true), 4000);
    },
  };
}
