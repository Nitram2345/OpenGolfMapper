import { t } from '../i18n/de';
import { IMAGERY_PRESETS } from '../map/imagery';

export interface Settings {
  imagery: 'none' | 'esri' | `wms:${string}`;
  esriKey: string;
  overpassUrl: string;
  imageryOpacity: number;
  imageryOn: boolean;
}

const KEY = 'ogm.settings';
const DEFAULTS: Settings = { imagery: 'none', esriKey: '', overpassUrl: '', imageryOpacity: 0.6, imageryOn: true };

export function loadSettings(): Settings {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
    const str = (k: 'imagery' | 'esriKey' | 'overpassUrl'): any => (typeof o[k] === 'string' ? o[k] : DEFAULTS[k]);
    const op = typeof o.imageryOpacity === 'number' && Number.isFinite(o.imageryOpacity) ? Math.min(1, Math.max(0, o.imageryOpacity)) : DEFAULTS.imageryOpacity;
    return { imagery: str('imagery'), esriKey: str('esriKey'), overpassUrl: str('overpassUrl'), imageryOpacity: op, imageryOn: o.imageryOn !== false };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

/** Settings form (shared by dialog and side panel); calls onChange after every change (already saved). */
export function buildSettingsForm(onChange: (s: Settings) => void, onOpacity: (v: number) => void): HTMLElement {
  const s = loadSettings();
  const dlg = document.createElement('div');
  const opts = [
    ['none', t('imageryNone')],
    ...IMAGERY_PRESETS.map((p) => [`wms:${p.id}`, p.name]),
    ['esri', t('imageryEsri')],
  ];
  dlg.innerHTML = `
    <h2>${t('settings')}</h2>
    <label>${t('imagerySource')}<select id="s-img">${opts
      .map(([v, n]) => `<option value="${v}">${n}</option>`)
      .join('')}</select></label>
    <label>${t('imageryOpacity')} <output id="s-opv"></output><input id="s-op-range" type="range" min="0" max="100"></label>
    <label>${t('esriKey')}<input id="s-key" type="password" autocomplete="off"></label>
    <label>${t('overpassUrl')}<input id="s-op" type="url" placeholder="https://…/api/interpreter" autocomplete="off"></label>
    <p><a href="https://location.arcgis.com/sign-up/" target="_blank" rel="noopener">${t('esriRegister')}</a><br>${t('esriKeyHint')}</p>`;
  const sel = dlg.querySelector<HTMLSelectElement>('#s-img')!;
  const key = dlg.querySelector<HTMLInputElement>('#s-key')!;
  const esriOpt = sel.querySelector<HTMLOptionElement>('option[value="esri"]')!;
  const op = dlg.querySelector<HTMLInputElement>('#s-op')!;
  const rng = dlg.querySelector<HTMLInputElement>('#s-op-range')!;
  const opv = dlg.querySelector<HTMLOutputElement>('#s-opv')!;
  let on = s.imageryOn;
  rng.value = String(Math.round(s.imageryOpacity * 100));
  opv.textContent = `${rng.value} %`;
  key.value = s.esriKey;
  op.value = s.overpassUrl;
  sel.value = s.imagery;
  const sync = () => {
    esriOpt.disabled = !key.value;
    if (esriOpt.disabled && sel.value === 'esri') sel.value = 'none';
    const next: Settings = { imagery: sel.value as Settings['imagery'], esriKey: key.value, overpassUrl: op.value.trim(), imageryOpacity: Number(rng.value) / 100, imageryOn: on };
    saveSettings(next);
    onChange(next);
  };
  esriOpt.disabled = !key.value;
  sel.onchange = () => ((on = true), sync());
  rng.oninput = () => {
    opv.textContent = `${rng.value} %`;
    const v = Number(rng.value) / 100;
    saveSettings({ ...loadSettings(), imageryOpacity: v });
    onOpacity(v);
  };
  key.onchange = sync;
  op.onchange = sync;
  return dlg;
}

/** Modal dialog (Layout B). */
export function openSettings(onChange: (s: Settings) => void, onOpacity: (v: number) => void): void {
  const dlg = document.createElement('dialog');
  dlg.className = 'settings';
  const close = document.createElement('button');
  close.textContent = t('close');
  close.onclick = () => dlg.close();
  dlg.append(buildSettingsForm(onChange, onOpacity), close);
  dlg.onclose = () => dlg.remove();
  document.body.append(dlg);
  dlg.showModal();
}
