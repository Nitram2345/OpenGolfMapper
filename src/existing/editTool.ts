import type * as maplibregl from 'maplibre-gl';
import { t } from '../i18n/de';
import { FACILITY_SHAPE, type FacilityKind, type Project } from '../project/model';
import type { Store } from '../state/store';
import type { DrawController } from '../site/drawSite';
import type { Shell } from '../ui/shell';
import { setSelection } from '../map/projectLayers';
import { addFacility, removeFacility, updateFacilityGeometry } from '../facilities/edit';
import { addExisting, removeExisting, setPublic, updateExistingGeometry } from './edit';
import { helpHtml } from '../ui/help';

const HIT_PX = 20; // touch-friendly hit radius
type Shape = 'point' | 'line' | 'polygon';
const SHAPE_ICO: Record<Shape, string> = { point: '●', line: '〰', polygon: '⬠' };
type Feat = GeoJSON.Feature<GeoJSON.Geometry, { id: string; kind: string; source?: string; public?: boolean; relocated?: boolean }>;
/** What the tool edits: Bestand (project.existing) or Anlagen (project.facilities). */
export interface EditCfg {
  title: () => string; kinds: [string, Shape][]; label: (kind: string) => string; features: (p: Project) => Feat[];
  add: (p: Project, g: GeoJSON.Geometry, kind: string) => Project; remove: (p: Project, id: string) => Project;
  update: (p: Project, id: string, g: GeoJSON.Geometry) => Project; layers: string[]; existing: boolean;
}
const ADD_LABEL: Record<string, string> = { tree: 'addTree', forest: 'addForest', hedge: 'addHedge', water: 'addWater', ditch: 'addDitch', sand: 'addSand', building: 'addBuilding', blocked: 'addBlocked', power_line: 'addPowerLine', power_mast: 'addPowerMast' };
export const EXISTING_CFG: EditCfg = {
  kinds: [['tree', 'point'], ['forest', 'polygon'], ['hedge', 'line'], ['water', 'polygon'],
    ['ditch', 'line'], ['sand', 'polygon'], ['building', 'polygon'], ['blocked', 'polygon'], ['power_line', 'line'], ['power_mast', 'point']],
  title: () => t('toolExisting'), label: (k) => t(ADD_LABEL[k] as 'addTree'), existing: true,
  features: (p) => p.existing.filter((f) => !f.properties.deleted),
  add: (p, g, k) => addExisting(p, g, k as 'tree'), remove: removeExisting, update: updateExistingGeometry,
  layers: ['ogm-existing-point', 'ogm-existing-line', 'ogm-existing-dashed', 'ogm-existing-fill'],
};
const SHAPE = { Point: 'point', LineString: 'line', Polygon: 'polygon' } as const;
export const FACILITIES_CFG: EditCfg = {
  kinds: (Object.keys(FACILITY_SHAPE) as FacilityKind[]).map((k) => [k, SHAPE[FACILITY_SHAPE[k]]]),
  title: () => t('toolFacilities'), label: (k) => t(`fac_${k}` as 'fac_wc'), existing: false,
  features: (p) => p.facilities ?? [],
  add: (p, g, k) => addFacility(p, g as GeoJSON.Point, k as FacilityKind), remove: removeFacility, update: updateFacilityGeometry as EditCfg['update'],
  layers: ['ogm-fac-point', 'ogm-fac-line', 'ogm-fac-path', 'ogm-fac-fill'],
};

