import { expect, test, vi } from 'vitest';
import { imagerySource, IMAGERY_PRESETS, nextImageryStep } from './imagery';

test('esri ohne Schlüssel → null', () => {
  expect(imagerySource({ imagery: 'esri', esriKey: '' })).toBeNull();
});
test('esri mit Schlüssel → Token in URL', () => {
  const s = imagerySource({ imagery: 'esri', esriKey: 'ABC' })!;
  expect(s.tiles[0]).toContain('World_Imagery/MapServer/tile/{z}/{y}/{x}?token=ABC');
  expect(s.attribution).toMatch(/Esri/);
});
test('none → null', () => expect(imagerySource({ imagery: 'none', esriKey: 'x' })).toBeNull());
test('wms preset → bbox-Platzhalter', () => {
  const id = IMAGERY_PRESETS[0].id;
  expect(imagerySource({ imagery: `wms:${id}`, esriKey: '' })!.tiles[0]).toContain('{bbox-epsg-3857}');
});

import { applyImagery } from './imagery';
import { loadSettings } from '../ui/settings';

const fakeMap = () => {
  const layers: any[] = [{ id: 'bg', type: 'background' }, { id: 'lbl', type: 'symbol' }, { id: 'hillshade' }];
  const m: any = {
    layers, before: undefined as unknown,
    getLayer: (id: string) => layers.find((l) => l.id === id),
    getSource: () => undefined, removeLayer: () => {}, addSource: () => {},
    getStyle: () => ({ layers }),
    addLayer: (l: any, b: unknown) => { m.before = b; layers.push(l); },
  };
  return m;
};
test('applyImagery: opacity + vor Beschriftung', () => {
  const m = fakeMap();
  applyImagery(m, { imagery: 'wms:bb-dop', esriKey: '', imageryOn: true, imageryOpacity: 0.3 });
  expect(m.layers.find((l: any) => l.id === 'imagery').paint['raster-opacity']).toBe(0.3);
  expect(m.before).toBe('lbl');
});
test('applyImagery: aus → keine Ebene', () => {
  const m = fakeMap();
  applyImagery(m, { imagery: 'wms:bb-dop', esriKey: '', imageryOn: false, imageryOpacity: 0.3 });
  expect(m.layers).toHaveLength(3);
});
test('loadSettings: Deckkraft clamp/default', () => {
  let raw = '';
  vi.stubGlobal('localStorage', { getItem: () => raw });
  const set = (o: unknown) => (raw = JSON.stringify(o));
  set({ imageryOpacity: 5 }); expect(loadSettings().imageryOpacity).toBe(1);
  set({ imageryOpacity: -1 }); expect(loadSettings().imageryOpacity).toBe(0);
  set({ imageryOpacity: 'x' }); expect(loadSettings().imageryOpacity).toBe(0.6);
  set({ imagery: 'esri' }); expect(loadSettings()).toMatchObject({ imageryOpacity: 0.6, imageryOn: true, imagery: 'esri' });
  set({ imageryOn: false }); expect(loadSettings().imageryOn).toBe(false);
});

test('nextImageryStep: Zyklus aus → 20 … 100 → aus', () => {
  let c = { on: false, opacity: 0.6 };
  const seen: (number | null)[] = [];
  for (let i = 0; i < 6; i++) { c = nextImageryStep(c.on, c.opacity); seen.push(c.on ? c.opacity : null); }
  expect(seen).toEqual([0.2, 0.4, 0.6, 0.8, 1, null]);
});
test('nextImageryStep: Zwischenwert → nächste Stufe darüber', () => {
  expect(nextImageryStep(true, 0.33)).toEqual({ on: true, opacity: 0.4 });
  expect(nextImageryStep(true, 0.6)).toEqual({ on: true, opacity: 0.8 });
  expect(nextImageryStep(true, 1).on).toBe(false);
});
