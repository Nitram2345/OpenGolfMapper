import { describe, expect, test } from 'vitest';
import { newProject } from './model';
import { parseProjectFile, serializeProject, ProjectFileError } from './file';
import { t } from '../i18n/de';
import { validHoleFixture } from '../test/holes';
test('Roundtrip', () => {
  const p = newProject('Test'); expect(parseProjectFile(serializeProject(p))).toEqual(p);
});
test('Müll → ProjectFileError', () => {
  expect(() => parseProjectFile('{"foo":1}')).toThrow(ProjectFileError);
  expect(() => parseProjectFile('nicht json')).toThrow(ProjectFileError);
});
test('neueres Schema → eigene Meldung', () => {
  const p = { ...newProject(), schema: 2 };
  expect(() => parseProjectFile(JSON.stringify(p))).toThrow(t('importNewerSchema'));
});
test('ungültige Features werden verworfen, kein Throw', () => {
  const good = { type: 'Feature', properties: { id: crypto.randomUUID() }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } };
  const p = { ...newProject(), site: [{}, good, { ...good, properties: { id: '"><img src=x>' } }],
    existing: [{ ...good, properties: { id: 'osm:way/1', kind: 'ufo', source: 'osm' } },
      { ...good, properties: { id: 'osm:way/2', kind: 'forest', source: 'osm' } }] };
  const r = parseProjectFile(JSON.stringify(p));
  expect(r.site).toHaveLength(1);
  expect(r.existing.map((f) => f.properties.id)).toEqual(['osm:way/2']);
});

describe('Löcher und Regelfelder', () => {
  test('alte Datei ohne holes lädt; kaputtes Loch wird verworfen', () => {
    const p = newProject();
    expect(parseProjectFile(JSON.stringify(p)).holes ?? []).toEqual([]);
    const bad = { ...p, holes: [{ id: 'x' }, validHoleFixture] };
    expect(parseProjectFile(JSON.stringify(bad)).holes).toHaveLength(1);
  });
  test('ignored/ruleOverrides: ungültige Einträge verworfen', () => {
    const p = { ...newProject(), ignored: ['a', 3], ruleOverrides: { C1: 50, C2: 'x' } };
    const r = parseProjectFile(JSON.stringify(p));
    expect(r.ignored).toEqual(['a']); expect(r.ruleOverrides).toEqual({ C1: 50 });
  });
  test('doppelte IDs, signature-Typ, Nummern lückenlos, ruleOverrides-Array', () => {
    const id2 = '22222222-2222-4222-8222-222222222222', id3 = '33333333-3333-4333-8333-333333333333';
    const p = { ...newProject(), ruleOverrides: [1, 2],
      holes: [{ ...validHoleFixture, number: 5 }, { ...validHoleFixture, number: 6 },
        { ...validHoleFixture, id: id2, number: 2, signature: 'ja' }, { ...validHoleFixture, id: id3, number: 9, signature: true }] };
    const r = parseProjectFile(JSON.stringify(p));
    expect(r.holes!.map((h) => [h.id, h.number])).toEqual([[validHoleFixture.id, 1], [id3, 2]]);
    expect(r.ruleOverrides).toBeUndefined();
  });
});

test('ruleOverrides negativ und Koordinaten außerhalb des Bereichs verworfen', () => {
  const p = { ...newProject(), ruleOverrides: { a: -1, b: 5 } };
  expect(parseProjectFile(JSON.stringify(p)).ruleOverrides).toEqual({ b: 5 });
  const h = validHoleFixture;
  const bad = { ...newProject(), holes: [{ ...h, tee: [200, 0] }, { ...h, id: crypto.randomUUID(), green: [0, 91] }] };
  expect(parseProjectFile(JSON.stringify(bad)).holes).toEqual([]);
});
test('ignoreReasons: ungültige verworfen, lange gekürzt', () => {
  const p = { ...newProject(), ignoreReasons: { a: 'x'.repeat(300), b: 5, c: 'ok' } };
  expect(parseProjectFile(JSON.stringify(p)).ignoreReasons).toEqual({ a: 'x'.repeat(200), c: 'ok' });
  expect(parseProjectFile(JSON.stringify({ ...newProject(), ignoreReasons: [1] })).ignoreReasons).toBeUndefined();
});

describe('relocated', () => {
  const mk = (properties: object) => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] } });
  const load = (...f: object[]) => parseProjectFile(JSON.stringify({ ...newProject(), existing: f })).existing;
  test('relocated: "yes" verwirft das Feature', () => {
    expect(load(mk({ id: 'osm:way/1', kind: 'path', source: 'osm', relocated: 'yes' }))).toHaveLength(0);
  });
  test('relocated nur bei OSM-Weg, sonst Flag entfernt', () => {
    const r = load(mk({ id: 'osm:way/1', kind: 'path', source: 'osm', relocated: true }), mk({ id: 'osm:way/2', kind: 'hedge', source: 'osm', relocated: true }),
      mk({ id: crypto.randomUUID(), kind: 'path', source: 'user', relocated: true }));
    expect(r.map((f) => f.properties.relocated)).toEqual([true, undefined, undefined]);
  });
});

test('shaped: nur boolean true bleibt', () => {
  const p = newProject();
  const load = (shaped: unknown) => parseProjectFile(JSON.stringify({ ...p, holes: [{ ...validHoleFixture, shaped }] })).holes![0];
  expect(load(true).shaped).toBe(true);
  expect(load('yes').shaped).toBeUndefined();
});
