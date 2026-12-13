import { t } from '../i18n/de';
import type { Project } from './model';

export class ProjectFileError extends Error {}

export const serializeProject = (p: Project): string => JSON.stringify(p, null, 2);

export function parseProjectFile(text: string): Project {
  let o: any;
  try {
    o = JSON.parse(text);
  } catch {
    throw new ProjectFileError(t('importInvalid'));
  }
  if (typeof o?.schema === 'number' && o.schema > 1) throw new ProjectFileError(t('importNewerSchema'));
  if (o?.schema !== 1 || !Array.isArray(o.site) || !Array.isArray(o.existing)
    || typeof o.id !== 'string' || typeof o.name !== 'string') throw new ProjectFileError(t('importInvalid'));
  return o as Project;
}
