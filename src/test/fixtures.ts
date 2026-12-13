import type { ExistingFeature } from '../project/model';

const pt: GeoJSON.Point = { type: 'Point', coordinates: [13, 52] };
export const userTree: ExistingFeature = { type: 'Feature', geometry: pt, properties: { id: 'user-tree', kind: 'tree', source: 'user' } };
export const osmHouseOld: ExistingFeature = { type: 'Feature', geometry: pt, properties: { id: 'osm:way/1', kind: 'building', source: 'osm' } };
export const osmHouseNew: ExistingFeature = { type: 'Feature', geometry: pt, properties: { id: 'osm:way/2', kind: 'building', source: 'osm' } };
export const osmHouseEdited: ExistingFeature = { type: 'Feature', geometry: pt, properties: { id: 'osm:way/3', kind: 'building', source: 'osm', tags: { 'ogm:edited': 'yes' } } };
