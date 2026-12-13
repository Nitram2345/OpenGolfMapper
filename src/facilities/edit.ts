import type { Facility, FacilityKind, Project } from '../project/model';

const touch = (p: Project, facilities: Facility[]): Project => ({ ...p, facilities, updatedAt: new Date().toISOString() });
const list = (p: Project) => p.facilities ?? [];

export const addFacility = (p: Project, geometry: Facility['geometry'], kind: FacilityKind): Project =>
  touch(p, [...list(p), { type: 'Feature', geometry, properties: { id: crypto.randomUUID(), kind } }]);
export const removeFacility = (p: Project, id: string): Project => touch(p, list(p).filter((f) => f.properties.id !== id));
export const updateFacilityGeometry = (p: Project, id: string, geometry: Facility['geometry']): Project =>
  touch(p, list(p).map((f) => (f.properties.id === id ? { ...f, geometry } : f)));
