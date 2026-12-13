import { expect, test } from 'vitest';
import { newProject, type Facility } from '../project/model';
import { parseProjectFile, serializeProject } from '../project/file';
import { checkFacilities } from '../rules/facilityRules';
import { destination, type LngLat } from '../geo/metric';
import { T } from '../test/holes';
import { addFacility, removeFacility } from './edit';

const poly = (a: LngLat[]): GeoJSON.Polygon => ({ type: 'Polygon', coordinates: [[...a, a[0]]] });
/** l × w rectangle rotated by deg */
const rect = (l: number, w: number, deg: number) => {
  const p1 = destination(T, deg, l), p2 = destination(p1, deg + 90, w), p3 = destination(T, deg + 90, w);
  return poly([T, p1, p2, p3]);
};
const withRange = (g: GeoJSON.Polygon) => addFacility(newProject(), g, 'range');

test('Validierung: falsche Geometrie / unbekannte Art verworfen, gültige bleibt', () => {
  const id = () => crypto.randomUUID();
  const pt: GeoJSON.Point = { type: 'Point', coordinates: [13, 52] };
  const mk = (kind: string, geometry: GeoJSON.Geometry) => ({ type: 'Feature', geometry, properties: { id: id(), kind } });
  const p = { ...newProject(), facilities: [mk('wc', pt), mk('wc', rect(10, 10, 0)), mk('ufo', pt), mk('range', rect(10, 10, 0)), mk('wc', { type: 'Point', coordinates: [13, 952] })] };
  const r = parseProjectFile(JSON.stringify(p));
  expect(r.facilities!.map((f) => f.properties.kind)).toEqual(['wc', 'range']);
  expect(parseProjectFile(serializeProject(newProject())).facilities).toBeUndefined();
});

test('add/remove', () => {
  const p = withRange(rect(300, 100, 0));
  expect(p.facilities).toHaveLength(1);
  expect(removeFacility(p, (p.facilities as Facility[])[0].properties.id).facilities).toHaveLength(0);
});

test('RANGE: 300×100 (37° gedreht) ok, 200×100 und 300×60 → Hinweis', () => {
  expect(checkFacilities(withRange(rect(300, 100, 37)))).toHaveLength(0);
  const f = checkFacilities(withRange(rect(200, 100, 37)));
  expect(f).toHaveLength(1); expect(f[0].ruleId).toBe('RANGE'); expect(f[0].vars).toEqual({ ist: '200 × 100 m', soll: '250 × 80 m' });
  expect(checkFacilities(withRange(rect(300, 60, 0)))).toHaveLength(1);
});

test('RANGE: kantenparallel exakt (300×78 → Hinweis, 300×82 → ok bei 37,5°)', () => {
  expect(checkFacilities(withRange(rect(300, 78, 37.5)))).toHaveLength(1);
  expect(checkFacilities(withRange(rect(300, 82, 37.5)))).toHaveLength(0);
});

test('Validierung: doppelte IDs, zu kurze Ringe/Linien verworfen', () => {
  const id = crypto.randomUUID();
  const mk = (kind: string, geometry: GeoJSON.Geometry, i = crypto.randomUUID()) => ({ type: 'Feature', geometry, properties: { id: i, kind } });
  const pt: GeoJSON.Point = { type: 'Point', coordinates: [13, 52] };
  const p = { ...newProject(), facilities: [mk('wc', pt, id), mk('wc', pt, id),
    mk('range', { type: 'Polygon', coordinates: [[[13, 52], [13.1, 52], [13, 52]]] }),
    mk('golfpath', { type: 'LineString', coordinates: [[13, 52]] }), mk('golfpath', { type: 'LineString', coordinates: [[13, 52], [13.1, 52]] })] };
  expect(parseProjectFile(JSON.stringify(p)).facilities!.map((f) => f.properties.kind)).toEqual(['wc', 'golfpath']);
});
