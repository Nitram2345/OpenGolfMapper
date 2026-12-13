import { t } from '../i18n/de';
import type { Hole } from '../holes/model';

export type ExistingKind = 'building' | 'water' | 'ditch' | 'path' | 'tree' | 'tree_row'
  | 'hedge' | 'forest' | 'sand' | 'power_line' | 'power_mast' | 'blocked';
export interface ExistingProps { id: string; kind: ExistingKind; source: 'osm' | 'user';
  public?: boolean; osmId?: string; tags?: Record<string, string>; widthM?: number; deleted?: boolean }
export type ExistingFeature = GeoJSON.Feature<GeoJSON.Geometry, ExistingProps>;
export interface Target { holes: 9 | 18 | 27 | 36; profile: 'standard' | 'par3' }
export interface Project { schema: 1; id: string; name: string; createdAt: string; updatedAt: string;
  site: GeoJSON.Feature<GeoJSON.Polygon, { id: string }>[]; existing: ExistingFeature[];
  existingLoadedAt?: string; target?: Target;
  holes?: Hole[]; ignored?: string[]; ignoreReasons?: Record<string, string>; ruleOverrides?: Record<string, number> }

export function newProject(name: string = t('untitled')): Project {
  const now = new Date().toISOString();
  return { schema: 1, id: crypto.randomUUID(), name, createdAt: now, updatedAt: now, site: [], existing: [] };
}
