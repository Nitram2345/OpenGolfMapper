import type * as maplibregl from 'maplibre-gl';
import { t } from '../i18n/de';
import type { Project } from '../project/model';
import type { Store } from '../state/store';
import type { Shell } from '../ui/shell';
import { ignoreFinding, runChecks, splitFindings, unignoreFinding, type Finding } from './findings';
import { RULES } from './table';

const SRC = 'ogm-findings';
const fc = (fs: Finding[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection',
  features: fs.map((f) => ({ type: 'Feature', properties: { key: f.key, hard: f.severity === 'hard' }, geometry: { type: 'Point', coordinates: f.at } })) });

function ensureLayers(map: maplibregl.Map, open: Finding[]): void {
  const s = map.getSource(SRC) as maplibregl.GeoJSONSource | undefined;
  if (s) s.setData(fc(open)); else map.addSource(SRC, { type: 'geojson', data: fc(open) });
  if (map.getLayer(SRC)) return;
  map.addLayer({ id: SRC, type: 'circle', source: SRC, layout: { 'circle-sort-key': ['case', ['get', 'hard'], 1, 0] }, paint: { 'circle-radius': 12, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2,
    'circle-color': ['case', ['get', 'hard'], '#d32f2f', '#fdd835'] } });
  map.addLayer({ id: `${SRC}-bang`, type: 'symbol', source: SRC, layout: { 'text-field': '!', 'text-font': ['Noto Sans Bold'], 'text-size': 16, 'text-allow-overlap': true },
    paint: { 'text-color': ['case', ['get', 'hard'], '#ffffff', '#222222'] } });
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', props: Partial<HTMLElementTagNameMap[K]> = {}) =>
  Object.assign(document.createElement(tag), { textContent: text }, props);

export function createFindingsUi(map: maplibregl.Map, store: Store<Project>, shell: Shell, isMapReady: () => boolean): { refresh(): void; setMarkersHidden(h: boolean): void } {
  let all: Finding[] = [];
  const split = () => splitFindings(all, store.get().ignored ?? []);
  const msg = (f: Finding) => t(f.messageKey as Parameters<typeof t>[0], f.vars);
  const ruleTitle = (f: Finding) => t(RULES.find((r) => r.id === f.ruleId)!.titleKey as Parameters<typeof t>[0]);

  const dlg = el('dialog', '', { className: 'settings findings' });
  shell.root.append(dlg);
  let view: { kind: 'card'; key: string } | { kind: 'list' } | null = null;
  const closeBtn = () => el('button', t('close'), { onclick: () => dlg.close() });
  const open = () => { if (!dlg.open) dlg.showModal(); };

  function renderDialog() {
    if (!view) return;
    dlg.replaceChildren();
    if (view.kind === 'card') {
      const k = view.key, f = all.find((x) => x.key === k);
      if (!f) { dlg.close(); return; }
      const rule = RULES.find((r) => r.id === f.ruleId)!;
      dlg.append(el('h2', ruleTitle(f)), el('p', msg(f)), el('p', t(rule.reasonKey as Parameters<typeof t>[0])));
      if (rule.noteKey) dlg.append(el('p', t(rule.noteKey as Parameters<typeof t>[0])));
      dlg.append(el('button', t('findingsIgnore'), { onclick: () => { store.set((p) => ignoreFinding(p, f.key)); dlg.close(); } }), closeBtn());
      return;
    }
    const { open: o, ignored } = split();
    dlg.append(el('h2', t('findingsTitle')));
    const section = (title: string, fs: Finding[], recheck: boolean) => {
      dlg.append(el('h3', `${title} (${fs.length})`));
      const ul = el('ul');
      for (const f of fs) {
        const li = el('li');
        const b = el('button', `${f.severity === 'hard' ? '● ' : ''}${ruleTitle(f)}: ${msg(f)}`, { className: `entry ${f.severity === 'hard' ? 'hard' : ''}`,
          onclick: () => { dlg.close(); map.easeTo({ center: f.at, zoom: Math.max(map.getZoom(), 17) }); } });
        li.append(b);
        if (recheck) li.append(el('button', t('findingsRecheck'), { onclick: () => store.set((p) => unignoreFinding(p, f.key)) }));
        ul.append(li);
      }
      dlg.append(ul);
    };
    if (!o.length && !ignored.length) dlg.append(el('p', t('findingsNone')));
    section(t('findingsOpen'), o, false);
    section(t('findingsIgnored'), ignored, true);
    dlg.append(closeBtn());
  }
  dlg.addEventListener('close', () => { view = null; });

  const openList = () => { view = { kind: 'list' }; renderDialog(); open(); };
  let hidden = false;
  const applyHidden = () => { for (const l of [SRC, `${SRC}-bang`]) if (map.getLayer(l)) map.setLayoutProperty(l, 'visibility', hidden ? 'none' : 'visible'); };
  function refresh() {
    const { open: o, ignored } = split();
    shell.setFindings(o.length, o.filter((f) => f.severity === 'hard').length, ignored.length, openList);
    if (isMapReady()) { ensureLayers(map, o); applyHidden(); }
    renderDialog();
  }
  const recompute = () => { all = runChecks(store.get()); refresh(); };

  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: unknown[] = [];
  let lastId = store.get().id;
  const deps = (p: Project) => [p.holes, p.existing, p.site, p.ruleOverrides, p.target];
  store.subscribe((p) => {
    // ignore/recheck changes only `ignored`: re-split without re-running the checks
    if (p.id !== lastId) { lastId = p.id; clearTimeout(timer); last = deps(p); return recompute(); } // load/import/new: no stale findings
    if (deps(p).every((x, i) => x === last[i])) { clearTimeout(timer); return refresh(); } // reverted (e.g. undo) before the debounce fired
    clearTimeout(timer);
    timer = setTimeout(() => { last = deps(store.get()); recompute(); }, 300);
  });

  map.on('click', SRC, (e) => {
    if (shell.activeTool() !== 'pan') return;
    const k = e.features?.[0]?.properties?.key as string | undefined;
    if (k) { view = { kind: 'card', key: k }; renderDialog(); open(); }
  });
  map.on('mouseenter', SRC, () => { if (shell.activeTool() === 'pan') map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', SRC, () => (map.getCanvas().style.cursor = ''));
  last = deps(store.get());
  recompute();
  return { refresh: recompute, setMarkersHidden: (h) => { hidden = h; applyHidden(); } };
}
