import type * as maplibregl from 'maplibre-gl';
import { renderHoles } from '../holes/holeLayers';
import type { ExistingKind, Project } from '../project/model';

const COLOR: Record<ExistingKind, string> = {
  water: '#2b7bd6', ditch: '#2b7bd6', tree: '#1b5e20', tree_row: '#1b5e20', forest: '#1b5e20',
  hedge: '#4caf50', building: '#888888', path: '#c9a227', sand: '#e6d9a0',
  power_line: '#7b1fa2', power_mast: '#7b1fa2', blocked: '#d32f2f',
};
const byKind = (): maplibregl.ExpressionSpecification =>
  ['match', ['get', 'kind'], ...Object.entries(COLOR).flat(), '#000000'] as unknown as maplibregl.ExpressionSpecification;
// dashed: hedge, blocked, non-public path
const DASHED: maplibregl.ExpressionSpecification = ['any', ['in', ['get', 'kind'], ['literal', ['hedge', 'blocked']]],
  ['all', ['==', ['get', 'kind'], 'path'], ['!=', ['get', 'public'], true]]];

const empty = (): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: [] });
const WORLD = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];

const SEL_NONE: maplibregl.FilterSpecification = ['==', ['get', 'id'], ''];
export function setSelection(map: maplibregl.Map, id: string | null): void {
  const f: maplibregl.FilterSpecification = ['==', ['get', 'id'], id ?? ''];
  for (const l of ['ogm-sel-line', 'ogm-sel-point']) if (map.getLayer(l)) map.setFilter(l, f);
}

const seen = new WeakMap<maplibregl.Map, { site: unknown; existing: unknown }>();
export function renderProject(map: maplibregl.Map, p: Project): void {
  // hole drags change only p.holes: skip re-uploading site/mask/existing (up to 2000 features) when their references are unchanged
  const prev = seen.get(map);
  seen.set(map, { site: p.site, existing: p.existing });
  const mask: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: p.site.length
      ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [WORLD, ...p.site.map((f) => f.geometry.coordinates[0])] } }]
      : [],
  };
  const data: Record<string, GeoJSON.FeatureCollection> = {
    'ogm-site': { type: 'FeatureCollection', features: p.site },
    'ogm-site-mask': mask,
    'ogm-existing': { type: 'FeatureCollection', features: p.existing.filter((f) => !f.properties.deleted) },
  };
  for (const [id, d] of Object.entries(data)) {
    const s = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
    if (s) { if (prev && prev.site === p.site && prev.existing === p.existing) continue; s.setData(d); }
    else map.addSource(id, { type: 'geojson', data: d });
  }
  const holes = () => renderHoles(map, p.holes ?? []);
  if (map.getLayer('ogm-site-mask')) return holes();
  const solid: maplibregl.ExpressionSpecification = ['!', DASHED];
  map.addLayer({ id: 'ogm-site-mask', type: 'fill', source: 'ogm-site-mask', paint: { 'fill-color': '#000', 'fill-opacity': 0.25 } });
  // ponytail: Sperrfläche rot halbtransparent + gestrichelt statt echter Schraffur (fill-pattern bräuchte ein Bild).
  map.addLayer({ id: 'ogm-existing-fill', type: 'fill', source: 'ogm-existing', filter: ['==', ['geometry-type'], 'Polygon'],
    paint: { 'fill-color': byKind(), 'fill-opacity': 0.4 } });
  map.addLayer({ id: 'ogm-existing-line', type: 'line', source: 'ogm-existing', filter: solid,
    paint: { 'line-color': byKind(), 'line-width': ['case', ['==', ['get', 'public'], true], 4, 2] } });
  map.addLayer({ id: 'ogm-existing-dashed', type: 'line', source: 'ogm-existing', filter: DASHED,
    paint: { 'line-color': byKind(), 'line-width': 2, 'line-dasharray': [3, 2] } });
  map.addLayer({ id: 'ogm-existing-point', type: 'circle', source: 'ogm-existing', filter: ['==', ['geometry-type'], 'Point'],
    paint: { 'circle-color': byKind(), 'circle-radius': 4 } });
  map.addLayer({ id: 'ogm-sel-line', type: 'line', source: 'ogm-existing', filter: SEL_NONE, paint: { 'line-color': '#ffeb3b', 'line-width': 7, 'line-opacity': 0.8 } }, 'ogm-existing-line');
  map.addLayer({ id: 'ogm-sel-point', type: 'circle', source: 'ogm-existing', filter: SEL_NONE, paint: { 'circle-color': '#ffeb3b', 'circle-radius': 9, 'circle-opacity': 0.8 } }, 'ogm-existing-point');
  map.addLayer({ id: 'ogm-site-line', type: 'line', source: 'ogm-site', paint: { 'line-color': '#ffffff', 'line-width': 3 } });
  holes();
}