/** One tool for several groups (Bestand, Anlagen); cfg is the group of the selected/added object. */
export function createEditTool(store: Store<Project>, shell: Shell, draw: DrawController, map: maplibregl.Map, cfgs: EditCfg[]) {
  let cfg = cfgs[0];
  let active = false;
  let mode: 'idle' | 'adding' | 'editing' = 'idle';
  let adding: Shape = 'point';
  let selected: string | null = null;
  let lastEmitted = '';
  const el = shell.panelEl;
  const live = () => cfg.features(store.get());
  const sel = () => live().find((f) => f.properties.id === selected);
  const select = (id: string | null) => { selected = id; setSelection(map, id); render(); };

  function startEdit() {
    const f = sel();
    if (!f || !['Polygon', 'LineString', 'Point'].includes(f.geometry.type)) return;
    mode = 'editing';
    lastEmitted = JSON.stringify(f.geometry);
    draw.editGeometry(f.geometry as GeoJSON.Polygon, (g) => {
      lastEmitted = JSON.stringify(g);
      store.set((p) => cfg.update(p, selected!, g));
    });
    render();
  }
  const stopMode = () => { mode = 'idle'; draw.stop(); render(); };
  // Tool-oriented: an add tool stays active and keeps placing objects until the user
  // picks another tool/kind or presses "Werkzeug beenden".
  let addingKind: string | null = null;
  function add(group: EditCfg, kind: string, shape: Shape) {
    cfg = group;
    mode = 'adding';
    adding = shape;
    addingKind = kind;
    select(null);
    const done = (g: GeoJSON.Geometry) => {
      if (mode !== 'adding' || addingKind !== kind || cfg !== group) return;
      store.set((p) => group.add(p, g, kind));
      begin(); // next object of the same kind
    };
    const begin = () => {
      if (shape === 'point') draw.startPoint(done);
      else if (shape === 'line') draw.startLine(done);
      else draw.startPolygon(kind === 'blocked' ? 'blocked' : 'site', done);
    };
    begin();
    render();
  }
  // shape icon on every add button: point = single tap, line/area = several taps + Fertig
  const addButtons = () => `<p class="legend">${(['point', 'line', 'polygon'] as Shape[]).map((s) => `<span class="shape-ico">${SHAPE_ICO[s]}</span> ${t(`shape_${s}`)}`).join(' · ')}</p>` +
    cfgs.map((c, ci) => `<h3>${c.title()}</h3><div class="row">${c.kinds.map(([k, s]) =>
      `<button data-add="${k}" data-shape="${s}" data-cfg="${ci}" title="${t(`shape_${s}`)}"${mode === 'adding' && addingKind === k && cfg === c ? ' class="active" aria-pressed="true"' : ''}><span class="shape-ico">${SHAPE_ICO[s]}</span> ${c.label(k)}</button>`).join('')}</div>`).join('');
  const wireAdd = () => el.querySelectorAll<HTMLElement>('[data-add]').forEach((b) => (b.onclick = () => add(cfgs[Number(b.dataset.cfg)], b.dataset.add!, b.dataset.shape as Shape)));

  function render() {
    if (mode === 'adding') {
      el.innerHTML = `<div class="row">${adding !== 'point' ? `<button data-a="done" class="primary">${t('siteDone')}</button>` : ''}
        <button data-a="stop">${t('stopAdding')}</button>${helpHtml(t(adding === 'point' ? 'addingPoint' : 'addingShape'))}</div>
        ${addButtons()}`;
      const done = el.querySelector<HTMLElement>('[data-a=done]');
      if (done) done.onclick = () => draw.finish();
      el.querySelector<HTMLElement>('[data-a=stop]')!.onclick = () => { addingKind = null; stopMode(); };
      wireAdd();
      return;
    }
    if (mode === 'editing') {
      el.innerHTML = `<div class="row"><button data-a="stop" class="primary">${t('siteDone')}</button>${helpHtml(t('editHint'))}</div>`;
      el.querySelector<HTMLElement>('[data-a=stop]')!.onclick = stopMode;
      return;
    }
    const f = sel();
    const props = f?.properties;
    el.innerHTML = `${props ? `<section><b>${cfg.existing ? t(`kind_${props.kind}` as 'kind_tree') : cfg.label(props.kind)}</b>
        ${cfg.existing ? `<small>${t(props.source === 'osm' ? 'sourceOsm' : 'sourceUser')}</small>` : ''}
        ${props.relocated ? `<small>${t('pathRelocated')}</small>` : ''}
        ${props.kind === 'path' ? `<label><input type="checkbox" data-a="pub" ${props.public ? 'checked' : ''}> ${t('pathPublic')}</label>` : ''}
        <button data-a="shape">${t('editShape')}</button>
        <button data-a="del" class="danger">🗑 ${t('siteDelete')}</button></section>` : helpHtml(t('selectHint'))}
      ${addButtons()}`;
    wireAdd();
    if (!props) return;
    const id = props.id;
    el.querySelector<HTMLElement>('[data-a=del]')!.onclick = () => { store.set((p) => cfg.remove(p, id)); select(null); };
    el.querySelector<HTMLElement>('[data-a=shape]')!.onclick = startEdit;
    const pub = el.querySelector<HTMLInputElement>('[data-a=pub]');
    if (pub) pub.onchange = () => store.set((p) => setPublic(p, id, pub.checked));
  }

  map.on('click', (e) => {
    if (!active || mode !== 'idle') return;
    const { x, y } = e.point;
    const layers = cfgs.flatMap((c) => c.layers).filter((l) => map.getLayer(l));
    const hit = map.queryRenderedFeatures([[x - HIT_PX, y - HIT_PX], [x + HIT_PX, y + HIT_PX]], { layers })[0];
    if (hit) cfg = cfgs.find((c) => c.layers.includes(hit.layer.id)) ?? cfg;
    select(hit ? String(hit.properties.id) : null);
  });
  store.subscribe(() => {
    if (!active) return;
    if (mode === 'editing') { // undo/redo while editing: resync the draw layer, or leave if feature is gone
      const f = sel();
      if (!f) { stopMode(); select(null); }
      else if (JSON.stringify(f.geometry) !== lastEmitted) startEdit();
      return;
    }
    if (mode === 'idle') { if (selected && !sel()) selected = null; setSelection(map, selected); render(); }
  });
  return {
    enter() { active = true; mode = 'idle'; render(); },
    exit() { active = false; mode = 'idle'; addingKind = null; selected = null; draw.stop(); setSelection(map, null); el.innerHTML = ''; },
  };
}
