import type * as maplibregl from 'maplibre-gl';
import { DEBOUNCE_MS } from '../config';
import { t } from '../i18n/de';
import type { Project } from '../project/model';
import type { Store } from '../state/store';
import type { Shell } from '../ui/shell';
import { ignoreFinding, runChecks, splitFindings, unignoreFinding, type Finding } from './findings';
import { RULES, ruleVars } from './table';

const SRC = 'ogm-findings';
const fc = (fs: Finding[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection',
  features: fs.map((f) => ({ type: 'Feature', properties: { key: f.key, hard: f.severity === 'hard' }, geometry: { type: 'Point', coordinates: f.at } })) });

function ensureLayers(map: maplibregl.Map, open: Finding[]): void {
  const s = map.getSource(SRC) as maplibregl.GeoJSONSource | undefined;
  if (s) s.setData(fc(open)); else map.addSource(SRC, { type: 'geojson', data: fc(open) });
  if (map.getLayer(SRC)) return;
  map.addLayer({ id: SRC, type: 'circle', source: SRC, layout: { 'circle-sort-key': ['case', ['get', 'hard'], 1, 0] }, paint: { 'circle-radius': 12, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2,
    'circle-color': ['case', ['get', 'hard'], '#d32f2f', '#fdd835'] } });
  // selected entry: bigger ring on top of the marker, below the "!"; filter is set by applySel
  map.addLayer({ id: `${SRC}-sel`, type: 'circle', source: SRC, filter: ['==', ['get', 'key'], ''], paint: { 'circle-radius': 19, 'circle-color': ['case', ['get', 'hard'], '#d32f2f', '#fdd835'], 'circle-stroke-color': '#000', 'circle-stroke-width': 5 } });
  map.addLayer({ id: `${SRC}-bang`, type: 'symbol', source: SRC, layout: { 'text-field': '!', 'text-font': ['Noto Sans Bold'], 'text-size': 16, 'text-allow-overlap': true },
    paint: { 'text-color': ['case', ['get', 'hard'], '#ffffff', '#222222'] } });
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { textContent: text }, props);

