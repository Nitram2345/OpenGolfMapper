import type * as maplibregl from 'maplibre-gl';
import { t } from '../i18n/de';
import { FACILITY_SHAPE, type FacilityKind, type Project } from '../project/model';
import type { Store } from '../state/store';
import type { DrawController } from '../site/drawSite';
import type { Shell } from '../ui/shell';
import { setSelection } from '../map/projectLayers';
import { addFacility, removeFacility, updateFacilityGeometry } from '../facilities/edit';
import { addExisting, removeExisting, setPublic, updateExistingGeometry } from './edit';

const HIT_PX = 20; // touch-friendly hit radius
type Shape = 'point' | 'line' | 'polygon';
type Feat = GeoJSON.Feature<GeoJSON.Geometry, { id: string; kind: string; source?: string; public?: boolean; relocated?: boolean }>;
/** What the tool edits: Bestand (project.existing) or Anlagen (project.facilities). */
export interface EditCfg {
  kinds: [string, Shape][]; label: (kind: string) => string; features: (p: Project) => Feat[];
  add: (p: Project, g: GeoJSON.Geometry, kind: string) => Project; remove: (p: Project, id: string) => Project;
  update: (p: Project, id: string, g: GeoJSON.Geometry) => Project; layers: string[]; existing: boolean;
}
const ADD_LABEL: Record<string, string> = { tree: 'addTree', forest: 'addForest', hedge: 'addHedge', water: 'addWater', ditch: 'addDitch', sand: 'addSand', building: 'addBuilding', blocked: 'addBlocked' };
export const EXISTING_CFG: EditCfg = {
  kinds: [['tree', 'point'], ['forest', 'polygon'], ['hedge', 'line'], ['water', 'polygon'],
    ['ditch', 'line'], ['sand', 'polygon'], ['building', 'polygon'], ['blocked', 'polygon']],
  label: (k) => t(ADD_LABEL[k] as 'addTree'), existing: true,
  features: (p) => p.existing.filter((f) => !f.properties.deleted),
  add: (p, g, k) => addExisting(p, g, k as 'tree'), remove: removeExisting, update: updateExistingGeometry,
  layers: ['ogm-existing-point', 'ogm-existing-line', 'ogm-existing-dashed', 'ogm-existing-fill'],
};
const SHAPE = { Point: 'point', LineString: 'line', Polygon: 'polygon' } as const;
export const FACILITIES_CFG: EditCfg = {
  kinds: (Object.keys(FACILITY_SHAPE) as FacilityKind[]).map((k) => [k, SHAPE[FACILITY_SHAPE[k]]]),
  label: (k) => t(`fac_${k}` as 'fac_wc'), existing: false,
  features: (p) => p.facilities ?? [],
  add: (p, g, k) => addFacility(p, g as GeoJSON.Point, k as FacilityKind), remove: removeFacility, update: updateFacilityGeometry as EditCfg['update'],
  layers: ['ogm-fac-point', 'ogm-fac-line', 'ogm-fac-path', 'ogm-fac-fill'],
};

export function createEditTool(store: Store<Project>, shell: Shell, draw: DrawController, map: maplibregl.Map, cfg: EditCfg) {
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
  function add(kind: string, shape: Shape) {
    mode = 'adding';
    adding = shape;
    addingKind = kind;
    select(null);
    const done = (g: GeoJSON.Geometry) => {
      if (mode !== 'adding' || addingKind !== kind) return;
      store.set((p) => cfg.add(p, g, kind));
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
  const addButtons = () => cfg.kinds.map(([k, s]) =>
    `<button data-add="${k}" data-shape="${s}"${mode === 'adding' && addingKind === k ? ' class="active" aria-pressed="true"' : ''}>${cfg.label(k)}</button>`).join('');
  const wireAdd = () => el.querySelectorAll<HTMLElement>('[data-add]').forEach((b) => (b.onclick = () => add(b.dataset.add!, b.dataset.shape as Shape)));

  function render() {
    if (mode === 'adding') {
      el.innerHTML = `<p>${t(adding === 'point' ? 'addingPoint' : 'addingShape')}</p>
        ${adding !== 'point' ? `<button data-a="done">${t('siteDone')}</button>` : ''}
        <button data-a="stop">${t('stopAdding')}</button>
        <h3>${t('addTitle')}</h3>${addButtons()}`;
      const done = el.querySelector<HTMLElement>('[data-a=done]');
      if (done) done.onclick = () => draw.finish();
      el.querySelector<HTMLElement>('[data-a=stop]')!.onclick = () => { addingKind = null; stopMode(); };
      wireAdd();
      return;
    }
    if (mode === 'editing') {
      el.innerHTML = `<p>${t('editHint')}</p><button data-a="stop">${t('siteDone')}</button>`;
      el.querySelector<HTMLElement>('[data-a=stop]')!.onclick = stopMode;
      return;
    }
    const f = sel();
    const props = f?.properties;
    el.innerHTML = `${props ? `<section><b>${cfg.existing ? t(`kind_${props.kind}` as 'kind_tree') : cfg.label(props.kind)}</b>
        ${cfg.existing ? `<small>${t(props.source === 'osm' ? 'sourceOsm' : 'sourceUser')}</small>` : ''}
        ${props.relocated ? `<small>${t('pathRelocated')}</small>` : ''}
        ${props.kind === 'path' ? `<label><input type="checkbox" data-a="pub" ${props.public ? 'checked' : ''}> ${t('pathPublic')}</label>` : ''}
        <button data-a="del">${t('siteDelete')}</button>
        <button data-a="shape">${t('editShape')}</button></section>` : `<p>${t('selectHint')}</p>`}
      <h3>${t('addTitle')}</h3>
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
    const layers = cfg.layers.filter((l) => map.getLayer(l));
    const hit = map.queryRenderedFeatures([[x - HIT_PX, y - HIT_PX], [x + HIT_PX, y + HIT_PX]], { layers })[0];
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
