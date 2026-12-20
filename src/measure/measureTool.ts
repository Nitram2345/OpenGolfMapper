import type * as maplibregl from 'maplibre-gl';
import { distM, type LngLat } from '../geo/metric';
import { t } from '../i18n/de';
import { helpEl } from '../ui/help';
import type { Shell } from '../ui/shell';

export function measureLabels(pts: LngLat[]): { segmentsM: number[]; totalM: number } {
  const segmentsM = pts.slice(1).map((p, i) => distM(pts[i], p));
  return { segmentsM, totalM: segmentsM.reduce((s, m) => s + m, 0) };
}

const SRC = 'ogm-measure';
const SRC_PTS = 'ogm-measure-pts';
const SRC_LBL = 'ogm-measure-lbl';
const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });
const pt = (c: LngLat, properties: GeoJSON.GeoJsonProperties = {}): GeoJSON.Feature => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: c } });

/** Sticky measure tool: every tap adds a point. Nothing is stored in the project (no undo entries). */
export function createMeasureTool(map: maplibregl.Map, shell: Shell, onExit: () => void) {
  let pts: LngLat[] = [];
  let active = false;
  const el = shell.panelEl;

  function ensureLayers() {
    if (map.getSource(SRC)) return;
    for (const id of [SRC, SRC_PTS, SRC_LBL]) map.addSource(id, { type: 'geojson', data: fc([]) });
    map.addLayer({ id: SRC, type: 'line', source: SRC, paint: { 'line-color': '#e53935', 'line-width': 3 } });
    map.addLayer({ id: SRC_PTS, type: 'circle', source: SRC_PTS, paint: { 'circle-radius': 5, 'circle-color': '#ffffff', 'circle-stroke-color': '#e53935', 'circle-stroke-width': 2 } });
    map.addLayer({ id: SRC_LBL, type: 'symbol', source: SRC_LBL,
      layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-offset': [0, -1], 'text-allow-overlap': true },
      paint: { 'text-color': '#ffffff', 'text-halo-color': '#b71c1c', 'text-halo-width': 2 } });
  }
  const set = (id: string, d: GeoJSON.FeatureCollection) => (map.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(d);
  const m = (n: number) => t('measureM', { m: Math.round(n) });

  function render() {
    const { segmentsM, totalM } = measureLabels(pts);
    set(SRC, fc(pts.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } }] : []));
    set(SRC_PTS, fc(pts.map((p) => pt(p))));
    set(SRC_LBL, fc(segmentsM.map((s, i) => pt([(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2], { label: m(s) }))));
    if (!active) return;
    const btn = (text: string, onclick: () => void, disabled = false) => Object.assign(document.createElement('button'), { textContent: text, onclick, disabled });
    const info = Object.assign(document.createElement('h3'), { textContent: pts.length > 1 ? `${t('measureTotal')}: ${m(totalM)}` : t('toolMeasure') });
    const row = Object.assign(document.createElement('div'), { className: 'row' });
    row.append(btn(t('measureUndo'), () => { pts.pop(); render(); }, !pts.length),
      btn(t('measureNew'), () => { pts = []; render(); }, !pts.length), helpEl(t('measureHint')));
    el.replaceChildren(info, row);
  }
  const click = (e: maplibregl.MapMouseEvent) => { pts.push([e.lngLat.lng, e.lngLat.lat]); render(); };

  return {
    enter() {
      if (active) return;
      active = true;
      ensureLayers();
      map.doubleClickZoom.disable(); // a double tap adds two points, no zoom
      map.on('click', click);
      render();
    },
    exit() {
      if (!active) return;
      active = false;
      pts = [];
      map.off('click', click);
      map.doubleClickZoom.enable();
      render();
      el.replaceChildren();
    },
  };
}
