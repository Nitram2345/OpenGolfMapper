import { t } from '../i18n/de';

export type ToolId = 'pan' | 'site' | 'existing' | 'facilities' | 'hole' | 'measure' | 'findings' | 'score' | 'scorecard';

export interface Shell {
  mapEl: HTMLElement;
  panelEl: HTMLElement;
  statusEl: HTMLElement;
  setWarning(text: string | null): void;
  /** Live distance/height line at the top of the panel while dragging; null hides it. */
  setReadout(text: string | null): void;
  setActiveTool(id: ToolId): void;
  setUndoState(canUndo: boolean, canRedo: boolean): void;
  onUndo(cb: () => void): void;
  onRedo(cb: () => void): void;
  onSettings(cb: () => void): void;
  onImageryToggle(cb: () => void): void;
  onImageryOpacity(cb: (v: number) => void): void;
  setImagery(on: boolean, opacity: number): void;
  setProjectName(n: string): void;
  onRename(cb: (n: string) => void): void;
  onClubs(cb: () => void): void;
  onRules(cb: () => void): void;
  toast(msg: string): void;
  root: HTMLElement;
  activeTool(): ToolId;
  setFindings(open: number, hard: number, ignored: number, onOpen: () => void): void;
}

const TOOLS: [ToolId, string, 'toolPan' | 'toolSite' | 'toolExisting' | 'toolFacilities' | 'toolHole' | 'toolMeasure' | 'toolFindings' | 'toolScore' | 'toolScorecard'][] = [
  ['pan', '✋', 'toolPan'],
  ['site', '⬚', 'toolSite'],
  ['existing', '🌳', 'toolExisting'],
  ['facilities', '🏠', 'toolFacilities'],
  ['hole', '⛳', 'toolHole'],
  ['measure', '📏', 'toolMeasure'],
  ['findings', '⚠', 'toolFindings'],
  ['score', '🏆', 'toolScore'],
  ['scorecard', '📋', 'toolScorecard'],
];

export function createShell(root: HTMLElement, onTool: (id: ToolId) => void): Shell {
  root.innerHTML = `
    <div id="status" class="status"></div>
    <button id="findings-badge" class="badge" hidden></button>
    <div id="warning" class="warning" role="alert" hidden></div>
    <div id="map"></div>
    <div class="img-ctl">
      <button data-act="imagery" aria-label="${t('imageryToggle')}" title="${t('imageryToggle')}" aria-pressed="false">🛰<small></small></button>
      <label class="img-op" hidden>${t('imageryOpacity')} <output></output><input type="range" min="0" max="100"></label>
    </div>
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
      <div class="readout" role="status" hidden></div>
      <div class="panel-body"></div>
    </aside>
    <dialog class="settings" id="menu">
      <h2>${t('menu')}</h2>
      <button data-m="clubs">${t('menuClubs')}</button>
      <label>${t('projectName')}<input id="m-name"></label>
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
  const mBtn = (m: string) => q<HTMLButtonElement>(`[data-m=${m}]`);
  q('[data-act=menu]').onclick = () => menu.showModal();
  mBtn('close').onclick = () => menu.close();
  const imgB = q<HTMLButtonElement>('[data-act=imagery]');
  const imgOp = q<HTMLElement>('.img-op');
  const imgR = q<HTMLInputElement>('.img-op input');
  const imgO = q<HTMLOutputElement>('.img-op output');
  const wideMq = matchMedia('(min-width: 1024px)');
  let lastImg: [boolean, number] = [false, 0.6];
  wideMq.addEventListener('change', () => api.setImagery(...lastImg));
  let active: ToolId = 'pan';
  const badge = q<HTMLButtonElement>('#findings-badge');
  const fBtn = q<HTMLButtonElement>('[data-tool=findings]');
  let toastTimer: ReturnType<typeof setTimeout>;
  const api: Shell = {
    mapEl: q('#map'),
    panelEl: q('.panel-body'),
    statusEl: q('#status'),
    setWarning(text) {
      const w = q('#warning');
      w.textContent = text ?? '';
      w.hidden = !text;
    },
    setReadout(text) {
      const r = q('.readout');
      r.textContent = text ?? '';
      r.hidden = !text;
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
    onImageryToggle: (cb) => (imgB.onclick = cb),
    onImageryOpacity: (cb) => (imgR.oninput = () => ((imgO.textContent = `${imgR.value} %`), cb(Number(imgR.value) / 100))),
    setImagery(on, opacity) {
      lastImg = [on, opacity];
      const pct = Math.round(opacity * 100);
      const phone = !wideMq.matches;
      imgB.querySelector('small')!.textContent = phone && on ? String(pct) : '';
      const lbl = phone ? (on ? t('imageryStep', { pct }) : t('imageryOff')) : t('imageryToggle');
      imgB.setAttribute('aria-label', lbl);
      imgB.title = lbl;
      imgB.classList.toggle('active', on);
      imgB.setAttribute('aria-pressed', String(on));
      imgOp.hidden = !on;
      imgR.value = String(Math.round(opacity * 100));
      imgO.textContent = `${imgR.value} %`;
    },
    onSettings: (cb) => (q('[data-act=settings]').onclick = cb),
    setProjectName: (n) => (nameI.value = n),
    onRename: (cb) => (nameI.onchange = () => cb(nameI.value.trim() || t('untitled'))),
    onClubs: (cb) => (mBtn('clubs').onclick = () => { menu.close(); cb(); }),
    onRules: (cb) => (mBtn('rules').onclick = () => { menu.close(); cb(); }),
    toast(msg) {
      let el = root.querySelector<HTMLElement>('.toast');
      if (!el) root.append((el = Object.assign(document.createElement('div'), { className: 'toast', role: 'status' })));
      el.textContent = msg;
      el.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => (el!.hidden = true), 4000);
    },
  };
  return api;
}
