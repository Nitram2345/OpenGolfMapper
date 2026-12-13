import { newProject, type ExistingFeature, type Project } from '../project/model';
import { rect } from './geo';

const pt: GeoJSON.Point = { type: 'Point', coordinates: [13, 52] };
export const userTree: ExistingFeature = { type: 'Feature', geometry: pt, properties: { id: 'user-tree', kind: 'tree', source: 'user' } };
export const osmHouseOld: ExistingFeature = { type: 'Feature', geometry: pt, properties: { id: 'osm:way/1', kind: 'building', source: 'osm', osmId: 'way/1' } };
export const osmHouseNew: ExistingFeature = { type: 'Feature', geometry: pt, properties: { id: 'osm:way/2', kind: 'building', source: 'osm' } };
export const osmHouseEdited: ExistingFeature = { type: 'Feature', geometry: pt, properties: { id: 'osm:way/3', kind: 'building', source: 'osm', tags: { 'ogm:edited': 'yes' } } };
export const osmPath: ExistingFeature = { type: 'Feature', geometry: { type: 'LineString', coordinates: [[13, 52], [13.001, 52]] }, properties: { id: 'osm:way/9', kind: 'path', source: 'osm', osmId: 'way/9', public: true, tags: { highway: 'path' } } };
export const projWith = (...existing: ExistingFeature[]): Project => ({ ...newProject(), existing });

const ex = (geometry: GeoJSON.Geometry, id: string, kind: ExistingFeature['properties']['kind'], widthM?: number): ExistingFeature =>
  ({ type: 'Feature', geometry, properties: { id, kind, source: 'user', ...(widthM ? { widthM } : {}) } });
export const building100x100 = ex(rect(13.002, 52.003, 100, 100), 'b100', 'building');
export const forest200x200 = ex(rect(13.005, 52.002, 200, 200), 'f200', 'forest');
/** ~1000 m long diagonal inside rect(13, 52, 1000, 500), 6 m wide. */
export const path1000mWidth6 = ex({ type: 'LineString', coordinates: [[13.0005, 52.0003], [13.01365, 52.00422]] }, 'p1000', 'path', 6);
export const projWithSite = (site: GeoJSON.Polygon[], existing: ExistingFeature[] = []): Project => ({
  ...newProject(),
  site: site.map((g, i) => ({ type: 'Feature', properties: { id: `s${i}` }, geometry: g })),
  existing,
});
