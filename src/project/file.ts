import { t } from '../i18n/de';
import type { Project } from './model';

export class ProjectFileError extends Error {}

export const serializeProject = (p: Project): string => JSON.stringify(p, null, 2);

export function validateProject(o: any): Project {
  if (typeof o?.schema === 'number' && o.schema > 1) throw new ProjectFileError(t('importNewerSchema'));
  if (o?.schema !== 1 || !Array.isArray(o.site) || !Array.isArray(o.existing)
    || typeof o.id !== 'string' || typeof o.name !== 'string') throw new ProjectFileError(t('importInvalid'));
  return o as Project;
}

export function parseProjectFile(text: string): Project {
  try {
    return validateProject(JSON.parse(text));
  } catch (e) {
    throw e instanceof ProjectFileError ? e : new ProjectFileError(t('importInvalid'));
  }
}
