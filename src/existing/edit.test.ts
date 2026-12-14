import { expect, test } from 'vitest';
import { newProject } from '../project/model';
import { mergeExisting } from '../osm/overpass';
import { osmHouseOld, osmPath, userTree, projWith } from '../test/fixtures';
import { square } from '../test/geo';
import { createStore } from '../state/store';
import { addExisting, relocatedPaths, removeExisting, setPublic, updateExistingGeometry } from './edit';

test('setPublic markiert OSM-Weg als bearbeitet', () => {
  const p = setPublic(projWith(osmPath), osmPath.properties.id, false);
  expect(p.existing[0].properties).toMatchObject({ public: false, tags: expect.objectContaining({ 'ogm:edited': 'yes' }) });
});
test('gelöschtes OSM-Objekt kommt beim Neuladen nicht zurück', () => {
  const p = removeExisting(projWith(osmHouseOld), osmHouseOld.properties.id);
  const m = mergeExisting(p, [osmHouseOld]);
  expect(m.existing.filter((f) => !f.properties.deleted)).toHaveLength(0);
});
test('Sperrfläche hinzufügen', () => {
  const p = addExisting(newProject(), square(0, 0, 0.001), 'blocked');
  expect(p.existing[0].properties).toMatchObject({ kind: 'blocked', source: 'user' });
});
test('Nutzerobjekt löschen entfernt es; Geometrie ändern markiert OSM als bearbeitet', () => {
  expect(removeExisting(projWith(userTree), userTree.properties.id).existing).toHaveLength(0);
  const p = updateExistingGeometry(projWith(osmPath), osmPath.properties.id, { type: 'LineString', coordinates: [[0, 0], [1, 1]] });
  expect(p.existing[0].geometry).toMatchObject({ coordinates: [[0, 0], [1, 1]] });
  expect(p.existing[0].properties.tags).toMatchObject({ 'ogm:edited': 'yes' });
});

const line2 = { type: 'LineString', coordinates: [[13, 52], [13.002, 52]] } as GeoJSON.Geometry;
test('OSM-Weg bearbeiten → relocated', () => {
  const p = updateExistingGeometry(projWith(osmPath), osmPath.properties.id, line2);
  expect(p.existing[0].properties.relocated).toBe(true);
});
test('Nutzer-Weg bearbeiten → nicht relocated', () => {
  const p0 = addExisting(newProject(), line2, 'path');
  const p = updateExistingGeometry(p0, p0.existing[0].properties.id, line2);
  expect(p.existing[0].properties.relocated).toBeUndefined();
});
test('OSM-Gebäude bearbeiten → nicht relocated', () => {
  expect(updateExistingGeometry(projWith(osmHouseOld), osmHouseOld.properties.id, osmHouseOld.geometry).existing[0].properties.relocated).toBeUndefined();
});
test('Undo nimmt relocated zurück', () => {
  const s = createStore(projWith(osmPath));
  s.set((p) => updateExistingGeometry(p, osmPath.properties.id, line2));
  expect(relocatedPaths(s.get())).toHaveLength(1);
  s.undo();
  expect(relocatedPaths(s.get())).toHaveLength(0);
});
test('relocatedPaths liefert Länge in m, ignoriert gelöschte', () => {
  const p = updateExistingGeometry(projWith(osmPath), osmPath.properties.id, line2);
  const [r] = relocatedPaths(p);
  expect(r.id).toBe(osmPath.properties.id);
  expect(r.lengthM).toBeGreaterThan(130);
  expect(r.lengthM).toBeLessThan(140);
  expect(relocatedPaths(removeExisting(p, osmPath.properties.id))).toEqual([]);
});
test('relocatedPaths summiert MultiLineString', () => {
  const one = relocatedPaths(updateExistingGeometry(projWith(osmPath), osmPath.properties.id, line2))[0].lengthM;
  const multi = { type: 'MultiLineString', coordinates: [[[13, 52], [13.002, 52]], [[13, 52.01], [13.002, 52.01]]] } as GeoJSON.Geometry;
  const [r] = relocatedPaths(updateExistingGeometry(projWith(osmPath), osmPath.properties.id, multi));
  expect(r.lengthM).toBeCloseTo(2 * one, -1);
});
