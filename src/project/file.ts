import { t } from '../i18n/de';
import type { Project } from './model';

export class ProjectFileError extends Error {}

export const serializeProject = (p: Project): string => JSON.stringify(p, null, 2);

const KINDS = ['building', 'water', 'ditch', 'path', 'tree', 'tree_row', 'hedge', 'forest', 'sand', 'power_line', 'power_mast', 'blocked'];
const GEOMS = ['Point', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'];
const ID_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|osm:(node|way|relation)\/\d+)$/i;
const coordsOk = (c: unknown): boolean =>
  Array.isArray(c) && c.length > 0 && (typeof c[0] === 'number' ? c.length >= 2 && c.every((n) => Number.isFinite(n)) : c.every(coordsOk));
const baseOk = (f: any) =>
  f?.type === 'Feature' && typeof f.properties?.id === 'string' && ID_RE.test(f.properties.id) && coordsOk(f.geometry?.coordinates);
const siteOk = (f: any) => baseOk(f) && f.geometry.type === 'Polygon' && f.geometry.coordinates.every((r: unknown[]) => r.length >= 4);
const existingOk = (f: any) =>
  baseOk(f) && GEOMS.includes(f.geometry.type) && KINDS.includes(f.properties.kind) && (f.properties.source === 'osm' || f.properties.source === 'user');

export function validateProject(o: any): Project {
  if (typeof o?.schema === 'number' && o.schema > 1) throw new ProjectFileError(t('importNewerSchema'));
  if (o?.schema !== 1 || !Array.isArray(o.site) || !Array.isArray(o.existing)
    || typeof o.id !== 'string' || typeof o.name !== 'string') throw new ProjectFileError(t('importInvalid'));
  return { ...o, site: o.site.filter(siteOk), existing: o.existing.filter(existingOk) } as Project;
}

export function parseProjectFile(text: string): Project {
  try {
    return validateProject(JSON.parse(text));
  } catch (e) {
    throw e instanceof ProjectFileError ? e : new ProjectFileError(t('importInvalid'));
  }
}
