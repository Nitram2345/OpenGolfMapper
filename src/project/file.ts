import { t } from '../i18n/de';
import { COURSE_CLASSES, HOLE, type CourseClass } from '../config';
import { FACILITY_SHAPE, type Project } from './model';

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
  baseOk(f) && GEOMS.includes(f.geometry.type) && KINDS.includes(f.properties.kind) && (f.properties.source === 'osm' || f.properties.source === 'user')
  && (f.properties.relocated === undefined || typeof f.properties.relocated === 'boolean');

// relocated only makes sense on edited OSM paths; drop the flag elsewhere
const cleanRelocated = (f: any) => {
  if (!f.properties.relocated || (f.properties.source === 'osm' && f.properties.kind === 'path')) return f;
  const { relocated: _r, ...properties } = f.properties;
  return { ...f, properties };
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pointOk = (c: any) => Array.isArray(c) && c.length === 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90;
const flat = (c: any): any[] => (typeof c[0] === 'number' ? [c] : c.flatMap(flat));
const facilityOk = (f: any) =>
  baseOk(f) && f.geometry.coordinates.length >= (f.geometry.type === 'Polygon' ? 1 : f.geometry.type === 'LineString' ? 2 : 0)
  && (f.geometry.type !== 'Polygon' || f.geometry.coordinates.every((r: unknown[]) => r.length >= 4)) && FACILITY_SHAPE[f.properties.kind as keyof typeof FACILITY_SHAPE] === f.geometry.type
  && (f.properties.name === undefined || typeof f.properties.name === 'string') && flat(f.geometry.coordinates).every(pointOk);
const holeOk = (h: any) =>
  typeof h?.id === 'string' && UUID_RE.test(h.id) && Number.isInteger(h.number) && h.number >= 1
  && [3, 4, 5].includes(h.par) && pointOk(h.tee) && pointOk(h.green) && Array.isArray(h.bends) && h.bends.every(pointOk)
  && (h.signature === undefined || typeof h.signature === 'boolean')
  && (h.name === undefined || (typeof h.name === 'string' && h.name.length <= 60));

function cleanTees(h: any) {
  const { tees, shaped, fairwayM, hazards, ...base } = h;
  const F = HOLE.fairway, zs = Array.isArray(hazards) ? hazards.filter((z: any) => typeof z?.id === 'string' && UUID_RE.test(z.id)
    && (z.kind === 'bunker' || z.kind === 'pond') && Array.isArray(z.ring) && z.ring.length >= 3 && z.ring.length <= 50 && z.ring.every(pointOk))
    .map((z: any) => ({ id: z.id, kind: z.kind, ring: z.ring })) : [];
  const rest = { ...base, ...(shaped === true && { shaped }), // non-boolean shaped is dropped
    ...(Number.isFinite(fairwayM) && fairwayM >= F.minM && fairwayM <= F.maxM && { fairwayM }), ...(zs.length && { hazards: zs }) };
  const ok = Object.fromEntries(['yellow', 'red'].filter((k) => pointOk(tees?.[k])).map((k) => [k, tees[k]]));
  return Object.keys(ok).length ? { ...rest, tees: ok } : rest;
}

function cleanHoles(raw: any[]): Project['holes'] {
  const seen = new Set<string>();
  const ok = raw.filter((h) => holeOk(h) && !seen.has(h.id) && seen.add(h.id));
  return ok.sort((a, b) => a.number - b.number).map((h, i) => ({ ...cleanTees(h), number: i + 1 }));
}

// the id becomes an IndexedDB key suffix: no collisions with reserved keys, bounded length
const ID_SAFE = /^(?!last$)[\w-]{1,64}$/; // "last" = legacy pointer key ogm.club.last
const dateOr0 = (v: unknown) => (typeof v === 'string' ? v : new Date(0).toISOString()); // old data without dates must stay loadable

export function validateProject(o: any): Project {
  if (typeof o?.schema === 'number' && o.schema > 1) throw new ProjectFileError(t('importNewerSchema'));
  if (o?.schema !== 1 || !Array.isArray(o.site) || !Array.isArray(o.existing)
    || typeof o.id !== 'string' || !ID_SAFE.test(o.id) || typeof o.name !== 'string') throw new ProjectFileError(t('importInvalid'));
  const out = { ...o, createdAt: dateOr0(o.createdAt), updatedAt: dateOr0(o.updatedAt), site: o.site.filter(siteOk), existing: o.existing.filter(existingOk).map(cleanRelocated) } as Project;
  if (Array.isArray(o.facilities)) out.facilities = o.facilities.filter(facilityOk).filter(((s) => (f: any) => !s.has(f.properties.id) && s.add(f.properties.id))(new Set<string>())); else delete out.facilities;
  if (Array.isArray(o.holes)) out.holes = cleanHoles(o.holes); else delete out.holes;
  if (Array.isArray(o.ignored)) out.ignored = o.ignored.filter((x: unknown) => typeof x === 'string'); else delete out.ignored;
  if (o.ignoreReasons && typeof o.ignoreReasons === 'object' && !Array.isArray(o.ignoreReasons)) {
    out.ignoreReasons = Object.fromEntries(Object.entries(o.ignoreReasons).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, (v as string).slice(0, 200)]));
  } else delete out.ignoreReasons;
  if (o.ruleOverrides && typeof o.ruleOverrides === 'object' && !Array.isArray(o.ruleOverrides)) {
    out.ruleOverrides = Object.fromEntries(Object.entries(o.ruleOverrides).filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v >= 0)) as Record<string, number>;
  } else delete out.ruleOverrides;
  if (!COURSE_CLASSES.includes(o.courseClass as CourseClass)) delete out.courseClass;
  return out;
}

export function parseProjectFile(text: string): Project {
  try {
    return validateProject(JSON.parse(text));
  } catch (e) {
    throw e instanceof ProjectFileError ? e : new ProjectFileError(t('importInvalid'));
  }
}

/** `<sanitized name>.ogm.json` */
export const projectFile = (p: Project): File =>
  new File([serializeProject(p)], `${p.name.replace(/[^\w\- äöüÄÖÜß]/g, '_')}.ogm.json`, { type: 'application/json' });

export function downloadFile(f: File): void {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(f), download: f.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
