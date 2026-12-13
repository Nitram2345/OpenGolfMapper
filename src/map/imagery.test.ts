import { expect, test } from 'vitest';
import { imagerySource, IMAGERY_PRESETS } from './imagery';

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
