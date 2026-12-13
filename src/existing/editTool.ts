import type * as maplibregl from 'maplibre-gl';
import { t } from '../i18n/de';
import type { ExistingKind, Project } from '../project/model';
import type { Store } from '../state/store';
import type { DrawController } from '../site/drawSite';
import type { Shell } from '../ui/shell';
import { setSelection } from '../map/projectLayers';
import { addExisting, removeExisting, setPublic, updateExistingGeometry } from './edit';

const HIT_PX = 20; // touch-friendly hit radius
const ADD: [ExistingKind, 'point' | 'line' | 'polygon'][] = [
  ['tree', 'point'], ['forest', 'polygon'], ['hedge', 'line'], ['water', 'polygon'],
  ['ditch', 'line'], ['sand', 'polygon'], ['building', 'polygon'], ['blocked', 'polygon'],
];
const ADD_LABEL: Record<string, string> = { tree: 'addTree', forest: 'addForest', hedge: 'addHedge', water: 'addWater', ditch: 'addDitch', sand: 'addSand', building: 'addBuilding', blocked: 'addBlocked' };

export function createEditTool(store: Store<Project>, shell: Shell, draw: DrawController, map: maplibregl.Map) {
  let active = false;
  let mode: 'idle' | 'adding' | 'editing' = 'idle';
  let adding: 'point' | 'line' | 'polygon' = 'point';
  let selected: string | null = null;
  let lastEmitted = '';
  const el = shell.panelEl;
  const live = () => store.get().existing.filter((f) => !f.properties.deleted);
  const sel = () => live().find((f) => f.properties.id === selected);
  const select = (id: string | null) => { selected = id; setSelection(map, id); render(); };

  function startEdit() {
    const f = sel();
    if (!f || !['Polygon', 'LineString', 'Point'].includes(f.geometry.type)) return;
    mode = 'editing';
    lastEmitted = JSON.stringify(f.geometry);
    draw.editGeometry(f.geometry as GeoJSON.Polygon, (g) => {
      lastEmitted = JSON.stringify(g);
      store.set((p) => updateExistingGeometry(p, selected!, g));
    });
    render();
  }
  const stopMode = () => { mode = 'idle'; draw.stop(); render(); };
  // Tool-oriented: an add tool stays active and keeps placing objects until the user
  // picks another tool/kind or presses "Werkzeug beenden".
  let addingKind: ExistingKind | null = null;
  function add(kind: ExistingKind, shape: 'point' | 'line' | 'polygon') {
    mode = 'adding';
    adding = shape;
    addingKind = kind;
    select(null);
    const done = (g: GeoJSON.Geometry) => {
      if (mode !== 'adding' || addingKind !== kind) return;
      store.set((p) => addExisting(p, g, kind));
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
  const addButtons = () => ADD.map(([k, s]) =>
    `<button data-add="${k}" data-shape="${s}"${mode === 'adding' && addingKind === k ? ' class="active" aria-pressed="true"' : ''}>${t(ADD_LABEL[k] as 'addTree')}</button>`).join('');
  const wireAdd = () => el.querySelectorAll<HTMLElement>('[data-add]').forEach((b) => (b.onclick = () => add(b.dataset.add as ExistingKind, b.dataset.shape as 'point')));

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
    el.innerHTML = `${props ? `<section><b>${t(`kind_${props.kind}` as 'kind_tree')}</b>
        <small>${t(props.source === 'osm' ? 'sourceOsm' : 'sourceUser')}</small>
        ${props.kind === 'path' ? `<label><input type="checkbox" data-a="pub" ${props.public ? 'checked' : ''}> ${t('pathPublic')}</label>` : ''}
        <button data-a="del">${t('siteDelete')}</button>
        <button data-a="shape">${t('editShape')}</button></section>` : `<p>${t('selectHint')}</p>`}
      <h3>${t('addTitle')}</h3>
      ${addButtons()}`;
    wireAdd();
    if (!props) return;
    const id = props.id;
    el.querySelector<HTMLElement>('[data-a=del]')!.onclick = () => { store.set((p) => removeExisting(p, id)); select(null); };
    el.querySelector<HTMLElement>('[data-a=shape]')!.onclick = startEdit;
    const pub = el.querySelector<HTMLInputElement>('[data-a=pub]');
    if (pub) pub.onchange = () => store.set((p) => setPublic(p, id, pub.checked));
  }

  map.on('click', (e) => {
    if (!active || mode !== 'idle') return;
    const { x, y } = e.point;
    const layers = ['ogm-existing-point', 'ogm-existing-line', 'ogm-existing-dashed', 'ogm-existing-fill'].filter((l) => map.getLayer(l));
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
