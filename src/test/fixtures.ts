import { newProject, type ExistingFeature, type Project } from '../project/model';

const pt: GeoJSON.Point = { type: 'Point', coordinates: [13, 52] };
export const userTree: ExistingFeature = { type: 'Feature', geometry: pt, properties: { id: 'user-tree', kind: 'tree', source: 'user' } };
export const osmHouseOld: ExistingFeature = { type: 'Feature', geometry: pt, properties: { id: 'osm:way/1', kind: 'building', source: 'osm', osmId: 'way/1' } };
export const osmHouseNew: ExistingFeature = { type: 'Feature', geometry: pt, properties: { id: 'osm:way/2', kind: 'building', source: 'osm' } };
export const osmHouseEdited: ExistingFeature = { type: 'Feature', geometry: pt, properties: { id: 'osm:way/3', kind: 'building', source: 'osm', tags: { 'ogm:edited': 'yes' } } };
export const osmPath: ExistingFeature = { type: 'Feature', geometry: { type: 'LineString', coordinates: [[13, 52], [13.001, 52]] }, properties: { id: 'osm:way/9', kind: 'path', source: 'osm', osmId: 'way/9', public: true, tags: { highway: 'path' } } };
export const projWith = (...existing: ExistingFeature[]): Project => ({ ...newProject(), existing });
