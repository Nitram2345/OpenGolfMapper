import { distM, type LngLat } from '../geo/metric';
import type { ExistingFeature, ExistingKind, Project } from '../project/model';

const touch = (p: Project, existing: ExistingFeature[]): Project => ({ ...p, existing, updatedAt: new Date().toISOString() });
const change = (p: Project, id: string, fn: (f: ExistingFeature) => ExistingFeature): Project =>
  touch(p, p.existing.map((f) => (f.properties.id === id ? fn(f) : f)));
const edited = (f: ExistingFeature): ExistingFeature['properties'] =>
  f.properties.source === 'osm' ? { ...f.properties, tags: { ...f.properties.tags, 'ogm:edited': 'yes' } } : f.properties;

export const addExisting = (p: Project, geometry: GeoJSON.Geometry, kind: ExistingKind): Project =>
  touch(p, [...p.existing, { type: 'Feature', geometry, properties: { id: crypto.randomUUID(), kind, source: 'user', ...(kind === 'path' ? { public: true } : {}) } }]);

/** User objects vanish; OSM objects stay as `deleted` tombstones so a reload doesn't bring them back. */
export const removeExisting = (p: Project, id: string): Project =>
  touch(p, p.existing.flatMap((f) => (f.properties.id !== id ? [f] : f.properties.source === 'osm' ? [{ ...f, properties: { ...f.properties, deleted: true } }] : [])));

export const setPublic = (p: Project, id: string, isPublic: boolean): Project =>
  change(p, id, (f) => ({ ...f, properties: { ...edited(f), public: isPublic } }));

export const updateExistingGeometry = (p: Project, id: string, geometry: GeoJSON.Geometry): Project =>
  change(p, id, (f) => ({ ...f, geometry, properties: { ...edited(f), ...(f.properties.source === 'osm' && f.properties.kind === 'path' ? { relocated: true } : {}) } }));

const lineLen = (c: LngLat[]) => c.slice(1).reduce((s, q, i) => s + distM(c[i], q), 0);
/** Edited OSM paths ("verlegt") with their current length. */
export const relocatedPaths = (p: Project): { id: string; lengthM: number }[] =>
  p.existing.filter((f) => f.properties.relocated && !f.properties.deleted).map((f) => {
    const g = f.geometry;
    const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    return { id: f.properties.id, lengthM: lines.reduce((s, l) => s + lineLen(l as LngLat[]), 0) };
  });
