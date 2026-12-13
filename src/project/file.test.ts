import { expect, test } from 'vitest';
import { newProject } from './model';
import { parseProjectFile, serializeProject, ProjectFileError } from './file';
import { t } from '../i18n/de';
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
