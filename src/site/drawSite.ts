import type * as maplibregl from 'maplibre-gl';
import { TerraDraw, TerraDrawLineStringMode, TerraDrawPointMode, TerraDrawPolygonMode, TerraDrawSelectMode } from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import type { Project } from '../project/model';
import { t } from '../i18n/de';
import { clearSpan, drawingSegment, showSpan } from '../map/readout';

type SitePoly = GeoJSON.Feature<GeoJSON.Polygon, { id: string }>;
const touch = (p: Project, site: SitePoly[]): Project => ({ ...p, site, updatedAt: new Date().toISOString() });

export const addSitePolygon = (p: Project, poly: GeoJSON.Polygon): Project =>
  touch(p, [...p.site, { type: 'Feature', properties: { id: crypto.randomUUID() }, geometry: poly }]);
export const updateSitePolygon = (p: Project, id: string, poly: GeoJSON.Polygon): Project =>
  touch(p, p.site.map((f) => (f.properties.id === id ? { ...f, geometry: poly } : f)));
export const removeSitePolygon = (p: Project, id: string): Project =>
  touch(p, p.site.filter((f) => f.properties.id !== id));

export interface DrawController {
  startPolygon(purpose: 'site' | 'blocked', onDone: (poly: GeoJSON.Polygon) => void): void;
  startPoint(onDone: (pt: GeoJSON.Point) => void): void;
  startLine(onDone: (line: GeoJSON.LineString) => void): void;
  /** Edit the geometry of one feature (any type); fires onChange after each edit. */
  editGeometry(geom: GeoJSON.Polygon | GeoJSON.LineString | GeoJSON.Point, onChange: (g: GeoJSON.Geometry) => void): void;
  /** Ends the polygon/line being drawn (same as tapping the last point / first point). */
  finish(): void;
  editPolygons(features: SitePoly[], onChange: (id: string, poly: GeoJSON.Polygon) => void): void;
  stop(): void;
}

