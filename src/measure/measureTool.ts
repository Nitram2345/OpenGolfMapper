import type * as maplibregl from 'maplibre-gl';
import { distM, type LngLat } from '../geo/metric';
import { t } from '../i18n/de';
import { helpEl } from '../ui/help';
import { elevationM } from '../map/elevation';
import { profileSvg } from '../holes/holeCard';
import { PROFILE_MAX_SAMPLES, STEP_M } from '../config';
import type { Shell } from '../ui/shell';

export function measureLabels(pts: LngLat[]): { segmentsM: number[]; totalM: number } {
  const segmentsM = pts.slice(1).map((p, i) => distM(pts[i], p));
  return { segmentsM, totalM: segmentsM.reduce((s, m) => s + m, 0) };
}

/** Height along the measured points: start→end diff, total ascent and descent (m); null if a height is missing. */
export function climb(hs: (number | null)[]): { diff: number; up: number; down: number } | null {
  if (hs.length < 2 || hs.some((h) => h == null)) return null;
  const d = (hs as number[]).slice(1).map((h, i) => h - (hs[i] as number));
  return { diff: d.reduce((s, x) => s + x, 0), up: d.filter((x) => x > 0).reduce((s, x) => s + x, 0), down: d.filter((x) => x < 0).reduce((s, x) => s + x, 0) };
}
const signed = (n: number) => `${Math.round(n) > 0 ? '+' : ''}${Math.round(n)}`;

/** Point m metres along the polyline (clamped to its ends). */
export function alongM(pts: LngLat[], m: number): LngLat {
  for (let i = 0; i + 1 < pts.length; i++) {
    const d = distM(pts[i], pts[i + 1]);
    if (m <= d && d > 0) { const f = Math.max(0, m) / d; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]; }
    m -= d;
  }
  return pts[pts.length - 1];
}
/** Sample distances along a line of length totalM: every STEP_M, at most PROFILE_MAX_SAMPLES (long lines get a wider step), end included. */
export function profileDistances(totalM: number): number[] {
  const step = Math.max(STEP_M, totalM / PROFILE_MAX_SAMPLES);
  return [...Array.from({ length: Math.ceil(totalM / step) }, (_, i) => i * step), totalM];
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
      layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-offset': ['coalesce', ['get', 'off'], ['literal', [0, -1]]], 'text-allow-overlap': true },
      paint: { 'text-color': '#ffffff', 'text-halo-color': ['coalesce', ['get', 'halo'], '#b71c1c'], 'text-halo-width': 2 } });
  }
  const set = (id: string, d: GeoJSON.FeatureCollection) => (map.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(d);
  const m = (n: number) => t('measureM', { m: Math.round(n) });
  let seq = 0;

  function render() {
    const { segmentsM, totalM } = measureLabels(pts);
    set(SRC, fc(pts.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } }] : []));
    set(SRC_PTS, fc(pts.map((p) => pt(p))));
    // labels: segment length (+ height diff), point height ü. NN below each point; heights arrive async from the terrain tiles
    const labels = (hs: (number | null)[]) => set(SRC_LBL, fc([
      ...segmentsM.map((s, i) => pt([(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2],
        { label: hs[i] != null && hs[i + 1] != null ? `${m(s)} · ${signed(hs[i + 1]! - hs[i]!)} m` : m(s) })),
      ...pts.map((p, i) => pt(p, { label: hs[i] != null ? t('measureHeightPt', { h: Math.round(hs[i]!) }) : '', off: [0, 1.2], halo: '#37474f' })),
    ]));
    labels([]);
    const n = ++seq;
    let profiled = false; // profile values win over the coarser point-to-point values, whichever arrives last
    const heightLine = Object.assign(document.createElement('p'), { textContent: pts.length > 1 ? t('holeHeightLoading') : '' });
    void Promise.all(pts.map(elevationM)).then((hs) => {
      if (n !== seq) return;
      labels(hs);
      const c = climb(hs);
      if (!profiled) heightLine.textContent = pts.length < 2 ? '' : c ? t('measureClimb', { d: signed(c.diff), up: signed(c.up), down: signed(c.down) }) : t('measureClimb', { d: '–', up: '–', down: '–' });
    });
    // elevation profile along the whole measured line; dashed marks at the measured points
    const profile = document.createElement('div');
    if (pts.length > 1) {
      const ds = profileDistances(totalM);
      void Promise.all(ds.map((d) => elevationM(alongM(pts, d)))).then((hs) => {
        if (n !== seq || hs.some((h) => h == null)) return;
        const marks = segmentsM.slice(0, -1).reduce<number[]>((a, s) => [...a, (a[a.length - 1] ?? 0) + s], []);
        profile.innerHTML = profileSvg(ds, hs as number[], marks, null);
        const c = climb(hs); // ascent/descent along the profile, not just between the tapped points
        if (c) { profiled = true; heightLine.textContent = t('measureClimb', { d: signed(c.diff), up: signed(c.up), down: signed(c.down) }); }
      });
    }
    if (!active) return;
    const btn = (text: string, onclick: () => void, disabled = false) => Object.assign(document.createElement('button'), { textContent: text, onclick, disabled });
    const info = Object.assign(document.createElement('h3'), { textContent: pts.length > 1 ? `${t('measureTotal')}: ${m(totalM)}` : t('toolMeasure') });
    const row = Object.assign(document.createElement('div'), { className: 'row' });
    row.append(btn(t('measureUndo'), () => { pts.pop(); render(); }, !pts.length),
      btn(t('measureNew'), () => { pts = []; render(); }, !pts.length), helpEl(t('measureHint')));
    el.replaceChildren(info, heightLine, profile, row);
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
