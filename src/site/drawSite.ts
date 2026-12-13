import type * as maplibregl from 'maplibre-gl';
import { TerraDraw, TerraDrawPolygonMode, TerraDrawSelectMode } from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import type { Project } from '../project/model';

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
  /** Ends the polygon being drawn (same as tapping the first point). */
  finish(): void;
  editPolygons(features: SitePoly[], onChange: (id: string, poly: GeoJSON.Polygon) => void): void;
  stop(): void;
}

export function createDrawController(map: maplibregl.Map): DrawController {
  const polygon = new TerraDrawPolygonMode();
  const draw = new TerraDraw({
    adapter: new TerraDrawMapLibreGLAdapter({ map }),
    modes: [
      polygon,
      new TerraDrawSelectMode({
        flags: { polygon: { feature: { coordinates: { midpoints: true, draggable: true, deletable: true } } } },
      }),
    ],
  });
  let started = false;
  let onFinish: ((id: string, action: string) => void) | undefined;
  draw.on('finish', (id, ctx) => onFinish?.(String(id), ctx.action));
  const begin = () => {
    if (!started) { draw.start(); started = true; }
    onFinish = undefined;
    draw.clear();
  };
  const sig = (fs: { id?: unknown; geometry: GeoJSON.Geometry }[]) =>
    JSON.stringify(fs.map((f) => [f.id, (f.geometry as GeoJSON.Polygon).coordinates]).sort());

  return {
    startPolygon(_purpose, onDone) {
      begin();
      draw.setMode('polygon');
      onFinish = (id) => {
        const g = draw.getSnapshotFeature(id)?.geometry as GeoJSON.Polygon | undefined;
        draw.clear();
        if (g) onDone(g);
      };
    },
    finish: () => polygon.onKeyUp({ key: 'Enter', heldKeys: [], preventDefault() {} }),
    editPolygons(features, onChange) {
      if (!started) { draw.start(); started = true; }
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
      onFinish = undefined;
      if (!started) return;
      draw.clear();
      draw.setMode('static');
    },
  };
}
