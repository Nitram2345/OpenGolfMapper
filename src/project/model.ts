import { t } from '../i18n/de';
import type { Hole } from '../holes/model';
import type { CourseClass } from '../config';

export type ExistingKind = 'building' | 'water' | 'ditch' | 'path' | 'tree' | 'tree_row'
  | 'hedge' | 'forest' | 'sand' | 'power_line' | 'power_mast' | 'blocked';
export interface ExistingProps { id: string; kind: ExistingKind; source: 'osm' | 'user';
  public?: boolean; osmId?: string; tags?: Record<string, string>; widthM?: number; deleted?: boolean; relocated?: boolean }
export type ExistingFeature = GeoJSON.Feature<GeoJSON.Geometry, ExistingProps>;
export const FACILITY_SHAPE = { wc: 'Point', shelter: 'Point', clubhouse: 'Polygon', parking: 'Polygon', range: 'Polygon',
  putting: 'Polygon', chipping: 'Polygon', golfpath: 'LineString' } as const;
export type FacilityKind = keyof typeof FACILITY_SHAPE;
export type Facility = GeoJSON.Feature<GeoJSON.Point | GeoJSON.Polygon | GeoJSON.LineString, { id: string; kind: FacilityKind; name?: string }>;
export interface Target { holes: 9 | 18 | 27 | 36; profile: 'standard' | 'par3' }
export interface Project { schema: 1; id: string; name: string; createdAt: string; updatedAt: string;
  site: GeoJSON.Feature<GeoJSON.Polygon, { id: string }>[]; existing: ExistingFeature[];
  existingLoadedAt?: string; facilities?: Facility[]; target?: Target; courseClass?: CourseClass;
  holes?: Hole[]; ignored?: string[]; ignoreReasons?: Record<string, string>; ruleOverrides?: Record<string, number> }

export function newProject(name: string = t('untitled')): Project {
  const now = new Date().toISOString();
  return { schema: 1, id: crypto.randomUUID(), name, createdAt: now, updatedAt: now, site: [], existing: [] };
}
