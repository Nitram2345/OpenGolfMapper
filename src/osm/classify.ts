import type { ExistingKind } from '../project/model';

type Tags = Record<string, string>;
export interface Classified { kind: ExistingKind; public?: boolean; widthM?: number }

const WIDE_ROADS = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'service']);
const isLine = (g: string) => g === 'LineString' || g === 'MultiLineString';

export function classify(tags: Tags, geomType: GeoJSON.GeoJsonGeometryTypes): Classified | null {
  if (tags.building) return { kind: 'building' };
  if (tags.natural === 'water' || tags.waterway === 'riverbank' || tags.landuse === 'reservoir' || tags.landuse === 'basin') return { kind: 'water' };
  if (isLine(geomType) && ['ditch', 'drain', 'stream', 'canal'].includes(tags.waterway)) return { kind: 'ditch' };
  if (tags.highway) {
    const w = parseFloat(tags.width);
    return { kind: 'path', public: tags.access !== 'private' && tags.access !== 'no',
      widthM: w > 0 ? w : WIDE_ROADS.has(tags.highway) ? 6 : 3 };
  }
  if (tags.natural === 'tree' && geomType === 'Point') return { kind: 'tree' };
  if (tags.natural === 'tree_row') return { kind: 'tree_row' };
  if (tags.barrier === 'hedge') return { kind: 'hedge' };
  if (tags.natural === 'wood' || tags.landuse === 'forest' || tags.natural === 'scrub') return { kind: 'forest' };
  if (tags.natural === 'sand' || tags.golf === 'bunker') return { kind: 'sand' };
  if (tags.power === 'line' || tags.power === 'minor_line') return { kind: 'power_line' };
  if (tags.power === 'tower' || tags.power === 'pole') return { kind: 'power_mast' };
  return null;
}
