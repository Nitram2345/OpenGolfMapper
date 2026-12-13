import { expect, test } from 'vitest';
import { newProject } from '../project/model';
import { mergeExisting } from '../osm/overpass';
import { osmHouseOld, osmPath, userTree, projWith } from '../test/fixtures';
import { square } from '../test/geo';
import { addExisting, removeExisting, setPublic, updateExistingGeometry } from './edit';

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
