import { expect, test } from 'vitest';
import { checkSite, corridorLength, rateTarget } from './check';
import { bowtie, rect } from '../test/geo';
import { building100x100, forest200x200, path1000mWidth6, projWithSite } from '../test/fixtures';

test('überlappende Teilflächen nicht doppelt', () => {
  const p = projWithSite([rect(13, 52, 500, 500), rect(13, 52, 500, 500)]);
  expect(checkSite(p).grossHa).toBeCloseTo(25, 0);
});
test('Gebäude und Weg mindern Netto, Wald nicht', () => {
  const c = checkSite(projWithSite([rect(13, 52, 1000, 500)], [building100x100, forest200x200, path1000mWidth6]));
  expect(c.grossHa).toBeCloseTo(50, 0);
  expect(c.netHa).toBeCloseTo(50 - 1 - 0.6, 0);
  expect(c.forestHa).toBeCloseTo(4, 0);
});
test('gelöschter Bestand zählt nicht', () => {
  const del = { ...building100x100, properties: { ...building100x100.properties, deleted: true } };
  expect(checkSite(projWithSite([rect(13, 52, 1000, 500)], [del])).netHa).toBeCloseTo(50, 0);
});
test('Korridor: langes Rechteck ja, Quadrat nein', () => {
  const f = (g: GeoJSON.Polygon) => ({ type: 'Feature' as const, properties: {}, geometry: g });
  expect(corridorLength(f(rect(13, 52, 700, 120)), 60)).toBeGreaterThan(350);
  expect(corridorLength(f(rect(13, 52, 250, 250)), 60)).toBeLessThan(350);
});
test('Ampel 18 Loch', () => {
  const ok = { grossHa: 60, netHa: 55, forestHa: 0, longestCorridorM: 600, errors: [] };
  expect(rateTarget(ok, { holes: 18, profile: 'standard' }).light).toBe('green');
  expect(rateTarget({ ...ok, netHa: 42 }, { holes: 18, profile: 'standard' }).light).toBe('yellow');
  const r = rateTarget({ ...ok, longestCorridorM: 300 }, { holes: 18, profile: 'standard' });
  expect(r.light).toBe('red');
  expect(r.reasons.join(' ')).toContain('300');
});
test('sich selbst schneidendes Polygon → errors, kein Throw', () => {
  const c = checkSite(projWithSite([bowtie]));
  expect(c.errors.length).toBeGreaterThan(0);
  expect(c.netHa).toBe(0);
});
test('ungültiges (NaN-)OSM-Polygon kippt die Prüfung nicht', () => {
  const bad = { ...building100x100, properties: { ...building100x100.properties, id: 'bad' }, geometry: { type: 'Polygon', coordinates: [[[13.001, 52.001], [13.002, NaN], [13.002, 52.002], [13.001, 52.001]]] } as GeoJSON.Polygon };
  const c = checkSite(projWithSite([rect(13, 52, 1000, 500)], [bad, building100x100]));
  expect(c.errors).toEqual([]);
  expect(c.netHa).toBeCloseTo(49, 0);
});