export function createDrawController(map: maplibregl.Map, setReadout: (s: string | null) => void = () => {}): DrawController {
  const polygon = new TerraDrawPolygonMode({ keyEvents: { finish: 'Enter', cancel: 'Escape' } });
  const line = new TerraDrawLineStringMode({ keyEvents: { finish: 'Enter', cancel: 'Escape' } });
  const draw = new TerraDraw({
    adapter: new TerraDrawMapLibreGLAdapter({ map }),
    modes: [
      polygon,
      line,
      new TerraDrawPointMode(),
      new TerraDrawSelectMode({
        flags: {
          polygon: { feature: { coordinates: { midpoints: true, draggable: true, deletable: true } } },
          linestring: { feature: { draggable: false, coordinates: { midpoints: true, draggable: true, deletable: true } } },
          point: { feature: { draggable: true } },
        },
      }),
    ],
  });
  // Terra Draw also closes a polygon when the user taps near the *previous* point,
  // which ends drawings early on touch/zoomed-out maps. Only the first point or "Fertig"
  // should close. ponytail: patches a private behavior (terra-draw 1.40); drop if an option appears.
  const closing = (polygon as unknown as { closingPoints?: { isPolygonClosingPoints(e: unknown): { isClosing: boolean; isPreviousClosing: boolean } } }).closingPoints;
  if (closing) {
    const orig = closing.isPolygonClosingPoints.bind(closing);
    closing.isPolygonClosingPoints = (e) => ({ ...orig(e), isPreviousClosing: false });
  }
  let started = false;
  let onFinish: ((id: string, action: string) => void) | undefined;
  // Deferred so Terra Draw finishes its own event dispatch before handlers stop/switch modes.
  draw.on('finish', (id, ctx) => {
    clearSpan(setReadout);
    const fn = onFinish;
    if (fn) setTimeout(() => onFinish === fn && fn(String(id), ctx.action), 0);
  });
  // live length + height of the segment being drawn (last point → cursor)
  draw.on('change', (ids) => {
    const mode = draw.getMode();
    if (mode !== 'polygon' && mode !== 'linestring') return;
    const f = ids.length ? draw.getSnapshotFeature(ids[0]) : undefined;
    const seg = f && drawingSegment(f.geometry);
    if (seg) showSpan(setReadout, t('readoutSegment'), seg[0], seg[1]);
  });
  const start = () => {
    if (!started) { draw.start(); started = true; }
  };
  const begin = () => {
    start();
    onFinish = undefined;
    clearSpan(setReadout);
    draw.clear();
  };
  const sig = (fs: { id?: unknown; geometry: GeoJSON.Geometry }[]) =>
    JSON.stringify(fs.map((f) => [f.id, (f.geometry as GeoJSON.Polygon).coordinates]).sort());

  let pending: (() => void) | undefined;
  const api: DrawController = {
    startPolygon(_purpose, onDone) {
      begin();
      draw.setMode('polygon');
      onFinish = (id) => {
        onFinish = undefined; // one-shot: a later tap must not re-fire this
        const g = draw.getSnapshotFeature(id)?.geometry as GeoJSON.Polygon | undefined;
        draw.clear();
        if (g && g.coordinates[0].length >= 4) onDone(g); // ring needs >= 3 points + closing point
      };
    },
    startPoint(onDone) {
      begin();
      draw.setMode('point');
      onFinish = (id) => {
        onFinish = undefined; // one-shot: a later tap must not re-fire this
        const g = draw.getSnapshotFeature(id)?.geometry as GeoJSON.Point | undefined;
        draw.clear();
        if (g) onDone(g);
      };
    },
    startLine(onDone) {
      begin();
      draw.setMode('linestring');
      onFinish = (id) => {
        onFinish = undefined; // one-shot: a later tap must not re-fire this
        const g = draw.getSnapshotFeature(id)?.geometry as GeoJSON.LineString | undefined;
        draw.clear();
        if (g && g.coordinates.length >= 2) onDone(g);
      };
    },
    editGeometry(geom, onChange) {
      start();
      draw.clear();
      const mode = ({ Polygon: 'polygon', LineString: 'linestring', Point: 'point' } as const)[geom.type];
      draw.addFeatures([{ type: 'Feature', geometry: geom, properties: { mode } }]);
      onFinish = (id, action) => {
        if (action === 'draw') return;
        const f = draw.getSnapshotFeature(id);
        if (f) onChange(structuredClone(f.geometry));
      };
      draw.setMode('select');
    },
    finish: () => (draw.getMode() === 'linestring' ? line : polygon).onKeyUp({ key: 'Enter', heldKeys: [], preventDefault() {} }),
    editPolygons(features, onChange) {
      start();
      onFinish = (id, action) => {
        if (action === 'draw') return;
        const f = draw.getSnapshotFeature(id);
        if (f) onChange(String(id), structuredClone(f.geometry) as GeoJSON.Polygon);
      };
      const want = features.map((f) => ({ id: f.properties.id, geometry: f.geometry }));
      if (sig(draw.getSnapshot()) !== sig(want)) {
        draw.clear();
        draw.addFeatures(want.map((f) => ({ id: f.id, type: 'Feature', geometry: f.geometry, properties: { mode: 'polygon' } })));
      }
      if (draw.getMode() !== 'select') draw.setMode('select');
    },
    stop() {
      pending = undefined;
      onFinish = undefined;
      clearSpan(setReadout);
      if (!started) return;
      draw.clear();
      draw.setMode('static');
    },
  };
  // draw.start() needs a loaded style: until the first 'load' event, defer (latest call wins).
  // map.loaded() is false whenever tiles load, so track the first load with a flag instead.
  let ready = map.loaded();
  if (!ready) map.once('load', () => { ready = true; const f = pending; pending = undefined; f?.(); });
  const gate = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A) => {
    if (ready) return fn(...a);
    pending = () => fn(...a);
  };
  return {
    startPolygon: gate(api.startPolygon),
    startPoint: gate(api.startPoint),
    startLine: gate(api.startLine),
    editGeometry: gate(api.editGeometry),
    finish: api.finish,
    editPolygons: gate(api.editPolygons),
    stop: api.stop,
  };
}