export function createFindingsUi(map: maplibregl.Map, store: Store<Project>, shell: Shell, isMapReady: () => boolean, selectFindings: () => void, leaveFindings: () => void, activateHole: (id: string) => void): { refresh(): void; setMarkersHidden(h: boolean): void; setPanelActive(on: boolean): void } {
  let all: Finding[] = [];
  const split = () => splitFindings(all, store.get().ignored ?? []);
  const msg = (f: Finding) => t(f.messageKey as Parameters<typeof t>[0], f.vars);
  const ruleTitle = (f: Finding) => t(RULES.find((r) => r.id === f.ruleId)!.titleKey as Parameters<typeof t>[0]);

  const dlg = el('dialog', '', { className: 'settings findings' });
  shell.root.append(dlg);
  const closeBtn = () => el('button', t('close'), { onclick: () => dlg.close() });
  let panelOn = false, sel: string | null = null, ignoring: string | null = null, preset = '', extra = '';
  const T = (k: string): string => t(k as never);
  const PRESETS = ['Terrain', 'Design', 'Cleared', 'Other'];

  function chooser(f: Finding): HTMLElement {
    const box = el('div');
    const sel_ = el('select', '', { onchange: () => { preset = sel_.value; sync(); } });
    sel_.append(el('option', t('findingsReasonPick'), { value: '' }), ...PRESETS.map((k) => el('option', T(`findingsReason${k}`), { value: k })));
    sel_.value = preset;
    const txt = el('input', '', { value: extra, maxLength: 150, placeholder: t('findingsReasonText'), oninput: () => { extra = txt.value; sync(); } });
    const ok = el('button', t('findingsIgnore'), { onclick: () => {
      const r = preset === 'Other' ? extra : [T(`findingsReason${preset}`), extra.trim()].filter(Boolean).join(' – ');
      ignoring = null; store.set((p) => ignoreFinding(p, f.key, r));
    } });
    const sync = () => { ok.disabled = !preset || (preset === 'Other' && !extra.trim()); };
    sync();
    box.append(el('label', t('findingsReasonLabel')), sel_, txt, ok, el('button', t('cancel'), { onclick: () => { ignoring = null; render(); } }));
    return box;
  }

  /** The list, shared by dialog (Layout B) and side panel (Layout A). Entries expand inline; the list never closes. */
  function list(): HTMLElement {
    const { open: o, ignored } = split(), root = el('div', '', { className: 'findings' });
    root.append(el('h2', t('findingsTitle')));
    const section = (title: string, fs: Finding[], isIgnored: boolean) => {
      root.append(el('h3', `${title} (${fs.length})`));
      const ul = el('ul');
      for (const f of fs) {
        const li = el('li', '', { className: sel === f.key ? 'sel' : '' });
        li.dataset.key = f.key;
        li.append(el('button', `${f.severity === 'hard' ? '● ' : ''}${ruleTitle(f)}: ${msg(f)}`, { className: `entry ${f.severity === 'hard' ? 'hard' : ''}`,
          onclick: () => { sel = f.key; ignoring = null; map.easeTo({ center: f.at, zoom: Math.max(map.getZoom(), 17) }); render(); reveal(); } }));
        const rule = RULES.find((r) => r.id === f.ruleId)!;
        if (isIgnored) li.append(el('small', store.get().ignoreReasons?.[f.key] || t('findingsNoReason')));
        if (sel === f.key) {
          const vars = ruleVars(store.get(), rule.id);
          li.append(el('p', t(rule.reasonKey as never, vars)));
          if (rule.noteKey) li.append(el('p', t(rule.noteKey as never, vars)));
          if (f.holeIds.length) li.append(el('button', t('holeActivate'), { onclick: () => { if (dlg.open) dlg.close(); activateHole(f.holeIds[0]); } }));
          if (isIgnored) li.append(el('button', t('findingsRecheck'), { onclick: () => store.set((p) => unignoreFinding(p, f.key)) }));
          else if (rule.ignorable === false) li.append(el('p', t('findingsHard')));
          else if (ignoring === f.key) li.append(chooser(f));
          else li.append(el('button', t('findingsIgnore'), { onclick: () => { ignoring = f.key; preset = extra = ''; render(); } }));
        }
        ul.append(li);
      }
      root.append(ul);
    };
    if (!o.length && !ignored.length) root.append(el('p', t('findingsNone')));
    section(t('findingsOpen'), o, false);
    section(t('findingsIgnored'), ignored, true);
    return root;
  }
  let sig = '';
  // highlight the selected entry's marker while the list is visible (panel or dialog)
  const applySel = () => { if (map.getLayer(`${SRC}-sel`)) map.setFilter(`${SRC}-sel`, ['==', ['get', 'key'], (panelOn || dlg.open) && sel ? sel : '']); };
  dlg.addEventListener('close', applySel);
  function render() {
    applySel();
    // skip identical rebuilds (store/recompute ticks) so focus and scroll in the reason chooser survive
    const s = JSON.stringify([sel, ignoring, panelOn, dlg.open, all.map((f) => [f.key, f.severity, msg(f)]), store.get().ignored, store.get().ignoreReasons, store.get().ruleOverrides]);
    if (s === sig) return;
    sig = s;
    if (panelOn) shell.panelEl.replaceChildren(list());
    if (dlg.open) dlg.replaceChildren(list(), closeBtn());
  }
  const reveal = () => { // ponytail: sel may point to a finding that no longer exists; list just shows nothing expanded
    const host = panelOn ? shell.panelEl : dlg;
    [...host.querySelectorAll<HTMLElement>('li')].find((l) => l.dataset.key === sel)?.scrollIntoView({ block: 'nearest' });
  };

  const openList = () => { dlg.showModal(); render(); };
  let hidden = false;
  const applyHidden = () => { for (const l of [SRC, `${SRC}-sel`, `${SRC}-bang`]) if (map.getLayer(l)) map.setLayoutProperty(l, 'visibility', hidden ? 'none' : 'visible'); };
  function refresh() {
    const { open: o, ignored } = split();
    shell.setFindings(o.length, o.filter((f) => f.severity === 'hard').length, ignored.length, openList);
    if (isMapReady()) { ensureLayers(map, o); applyHidden(); applySel(); }
    render();
  }
  const recompute = () => { all = runChecks(store.get()); refresh(); };

  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: unknown[] = [];
  let lastId = store.get().id;
  const deps = (p: Project) => [p.holes, p.existing, p.site, p.ruleOverrides, p.target, p.facilities];
  store.subscribe((p) => {
    // ignore/recheck changes only `ignored`: re-split without re-running the checks
    if (p.id !== lastId) { lastId = p.id; clearTimeout(timer); last = deps(p); return recompute(); } // load/import/new: no stale findings
    if (deps(p).every((x, i) => x === last[i])) { clearTimeout(timer); return refresh(); } // reverted (e.g. undo) before the debounce fired
    clearTimeout(timer);
    timer = setTimeout(() => { last = deps(store.get()); recompute(); }, DEBOUNCE_MS);
  });

  const wideMq = matchMedia('(min-width: 1024px)');
  wideMq.addEventListener('change', () => { if (!wideMq.matches && panelOn) leaveFindings(); });
  map.on('click', SRC, (e) => {
    if (shell.activeTool() !== 'pan' && !panelOn) return;
    const wide = wideMq.matches;
    const k = e.features?.[0]?.properties?.key as string | undefined;
    if (!k) return;
    sel = k; ignoring = null;
    if (wide && !panelOn) selectFindings(); // Layout A: the list lives in the side panel
    else if (!wide && !dlg.open) dlg.showModal();
    render(); reveal();
  });
  map.on('mouseenter', SRC, () => { if ((shell.activeTool() === 'pan' || panelOn)) map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', SRC, () => (map.getCanvas().style.cursor = ''));
  last = deps(store.get());
  recompute();
  return { refresh: recompute, setMarkersHidden: (h) => { hidden = h; applyHidden(); },
    setPanelActive: (on) => { const was = panelOn; panelOn = on; sig = ''; if (on) render(); else if (was) { shell.panelEl.replaceChildren(); applySel(); } } };
}
