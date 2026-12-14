import type * as maplibregl from 'maplibre-gl';
import { distToLineM } from '../geo/metric';
import { SCORECARD } from '../config';
import { fairwayPolygon, greenPolygon, landingZone, playLine, teePoints } from './geometry';
import type { Hole } from './model';

const TEE_COLORS = ['#ffffff', '#ffeb3b', '#e53935'];
/** Dashed line from a yellow/red tee that is off the play line to its target (first bend, else green). */
/** ponytail: target = first bend (landing zone) else green; straight-line approximation of the route. */
export function teeLines(h: Hole): GeoJSON.Feature[] {
  const line = playLine(h).coordinates as [number, number][], target = h.bends[0] ?? h.green;
  return teePoints(h).flatMap((q, i) => (i && distToLineM(q, line) > SCORECARD.teeOffLineM
    ? [feat({ type: 'LineString', coordinates: [q, target] }, { color: TEE_COLORS[i] })] : []));
}

type FC = GeoJSON.FeatureCollection;
const fc = (features: GeoJSON.Feature[]): FC => ({ type: 'FeatureCollection', features });
const feat = (geometry: GeoJSON.Geometry, properties: GeoJSON.GeoJsonProperties = {}): GeoJSON.Feature => ({ type: 'Feature', properties, geometry });

function setOrAdd(map: maplibregl.Map, id: string, data: FC): void {
  const s = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
  if (s) s.setData(data); else map.addSource(id, { type: 'geojson', data });
}

// Module-level view state so renderProject (every store change) keeps the hole tool's selection.
let view: { selectedId: string | null; previewId: string | null } = { selectedId: null, previewId: null };
export const setHoleView = (v: { selectedId: string | null; previewId?: string | null }): void => {
  view = { selectedId: v.selectedId, previewId: v.previewId ?? null };
};

export function renderHoles(map: maplibregl.Map, holes: Hole[]): void {
  const opts = view;
  const sel = holes.find((h) => h.id === opts.selectedId);
  const data: Record<string, FC> = {
    'ogm-holes-fairway': fc(holes.map((h) => feat(fairwayPolygon(h), { id: h.id, preview: h.id === opts.previewId }))),
    'ogm-holes-green': fc(holes.map((h) => feat(greenPolygon(h), { id: h.id }))),
    'ogm-holes-tees': fc(holes.flatMap((h) => teePoints(h).map((c, i) => feat({ type: 'Point', coordinates: c }, { id: h.id, color: TEE_COLORS[i] })))),
    'ogm-holes-teelines': fc(holes.flatMap(teeLines)),
    'ogm-holes-line': fc(holes.map((h) => feat(playLine(h), { id: h.id }))),
    'ogm-holes-lz': fc(sel && landingZone(sel) ? [feat(landingZone(sel)!, { id: sel.id })] : []),
    // label text goes through text-field from properties only (names are user data)
    'ogm-holes-label': fc(holes.map((h) => feat({ type: 'Point', coordinates: h.tee }, { id: h.id, label: `${h.number} · P${h.par}` }))),
    'ogm-holes-handles': fc(sel ? [
      feat({ type: 'Point', coordinates: sel.tee }, { id: sel.id, role: 'tee', index: 0 }),
      ...(['yellow', 'red'] as const).map((role, i) => feat({ type: 'Point', coordinates: teePoints(sel)[i + 1] }, { id: sel.id, role, index: 0 })),
      ...sel.bends.map((b, i) => feat({ type: 'Point', coordinates: b }, { id: sel.id, role: 'bend', index: i })),
      feat({ type: 'Point', coordinates: sel.green }, { id: sel.id, role: 'green', index: 0 }),
    ] : []),
  };
  for (const [id, d] of Object.entries(data)) setOrAdd(map, id, d);
  if (map.getLayer('ogm-holes-fairway')) return;
  map.addLayer({ id: 'ogm-holes-fairway', type: 'fill', source: 'ogm-holes-fairway',
    paint: { 'fill-color': '#43a047', 'fill-opacity': ['case', ['get', 'preview'], 0.25, 0.45] } });
  map.addLayer({ id: 'ogm-holes-green', type: 'fill', source: 'ogm-holes-green', paint: { 'fill-color': '#a5e887', 'fill-opacity': 0.9, 'fill-outline-color': '#1b5e20' } });
  map.addLayer({ id: 'ogm-holes-line', type: 'line', source: 'ogm-holes-line', paint: { 'line-color': '#ffffff', 'line-width': 2, 'line-dasharray': [2, 2] } });
  map.addLayer({ id: 'ogm-holes-teelines', type: 'line', source: 'ogm-holes-teelines', paint: { 'line-color': ['get', 'color'], 'line-width': 2, 'line-dasharray': [3, 2] } });
  map.addLayer({ id: 'ogm-holes-lz', type: 'line', source: 'ogm-holes-lz', paint: { 'line-color': '#fdd835', 'line-width': 5, 'line-dasharray': [2, 1] } });
  map.addLayer({ id: 'ogm-holes-tees', type: 'circle', source: 'ogm-holes-tees', paint: { 'circle-color': ['get', 'color'], 'circle-radius': 4, 'circle-stroke-color': '#333', 'circle-stroke-width': 1 } });
  map.addLayer({ id: 'ogm-holes-label', type: 'symbol', source: 'ogm-holes-label',
    layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-offset': [0, -1.4], 'text-allow-overlap': true },
    paint: { 'text-color': '#ffffff', 'text-halo-color': '#1b5e20', 'text-halo-width': 2 } });
  map.addLayer({ id: 'ogm-holes-handles', type: 'circle', source: 'ogm-holes-handles',
    paint: { 'circle-radius': 9, 'circle-color': ['match', ['get', 'role'], 'yellow', '#fff176', 'red', '#e53935', '#ffeb3b'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } });
}
