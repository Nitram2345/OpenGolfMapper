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
