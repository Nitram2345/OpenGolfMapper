import type * as maplibregl from 'maplibre-gl';
import { renderHoles } from '../holes/holeLayers';
import type { ExistingKind, FacilityKind, Project } from '../project/model';

const COLOR: Record<ExistingKind, string> = {
  water: '#2b7bd6', ditch: '#2b7bd6', tree: '#1b5e20', tree_row: '#1b5e20', forest: '#1b5e20',
  hedge: '#4caf50', building: '#888888', path: '#c9a227', sand: '#e6d9a0',
  power_line: '#7b1fa2', power_mast: '#7b1fa2', blocked: '#d32f2f',
};
const FAC_COLOR: Record<FacilityKind, string> = { wc: '#5d4037', shelter: '#8d6e63', clubhouse: '#6d4c41', parking: '#9e9e9e',
  range: '#aed581', putting: '#66bb6a', chipping: '#81c784', golfpath: '#d2b48c' };
const facColor = (): maplibregl.ExpressionSpecification =>
  ['match', ['get', 'kind'], ...Object.entries(FAC_COLOR).flat(), '#000000'] as unknown as maplibregl.ExpressionSpecification;
const byKind = (): maplibregl.ExpressionSpecification =>
  ['match', ['get', 'kind'], ...Object.entries(COLOR).flat(), '#000000'] as unknown as maplibregl.ExpressionSpecification;
// dashed: hedge, blocked, relocated, non-public path
const DASHED: maplibregl.ExpressionSpecification = ['any', ['in', ['get', 'kind'], ['literal', ['hedge', 'blocked']]],
  ['==', ['get', 'relocated'], true],
  ['all', ['==', ['get', 'kind'], 'path'], ['!=', ['get', 'public'], true]]];

const empty = (): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: [] });
const WORLD = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];

const SEL_NONE: maplibregl.FilterSpecification = ['==', ['get', 'id'], ''];
export function setSelection(map: maplibregl.Map, id: string | null): void {
  const f: maplibregl.FilterSpecification = ['==', ['get', 'id'], id ?? ''];
  for (const l of ['ogm-sel-line', 'ogm-sel-point', 'ogm-fsel-line', 'ogm-fsel-point']) if (map.getLayer(l)) map.setFilter(l, f);
}

const seen = new WeakMap<maplibregl.Map, { site: unknown; existing: unknown; facilities: unknown }>();
export function renderProject(map: maplibregl.Map, p: Project): void {
  // hole drags change only p.holes: skip re-uploading site/mask/existing (up to 2000 features) when their references are unchanged
  const prev = seen.get(map);
  seen.set(map, { site: p.site, existing: p.existing, facilities: p.facilities });
  const mask: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: p.site.length
      ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [WORLD, ...p.site.map((f) => f.geometry.coordinates[0])] } }]
      : [],
  };
  const data: Record<string, GeoJSON.FeatureCollection> = {
    'ogm-site': { type: 'FeatureCollection', features: p.site },
    'ogm-site-mask': mask,
    'ogm-facilities': { type: 'FeatureCollection', features: p.facilities ?? [] },
    'ogm-existing': { type: 'FeatureCollection', features: p.existing.filter((f) => !f.properties.deleted) },
  };
  for (const [id, d] of Object.entries(data)) {
    const s = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
    if (s) { if (prev && prev.site === p.site && prev.existing === p.existing && prev.facilities === p.facilities) continue; s.setData(d); }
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
    paint: { 'line-color': ['case', ['==', ['get', 'relocated'], true], '#d63384', byKind()],
      'line-width': ['case', ['==', ['get', 'public'], true], 4, 2], 'line-dasharray': [3, 2] } });
  map.addLayer({ id: 'ogm-existing-point', type: 'circle', source: 'ogm-existing', filter: ['==', ['geometry-type'], 'Point'],
    paint: { 'circle-color': byKind(), 'circle-radius': 4 } });
  const fac = (id: string, type: 'fill' | 'line' | 'circle' | 'symbol', filter: maplibregl.FilterSpecification, paint: object, layout: object = {}) =>
    map.addLayer({ id, type, source: 'ogm-facilities', filter, paint, layout } as maplibregl.LayerSpecification);
  const notPath: maplibregl.FilterSpecification = ['!=', ['get', 'kind'], 'golfpath'];
  fac('ogm-fac-fill', 'fill', ['==', ['geometry-type'], 'Polygon'], { 'fill-color': facColor(), 'fill-opacity': 0.55 });
  fac('ogm-fac-line', 'line', ['all', notPath, ['!=', ['geometry-type'], 'Point']], { 'line-color': ['case', ['==', ['get', 'kind'], 'range'], '#558b2f', '#444444'], 'line-width': 2 });
  fac('ogm-fac-path', 'line', ['==', ['get', 'kind'], 'golfpath'], { 'line-color': facColor(), 'line-width': 3, 'line-dasharray': [3, 2] });
  fac('ogm-fac-point', 'circle', ['==', ['geometry-type'], 'Point'], { 'circle-color': facColor(), 'circle-radius': 7, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 });
  fac('ogm-fac-label', 'symbol', ['==', ['geometry-type'], 'Point'], { 'text-color': '#222', 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
    { 'text-field': ['match', ['get', 'kind'], 'wc', 'WC', 'shelter', '⛺', ''], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, -1.4], 'text-allow-overlap': true });
  map.setLayerZoomRange('ogm-fac-label', 15, 24);
  map.addLayer({ id: 'ogm-fsel-line', type: 'line', source: 'ogm-facilities', filter: SEL_NONE, paint: { 'line-color': '#ffeb3b', 'line-width': 7, 'line-opacity': 0.8 } }, 'ogm-fac-line');
  map.addLayer({ id: 'ogm-fsel-point', type: 'circle', source: 'ogm-facilities', filter: SEL_NONE, paint: { 'circle-color': '#ffeb3b', 'circle-radius': 12, 'circle-opacity': 0.8 } }, 'ogm-fac-point');
  map.addLayer({ id: 'ogm-sel-line', type: 'line', source: 'ogm-existing', filter: SEL_NONE, paint: { 'line-color': '#ffeb3b', 'line-width': 7, 'line-opacity': 0.8 } }, 'ogm-existing-line');
  map.addLayer({ id: 'ogm-sel-point', type: 'circle', source: 'ogm-existing', filter: SEL_NONE, paint: { 'circle-color': '#ffeb3b', 'circle-radius': 9, 'circle-opacity': 0.8 } }, 'ogm-existing-point');
  map.addLayer({ id: 'ogm-site-line', type: 'line', source: 'ogm-site', paint: { 'line-color': '#ffffff', 'line-width': 3 } });
  holes();
}
